import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authenticate);

router.get('/', async (req: AuthRequest, res: Response) => {
  const { page = '1', limit = '50' } = req.query as Record<string, string>;
  const take = Math.min(parseInt(limit), 200);
  const skip = (parseInt(page) - 1) * take;
  const [items, total] = await Promise.all([
    prisma.inventoryItem.findMany({
      where: { businessId: req.user!.businessId, isActive: true },
      include: { _count: { select: { movements: true } } },
      orderBy: { updatedAt: 'desc' },
      take, skip,
    }),
    prisma.inventoryItem.count({ where: { businessId: req.user!.businessId, isActive: true } }),
  ]);
  return res.json({ data: items, meta: { total, page: parseInt(page), limit: take, totalPages: Math.ceil(total / take) } });
});

router.get('/low-stock', async (req: AuthRequest, res: Response) => {
  const items = await prisma.inventoryItem.findMany({
    where: {
      businessId: req.user!.businessId,
      isActive: true,
      quantity: { lte: prisma.inventoryItem.fields.lowStockThreshold },
    },
    orderBy: { quantity: 'asc' },
  });
  return res.json(items);
});

router.post('/', requireOwner, async (req: AuthRequest, res: Response) => {
  const { name, barcode, description, category, unit, quantity, lowStockThreshold, costPrice } = req.body;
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
  return res.status(201).json(item);
});

router.put('/:id/stock', requireOwner, async (req: AuthRequest, res: Response) => {
  const { type, quantity, reason, reference } = req.body;
  if (!type || quantity === undefined) return res.status(400).json({ error: 'type and quantity required' });
  const item = await prisma.inventoryItem.findUnique({ where: { id: req.params.id } });
  if (!item) return res.status(404).json({ error: 'Item not found' });

  const numQty = parseFloat(quantity);
  if (isNaN(numQty) || numQty <= 0) return res.status(400).json({ error: 'Valid positive quantity required' });

  const newQty = type === 'IN' ? item.quantity + numQty : type === 'OUT' ? item.quantity - numQty : numQty;
  const [updated] = await prisma.$transaction([
    prisma.inventoryItem.update({ where: { id: item.id }, data: { quantity: Math.max(0, newQty) } }),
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
  return res.json(updated);
});

export default router;
