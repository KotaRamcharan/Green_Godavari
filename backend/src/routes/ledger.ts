import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheGet, cacheSet, cacheDelPattern } from '../lib/redis';
import { smsReminderQueue, whatsappQueue, invoicePdfQueue } from '../queues';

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
  amount: z.number().positive(),
  description: z.string().optional(),
  invoiceId: z.string().optional(),
  date: z.string().optional(),
  gstAmount: z.number().default(0),
  gstRate: z.number().default(0),
  tdsAmount: z.number().default(0),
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
router.get('/', async (req: AuthRequest, res: Response) => {
  const { customerId, supplierId, type, from, to, page = '1', limit = '50' } = req.query as Record<string, string>;
  const take = Math.min(parseInt(limit), 200);
  const skip = (parseInt(page) - 1) * take;

  const where: any = {};
  if (customerId) where.customerId = customerId;
  if (supplierId) where.supplierId = supplierId;
  if (type) where.type = type;
  if (from || to) {
    where.date = {};
    if (from) where.date.gte = new Date(from);
    if (to) where.date.lte = new Date(to);
  }

  const cacheKey = `ledger:${JSON.stringify(where)}:${page}:${take}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json(cached);

  const [entries, total] = await Promise.all([
    prisma.ledgerEntry.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        supplier: { select: { id: true, name: true } },
      },
      orderBy: { date: 'desc' },
      take, skip,
    }),
    prisma.ledgerEntry.count({ where }),
  ]);

  const result = { data: entries, meta: { total, page: parseInt(page), limit: take, totalPages: Math.ceil(total / take) } };
  await cacheSet(cacheKey, result, 60);
  return res.json(result);
});

/**
 * @swagger
 * /ledger:
 *   post:
 *     summary: Create a ledger entry (credit/debit)
 *     tags: [Ledger]
 */
router.post('/', async (req: AuthRequest, res: Response) => {
  const result = entrySchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Validation failed', details: result.error.issues });

  const data = result.data;
  let customerId = data.customerId;

  // Resolve or create customer by name if customerId is not provided
  if (!customerId && data.customerName && req.user?.businessId) {
    let customer = await prisma.customer.findFirst({
      where: { name: data.customerName, businessId: req.user.businessId },
    });
    if (!customer) {
      customer = await prisma.customer.create({
        data: {
          name: data.customerName,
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

  const { customerName: _cName, category: _cat, ...restData } = data;
  const entry = await prisma.ledgerEntry.create({
    data: {
      ...restData,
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

  // Auto send payment reminder if debit
  if (data.type === 'DEBIT' && entry.customer?.phone) {
    await smsReminderQueue.add({
      phone: entry.customer.phone,
      message: `Dear ${entry.customer.name}, you have an outstanding balance of ₹${Math.abs(balance).toFixed(2)}. Please make payment at your earliest.`,
    }, { delay: 24 * 60 * 60 * 1000 }); // 24 hours later
  }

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

  const totalCredit = entries.filter((e) => e.type === 'CREDIT').reduce((s, e) => s + e.amount, 0);
  const totalDebit = entries.filter((e) => e.type === 'DEBIT').reduce((s, e) => s + e.amount, 0);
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
 *     summary: Send payment reminder via SMS and WhatsApp
 *     tags: [Ledger]
 */
router.post('/send-reminder/:entityId', requireOwner, async (req: AuthRequest, res: Response) => {
  const { entityId } = req.params;
  const customer = await prisma.customer.findUnique({ where: { id: entityId } });
  if (!customer?.phone) return res.status(404).json({ error: 'Customer not found or no phone' });

  const msg = `Dear ${customer.name}, your current outstanding is ₹${Math.abs(customer.balance).toFixed(2)}. Please clear your dues. - Buzcore`;

  await smsReminderQueue.add({ phone: customer.phone, message: msg });
  await whatsappQueue.add({ phone: customer.phone, message: msg });

  return res.json({ message: 'Reminder queued for SMS and WhatsApp' });
});

export default router;
