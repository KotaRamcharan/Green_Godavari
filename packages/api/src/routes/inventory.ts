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
  const { name, sku, barcode, description, category, unit, quantity, lowStockThreshold, costPrice, sellingPrice, gstRate, hsnCode } = req.body;
  if (!name) return res.status(400).json({ error: 'name required' });
  const item = await prisma.inventoryItem.create({
    data: { businessId: req.user!.businessId, name, sku, barcode, description, category, unit: unit || 'pcs', quantity: quantity || 0, lowStockThreshold: lowStockThreshold || 10, costPrice: costPrice || 0, sellingPrice: sellingPrice || 0, gstRate: gstRate || 18, hsnCode },
  });
  return res.status(201).json(item);
});

router.put('/:id/stock', requireOwner, async (req: AuthRequest, res: Response) => {
  const { type, quantity, reason, reference } = req.body;
  if (!type || !quantity) return res.status(400).json({ error: 'type and quantity required' });
  const item = await prisma.inventoryItem.findUnique({ where: { id: req.params.id } });
  if (!item) return res.status(404).json({ error: 'Item not found' });
  const newQty = type === 'IN' ? item.quantity + quantity : type === 'OUT' ? item.quantity - quantity : quantity;
  const [updated] = await prisma.$transaction([
    prisma.inventoryItem.update({ where: { id: item.id }, data: { quantity: Math.max(0, newQty) } }),
    prisma.stockMovement.create({ data: { itemId: item.id, type, quantity, reason, reference, createdById: req.user!.userId } }),
  ]);
  return res.json(updated);
});

export default router;
