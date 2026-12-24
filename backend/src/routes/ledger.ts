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
  const cacheKey = `customers:${req.user!.businessId}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json({ data: cached });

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
  cacheSet(cacheKey, customers, 120).catch(() => {});
  return res.json({ data: customers });
});

router.post('/customers', async (req: AuthRequest, res: Response) => {
  const { name, phone, address, village, city, creditLimit, category } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Customer name is required' });
  }
  const cleanName = name.trim();
  const existing = await prisma.customer.findFirst({
    where: { name: cleanName, businessId: req.user!.businessId },
    select: { id: true },
  });
  if (existing) {
    return res.status(409).json({ error: 'Customer already exists' });
  }
  const resolvedAddress = (village || city || address || '').trim() || null;
  const customer = await prisma.customer.create({
    data: {
      name: cleanName,
      phone: phone?.trim() || null,
      address: resolvedAddress,
      creditLimit: parseFloat(creditLimit) || 0,
      notes: category || 'HOTELS',
      businessId: req.user!.businessId,
    },
  });
  cacheDelPattern('customers:*').catch(() => {});
  return res.status(201).json({ data: customer });
});

router.get('/', async (req: AuthRequest, res: Response) => {
  const { customerId, supplierId, type, from, to, page = '1', limit = '100' } = req.query as Record<string, string>;
  const take = Math.max(1, Math.min(parseInt(limit) || 100, 500));
  const parsedPage = Math.max(1, parseInt(page) || 1);
  const skip = (parsedPage - 1) * take;
  const bizId = req.user!.businessId;

  const cacheKey = `ledger:list:${bizId}:${customerId || ''}:${supplierId || ''}:${type || ''}:${from || ''}:${to || ''}:${parsedPage}:${take}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json(cached);

  const where: any = {};
  if (bizId) {
    where.OR = [
      { businessId: bizId },
      { customer: { businessId: bizId } },
      { supplier: { businessId: bizId } },
    ];
  }
  if (customerId) {
    delete where.OR;
    where.customerId = customerId;
    where.customer = { businessId: bizId };
  }
  if (supplierId) {
    delete where.OR;
    where.supplierId = supplierId;
    where.supplier = { businessId: bizId };
  }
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
        customer: { select: { id: true, name: true, phone: true, notes: true, balance: true, address: true } },
        supplier: { select: { id: true, name: true } },
      },
      orderBy: { date: 'desc' },
      take, skip,
    }),
    prisma.ledgerEntry.count({ where }),
  ]);

  const result = { data: entries, meta: { total, page: parsedPage, limit: take, totalPages: Math.ceil(total / take) } };
  cacheSet(cacheKey, result, 60).catch(() => {});
  return res.json(result);
});

router.post('/', async (req: AuthRequest, res: Response) => {
  const result = entrySchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Validation failed', details: result.error.issues });

  const data = result.data;
  const bizId = req.user!.businessId;
  let customerId = data.customerId;
  let currentBalance = 0;

  // 1. Fast customer resolution with direct balance retrieval
  if (customerId) {
    const customer = await prisma.customer.findFirst({
      where: { id: customerId, businessId: bizId },
      select: { id: true, balance: true },
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    currentBalance = customer.balance;
  } else if (data.customerName && bizId) {
    const cleanCustomerName = data.customerName.trim();
    let customer = await prisma.customer.findFirst({
      where: { name: cleanCustomerName, businessId: bizId },
      select: { id: true, balance: true },
    });
    if (!customer) {
      const resolvedAddress = ((data as any).village || (data as any).city || (data as any).address || '').trim() || null;
      customer = await prisma.customer.create({
        data: {
          name: cleanCustomerName,
          notes: data.category || 'HOTELS',
          address: resolvedAddress,
          businessId: bizId,
        },
        select: { id: true, balance: true },
      });
      cacheDelPattern('customers:*').catch(() => {});
    }
    customerId = customer.id;
    currentBalance = customer.balance;
  }

  if (data.supplierId) {
    const supplier = await prisma.supplier.findFirst({
      where: { id: data.supplierId, businessId: bizId },
      select: { id: true, balance: true },
    });
    if (!supplier) return res.status(404).json({ error: 'Supplier not found' });
    currentBalance = supplier.balance;
  }

  const { customerName: _cName, category: _cat, note, totalPieces, items, ...restData } = data;
  const description = data.description || note;

  // Balance and entry change together, so simultaneous entries can't overwrite each other
  const delta = data.type === 'CREDIT' ? data.amount : -data.amount;
  const entry = await prisma.$transaction(async (tx) => {
    const change = { data: { balance: { increment: delta } }, select: { balance: true } };
    const party = customerId
      ? await tx.customer.update({ where: { id: customerId }, ...change })
      : data.supplierId
      ? await tx.supplier.update({ where: { id: data.supplierId }, ...change })
      : null;
    return tx.ledgerEntry.create({
      data: { ...restData, businessId: bizId, description, customerId, balance: party?.balance ?? delta, date: data.date ? new Date(data.date) : new Date() },
      include: { customer: { select: { id: true, name: true, phone: true, address: true } } },
    });
  });

  // Non-blocking background cache flush
  cacheDelPattern('ledger:*').catch(() => {});
  cacheDelPattern('customers:*').catch(() => {});
  cacheDelPattern('dashboard:*').catch(() => {});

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
  const businessId = req.user!.businessId;

  const customer = await prisma.customer.findFirst({
    where: { id: entityId, businessId },
    select: { id: true, name: true, balance: true, creditLimit: true },
  });

  if (customer) {
    return res.json({
      type: 'customer', ...customer,
      overLimit: customer.balance < -(customer.creditLimit),
    });
  }

  const supplier = await prisma.supplier.findFirst({
    where: { id: entityId, businessId },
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
  const businessId = req.user!.businessId;
  const { from, to } = req.query as Record<string, string>;

  const customer = await prisma.customer.findFirst({ where: { id: entityId, businessId } });
  let supplier: any = null;
  const where: any = {};

  if (customer) {
    where.customerId = entityId;
  } else {
    supplier = await prisma.supplier.findFirst({ where: { id: entityId, businessId } });
    if (!supplier) return res.status(404).json({ error: 'Entity not found' });
    where.supplierId = entityId;
  }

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
    entity: customer || supplier,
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
  const customer = await prisma.customer.findFirst({ where: { id: entityId, businessId: req.user!.businessId } });
  if (!customer) return res.status(404).json({ error: 'Customer not found' });

  const cleanPhone = customer.phone ? customer.phone.replace(/[^0-9]/g, '') : null;
  const amountStr = Math.abs(customer.balance).toFixed(2);
  const reminderText = `Dear ${customer.name}, gentle reminder from Green Godavari: your outstanding balance is ₹${amountStr}. Kindly clear it at your earliest convenience. Thank you!`;
  const whatsappUrl = cleanPhone ? `https://wa.me/91${cleanPhone.slice(-10)}?text=${encodeURIComponent(reminderText)}` : null;

  return res.json({
    success: true,
    message: `Payment reminder of ₹${amountStr} generated for ${customer.name}.`,
    customerName: customer.name,
    phone: customer.phone,
    outstanding: customer.balance,
    reminderText,
    whatsappUrl,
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
  cacheDelPattern(`ledger:*`).catch(() => {});
  cacheDelPattern(`customers:*`).catch(() => {});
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
  const { newName, category, phone, address, village, city } = req.body;
  const customer = await prisma.customer.findFirst({
    where: { name: customerName, businessId: req.user!.businessId },
    select: { id: true },
  });
  if (customer) {
    const resolvedAddress = village !== undefined || city !== undefined
      ? ((village || city || '').trim() || null)
      : (address !== undefined ? (address?.trim() || null) : undefined);

    await prisma.customer.update({
      where: { id: customer.id },
      data: {
        ...(newName ? { name: newName.trim() } : {}),
        ...(category ? { notes: category } : {}),
        ...(phone !== undefined ? { phone: phone?.trim() || null } : {}),
        ...(resolvedAddress !== undefined ? { address: resolvedAddress } : {}),
      },
    });
  }
  cacheDelPattern('customers:*').catch(() => {});
  return res.json({ message: 'Customer updated successfully' });
});

export default router;
