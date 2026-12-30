import { Router, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheGet, cacheSet, cacheDelPattern } from '../lib/redis';

const router = Router();
router.use(authenticate);

async function requireInventoryRead(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.user!.role === 'OWNER' || req.user!.role === 'ADMIN') return next();
  const u = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: { permissions: true },
  });
  if (u?.permissions?.includes('inventory')) return next();
  return res.status(403).json({ error: 'You do not have permission to view inventory.' });
}

router.get('/', requireInventoryRead, async (req: AuthRequest, res: Response) => {
  const { page = '1', limit = '50' } = req.query as Record<string, string>;
  const take = Math.max(1, Math.min(parseInt(limit) || 50, 200));
  const parsedPage = Math.max(1, parseInt(page) || 1);
  const skip = (parsedPage - 1) * take;
  const bizId = req.user!.businessId;

  const cacheKey = `inventory:list:${bizId}:${parsedPage}:${take}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json(cached);

  const [items, total] = await Promise.all([
    prisma.inventoryItem.findMany({
      where: { businessId: bizId, isActive: true },
      include: { _count: { select: { movements: true } } },
      orderBy: { updatedAt: 'desc' },
      take, skip,
    }),
    prisma.inventoryItem.count({ where: { businessId: bizId, isActive: true } }),
  ]);
  const result = { data: items, meta: { total, page: parsedPage, limit: take, totalPages: Math.ceil(total / take) } };
  cacheSet(cacheKey, result, 60).catch(() => {});
  return res.json(result);
});

router.get('/low-stock', requireInventoryRead, async (req: AuthRequest, res: Response) => {
  const cacheKey = `inventory:low-stock:${req.user!.businessId}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json(cached);

  const items = await prisma.inventoryItem.findMany({
    where: {
      businessId: req.user!.businessId,
      isActive: true,
      quantity: { lte: prisma.inventoryItem.fields.lowStockThreshold },
    },
    orderBy: { quantity: 'asc' },
  });
  cacheSet(cacheKey, items, 60).catch(() => {});
  return res.json(items);
});

router.get('/history', requireInventoryRead, async (req: AuthRequest, res: Response) => {
  const { itemId, type, limit = '100' } = req.query as Record<string, string>;
  const take = Math.max(1, Math.min(parseInt(limit, 10) || 100, 300));
  const bizId = req.user!.businessId;

  const where: any = {
    item: { businessId: bizId },
  };
  if (itemId) where.itemId = itemId;
  if (type && ['IN', 'OUT', 'ADJUST'].includes(type.toUpperCase())) {
    where.type = type.toUpperCase();
  }

  const movements = await prisma.stockMovement.findMany({
    where,
    include: {
      item: { select: { id: true, name: true, unit: true, category: true } },
    },
    orderBy: { createdAt: 'desc' },
    take,
  });

  const actorIds = Array.from(new Set(movements.map((m) => m.createdById).filter(Boolean))) as string[];
  const actors = actorIds.length
    ? await prisma.user.findMany({
        where: { id: { in: actorIds }, businessId: bizId },
        select: { id: true, firstName: true, lastName: true },
      })
    : [];
  const actorMap = new Map(actors.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()]));

  const data = movements.map((m) => ({
    id: m.id,
    itemId: m.itemId,
    itemName: m.item.name,
    unit: m.item.unit,
    category: m.item.category,
    type: m.type,
    quantity: m.quantity,
    reason: m.reason,
    reference: m.reference,
    createdAt: m.createdAt,
    createdByName: m.createdById ? (actorMap.get(m.createdById) || null) : null,
  }));

  return res.json({ data });
});

router.post('/', requireOwner, async (req: AuthRequest, res: Response) => {
  const { name, barcode, description, category, unit, quantity, lowStockThreshold } = req.body;
  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Item name is required' });
  }

  const rawQty = parseFloat(quantity);
  const parsedQty = Number.isFinite(rawQty) && rawQty >= 0 ? rawQty : 0;
  const rawThreshold = lowStockThreshold !== undefined ? parseFloat(lowStockThreshold) : 10;
  const parsedThreshold = Number.isFinite(rawThreshold) && rawThreshold >= 0 ? rawThreshold : 10;

  const item = await prisma.$transaction(async (tx) => {
    const created = await tx.inventoryItem.create({
      data: {
        businessId: req.user!.businessId,
        name: name.trim(),
        barcode: typeof barcode === 'string' && barcode.trim() ? barcode.trim() : null,
        description: typeof description === 'string' && description.trim() ? description.trim() : null,
        category: typeof category === 'string' && category.trim() ? category.trim() : 'General',
        unit: typeof unit === 'string' && unit.trim() ? unit.trim() : 'pcs',
        quantity: parsedQty,
        lowStockThreshold: parsedThreshold,
      },
    });
    if (parsedQty > 0) {
      await tx.stockMovement.create({
        data: {
          itemId: created.id,
          type: 'IN',
          quantity: parsedQty,
          reason: 'OPENING STOCK',
          createdById: req.user!.userId,
        },
      });
    }
    return created;
  });
  cacheDelPattern('inventory:*').catch(() => {});
  cacheDelPattern('dashboard:*').catch(() => {});
  return res.status(201).json(item);
});

router.put('/:id/stock', requireOwner, async (req: AuthRequest, res: Response) => {
  const { type, quantity, reason, reference } = req.body;
  if (!['IN', 'OUT', 'ADJUST'].includes(type) || quantity === undefined) {
    return res.status(400).json({ error: 'Valid type (IN, OUT, ADJUST) and quantity required' });
  }
  const item = await prisma.inventoryItem.findFirst({
    where: { id: req.params.id, businessId: req.user!.businessId },
  });
  if (!item) return res.status(404).json({ error: 'Item not found' });

  const numQty = parseFloat(quantity);
  if (!Number.isFinite(numQty) || (type === 'ADJUST' ? numQty < 0 : numQty <= 0)) {
    return res.status(400).json({ error: type === 'ADJUST' ? 'Valid non-negative quantity required' : 'Valid positive quantity required' });
  }

  const txResult = await prisma.$transaction(async (tx) => {
    if (type === 'OUT') {
      const dec = await tx.inventoryItem.updateMany({
        where: { id: item.id, businessId: req.user!.businessId, quantity: { gte: numQty } },
        data: { quantity: { decrement: numQty } },
      });
      if (dec.count === 0) {
        const fresh = await tx.inventoryItem.findUnique({ where: { id: item.id }, select: { quantity: true } });
        return { error: `Only ${fresh?.quantity ?? 0} in stock` };
      }
    } else if (type === 'IN') {
      await tx.inventoryItem.update({ where: { id: item.id }, data: { quantity: { increment: numQty } } });
    } else {
      await tx.inventoryItem.update({ where: { id: item.id }, data: { quantity: numQty } });
    }
    const updatedItem = await tx.inventoryItem.findUnique({ where: { id: item.id } });
    await tx.stockMovement.create({
      data: {
        itemId: item.id,
        type,
        quantity: numQty,
        reason: typeof reason === 'string' && reason.trim() ? reason.trim() : null,
        reference: typeof reference === 'string' && reference.trim() ? reference.trim() : null,
        createdById: req.user!.userId,
      },
    });
    return { item: updatedItem };
  });

  if ('error' in txResult) return res.status(400).json({ error: txResult.error });
  cacheDelPattern('inventory:*').catch(() => {});
  cacheDelPattern('dashboard:*').catch(() => {});
  return res.json(txResult.item);
});

router.delete('/:id', requireOwner, async (req: AuthRequest, res: Response) => {
  const item = await prisma.inventoryItem.findFirst({
    where: { id: req.params.id, businessId: req.user!.businessId },
    select: { id: true, name: true, _count: { select: { movements: true } } },
  });
  if (!item) return res.status(404).json({ error: 'Item not found' });

  await prisma.inventoryItem.delete({ where: { id: item.id } });
  cacheDelPattern('inventory:*').catch(() => {});
  cacheDelPattern('dashboard:*').catch(() => {});
  return res.json({
    success: true,
    deletedId: item.id,
    name: item.name,
    removedMovements: item._count.movements,
  });
});

export default router;
