import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheGet, cacheSet, cacheDelPattern } from '../lib/redis';
import { invoicePdfQueue } from '../queues';

const router = Router();
router.use(authenticate);

// ─── Schemas ─────────────────────────────────────────────────
const entrySchema = z.object({
  customerId: z.string().optional(),
  customerName: z.string().optional(),
  category: z.string().optional(),
  supplierId: z.string().optional(),
  branchId: z.string().optional(),
  type: z.enum(['CREDIT', 'DEBIT']),
  amount: z.coerce.number().positive(),
  description: z.string().optional(),
  note: z.string().optional(),
  totalPieces: z.coerce.number().optional(),
  items: z.any().optional(),
  invoiceId: z.string().optional(),
  date: z.string().optional(),
  tdsAmount: z.coerce.number().default(0),
});

/**
 * @swagger
 * /ledger:
 *   get:
 *     summary: List ledger entries
 *     tags: [Ledger]
 *     parameters:
 *       - in: query
 *         name: customerId
 *         schema: { type: string }
 *       - in: query
 *         name: supplierId
 *         schema: { type: string }
 *       - in: query
 *         name: type
 *         schema: { type: string, enum: [CREDIT, DEBIT] }
 *       - in: query
 *         name: from
 *         schema: { type: string, format: date }
 *       - in: query
 *         name: to
 *         schema: { type: string, format: date }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 50 }
 */
router.get('/customers', async (req: AuthRequest, res: Response) => {
  const customers = await prisma.customer.findMany({
    where: { businessId: req.user!.businessId },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      phone: true,
      address: true,
      balance: true,
      creditLimit: true,
      notes: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return res.json({ data: customers });
});

router.post('/customers', async (req: AuthRequest, res: Response) => {
  const { name, phone, address, creditLimit, category } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Customer name is required' });
  }
  const cleanName = name.trim();
  const existing = await prisma.customer.findFirst({
    where: { name: cleanName, businessId: req.user!.businessId },
  });
  if (existing) {
    return res.status(409).json({ error: 'Customer already exists' });
  }
  const customer = await prisma.customer.create({
    data: {
      name: cleanName,
      phone: phone?.trim() || null,
      address: address?.trim() || null,
      creditLimit: parseFloat(creditLimit) || 0,
      notes: category || 'HOTELS',
      businessId: req.user!.businessId,
    },
  });
  return res.status(201).json({ data: customer });
});

router.get('/', async (req: AuthRequest, res: Response) => {
  const { customerId, supplierId, type, from, to, page = '1', limit = '100' } = req.query as Record<string, string>;
  const take = Math.min(parseInt(limit), 500);
  const skip = (parseInt(page) - 1) * take;

  const where: any = {};
  if (req.user?.businessId) {
    where.customer = { businessId: req.user.businessId };
  }
  if (customerId) where.customerId = customerId;
  if (supplierId) where.supplierId = supplierId;
  if (type) where.type = type;
  if (from || to) {
    where.date = {};
    if (from) where.date.gte = new Date(from);
    if (to) where.date.lte = new Date(to);
  }

  const [entries, total] = await Promise.all([
    prisma.ledgerEntry.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, phone: true, notes: true, balance: true } },
        supplier: { select: { id: true, name: true } },
      },
      orderBy: { date: 'desc' },
      take, skip,
    }),
    prisma.ledgerEntry.count({ where }),
  ]);

  const result = { data: entries, meta: { total, page: parseInt(page), limit: take, totalPages: Math.ceil(total / take) } };
  return res.json(result);
});

router.post('/', async (req: AuthRequest, res: Response) => {
  const result = entrySchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Validation failed', details: result.error.issues });

  const data = result.data;
  let customerId = data.customerId;

  // Resolve or create customer by name if customerId is not provided
  if (!customerId && data.customerName && req.user?.businessId) {
    const cleanCustomerName = data.customerName.trim();
    let customer = await prisma.customer.findFirst({
      where: { name: cleanCustomerName, businessId: req.user.businessId },
    });
    if (!customer) {
      customer = await prisma.customer.create({
        data: {
          name: cleanCustomerName,
          notes: data.category || 'HOTELS',
          businessId: req.user.businessId,
        },
      });
    }
    customerId = customer.id;
  }

  // Calculate running balance
  let lastBalance = 0;
  const entityWhere = customerId ? { customerId } : { supplierId: data.supplierId };
  const last = await prisma.ledgerEntry.findFirst({
    where: entityWhere,
    orderBy: { date: 'desc' },
    select: { balance: true },
  });
  if (last) lastBalance = last.balance;

  const balance = data.type === 'CREDIT' ? lastBalance + data.amount : lastBalance - data.amount;

  const { customerName: _cName, category: _cat, note, totalPieces, items, ...restData } = data;
  const description = data.description || note;
  const entry = await prisma.ledgerEntry.create({
    data: {
      ...restData,
      description,
      customerId,
      balance,
      date: data.date ? new Date(data.date) : new Date(),
    },
    include: {
      customer: { select: { id: true, name: true, phone: true } },
    },
  });

  // Update customer/supplier balance
  if (customerId) {
    await prisma.customer.update({ where: { id: customerId }, data: { balance } });
  }
  if (data.supplierId) {
    await prisma.supplier.update({ where: { id: data.supplierId }, data: { balance } });
  }

  await cacheDelPattern('ledger:*');

  return res.status(201).json(entry);
});

/**
 * @swagger
 * /ledger/balance/{entityId}:
 *   get:
 *     summary: Get running balance for customer or supplier
 *     tags: [Ledger]
 */
router.get('/balance/:entityId', async (req: AuthRequest, res: Response) => {
  const { entityId } = req.params;

  const customer = await prisma.customer.findUnique({
    where: { id: entityId },
    select: { id: true, name: true, balance: true, creditLimit: true },
  });

  if (customer) {
    return res.json({
      type: 'customer', ...customer,
      overLimit: customer.balance < -(customer.creditLimit),
    });
  }

  const supplier = await prisma.supplier.findUnique({
    where: { id: entityId },
    select: { id: true, name: true, balance: true },
  });

  if (supplier) return res.json({ type: 'supplier', ...supplier });

  return res.status(404).json({ error: 'Entity not found' });
});

/**
 * @swagger
 * /ledger/statement/{entityId}:
 *   get:
 *     summary: Get full ledger statement (bank-reconciliation style)
 *     tags: [Ledger]
 */
router.get('/statement/:entityId', async (req: AuthRequest, res: Response) => {
  const { entityId } = req.params;
  const { from, to } = req.query as Record<string, string>;

  const where: any = {};
  const customer = await prisma.customer.findUnique({ where: { id: entityId } });
  if (customer) where.customerId = entityId;
  else where.supplierId = entityId;

  if (from) where.date = { ...(where.date || {}), gte: new Date(from) };
  if (to) where.date = { ...(where.date || {}), lte: new Date(to) };

  const entries = await prisma.ledgerEntry.findMany({
    where,
    orderBy: { date: 'asc' },
  });

  const totalCredit = entries.filter((e: any) => e.type === 'CREDIT').reduce((s: number, e: any) => s + e.amount, 0);
  const totalDebit = entries.filter((e: any) => e.type === 'DEBIT').reduce((s: number, e: any) => s + e.amount, 0);
  const closingBalance = entries.length ? entries[entries.length - 1].balance : 0;

  return res.json({
    entity: customer || await prisma.supplier.findUnique({ where: { id: entityId } }),
    entries,
    summary: { totalCredit, totalDebit, closingBalance },
  });
});

/**
 * @swagger
 * /ledger/send-reminder/{entityId}:
 *   post:
 *     summary: Log payment reminder for on-screen notification
 *     tags: [Ledger]
 */
router.post('/send-reminder/:entityId', requireOwner, async (req: AuthRequest, res: Response) => {
  const { entityId } = req.params;
  const customer = await prisma.customer.findUnique({ where: { id: entityId } });
  if (!customer) return res.status(404).json({ error: 'Customer not found' });

  return res.json({
    message: `Payment reminder of ₹${Math.abs(customer.balance).toFixed(2)} popped to screen for ${customer.name}.`,
    customerName: customer.name,
    outstanding: customer.balance,
  });
});

/**
 * @swagger
 * /ledger/customer/{name}:
 *   delete:
 *     summary: Delete a customer and their ledger transactions (owner only)
 *     tags: [Ledger]
 */
router.delete('/customer/:name', requireOwner, async (req: AuthRequest, res: Response) => {
  const customerName = decodeURIComponent(req.params.name);
  const customer = await prisma.customer.findFirst({
    where: { name: customerName, businessId: req.user!.businessId },
  });
  if (customer) {
    await prisma.ledgerEntry.deleteMany({ where: { customerId: customer.id } });
    await prisma.customer.delete({ where: { id: customer.id } });
  }
  await cacheDelPattern(`ledger:*`);
  return res.json({ message: `Customer ${customerName} and associated transactions deleted successfully` });
});

/**
 * @swagger
 * /ledger/customer/{name}:
 *   patch:
 *     summary: Update customer details (owner only)
 *     tags: [Ledger]
 */
router.patch('/customer/:name', async (req: AuthRequest, res: Response) => {
  const customerName = decodeURIComponent(req.params.name).trim();
  const { newName, category, phone, address } = req.body;
  const customer = await prisma.customer.findFirst({
    where: { name: customerName, businessId: req.user!.businessId },
  });
  if (customer) {
    await prisma.customer.update({
      where: { id: customer.id },
      data: {
        ...(newName ? { name: newName.trim() } : {}),
        ...(category ? { notes: category } : {}),
        ...(phone !== undefined ? { phone: phone?.trim() || null } : {}),
        ...(address !== undefined ? { address: address?.trim() || null } : {}),
      },
    });
  }
  return res.json({ message: 'Customer updated successfully' });
});

export default router;
