import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheGet, cacheSet, cacheDelPattern } from '../lib/redis';

const router = Router();
router.use(authenticate);

router.get('/', async (req: AuthRequest, res: Response) => {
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

router.get('/low-stock', async (req: AuthRequest, res: Response) => {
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

router.post('/', requireOwner, async (req: AuthRequest, res: Response) => {
  const { name, barcode, description, category, unit, quantity, lowStockThreshold, costPrice } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Item name is required' });
  }

  const parsedQty = parseFloat(quantity) || 0;
  const parsedThreshold = lowStockThreshold !== undefined ? parseFloat(lowStockThreshold) || 10 : 10;
  const parsedCost = parseFloat(costPrice) || 0;

  const item = await prisma.inventoryItem.create({
    data: {
      businessId: req.user!.businessId,
      name: name.trim(),
      barcode: barcode?.trim() || null,
      description: description?.trim() || null,
      category: category?.trim() || 'General',
      unit: unit?.trim() || 'pcs',
      quantity: parsedQty,
      lowStockThreshold: parsedThreshold,
      costPrice: parsedCost,
    },
  });
  cacheDelPattern('inventory:*').catch(() => {});
  cacheDelPattern('dashboard:*').catch(() => {});
  return res.status(201).json(item);
});

router.put('/:id/stock', requireOwner, async (req: AuthRequest, res: Response) => {
  const { type, quantity, reason, reference } = req.body;
  if (!type || quantity === undefined) return res.status(400).json({ error: 'type and quantity required' });
  const item = await prisma.inventoryItem.findFirst({
    where: { id: req.params.id, businessId: req.user!.businessId },
  });
  if (!item) return res.status(404).json({ error: 'Item not found' });

  const numQty = parseFloat(quantity);
  if (isNaN(numQty) || numQty <= 0) return res.status(400).json({ error: 'Valid positive quantity required' });

  if (type === 'OUT' && numQty > item.quantity) return res.status(400).json({ error: `Only ${item.quantity} in stock` });
  const newQty = type === 'IN' ? item.quantity + numQty : type === 'OUT' ? item.quantity - numQty : numQty;
  const [updated] = await prisma.$transaction([
    prisma.inventoryItem.update({ where: { id: item.id }, data: { quantity: type === 'IN' ? { increment: numQty } : type === 'OUT' ? { decrement: numQty } : newQty } }),
    prisma.stockMovement.create({
      data: {
        itemId: item.id,
        type,
        quantity: numQty,
        reason: reason?.trim() || null,
        reference: reference?.trim() || null,
        createdById: req.user!.userId,
      },
    }),
  ]);
  cacheDelPattern('inventory:*').catch(() => {});
  cacheDelPattern('dashboard:*').catch(() => {});
  return res.json(updated);
});

export default router;
