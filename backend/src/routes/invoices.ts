import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheGet, cacheSet, cacheDelPattern } from '../lib/redis';

const router = Router();
router.use(authenticate);

async function requireInvoiceRead(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.user!.role === 'OWNER' || req.user!.role === 'ADMIN') return next();
  const u = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: { permissions: true },
  });
  if (u?.permissions?.includes('invoices')) return next();
  return res.status(403).json({ error: 'You do not have permission to view invoices.' });
}

const lineItemSchema = z.object({
  description: z.string().trim().min(1),
  quantity: z.coerce.number().finite().positive().max(1_000_000),
  unit: z.string().trim().max(20).optional(),
  rate: z.coerce.number().finite().nonnegative().max(10_000_000),
});

const invoiceSchema = z.object({
  customerId: z.string(),
  dueDate: z.string().datetime().optional(),
  notes: z.string().optional(),
  termsConditions: z.string().optional(),
  discountAmount: z.coerce.number().finite().nonnegative().default(0),
  lineItems: z.array(lineItemSchema).min(1),
});

/**
 * @swagger
 * /invoices:
 *   get:
 *     summary: List invoices
 *     tags: [Invoices]
 */
router.get('/', requireInvoiceRead, async (req: AuthRequest, res: Response) => {
  const { status, customerId, page = '1', limit = '20' } = req.query as Record<string, string>;
  const take = Math.max(1, Math.min(parseInt(limit) || 20, 100));
  const parsedPage = Math.max(1, parseInt(page) || 1);
  const skip = (parsedPage - 1) * take;
  const bizId = req.user!.businessId;

  const cacheKey = `invoices:list:${bizId}:${status || ''}:${customerId || ''}:${parsedPage}:${take}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json(cached);

  const VALID_STATUSES = ['DRAFT', 'SENT', 'PAID', 'OVERDUE', 'CANCELLED'];
  const where: any = { businessId: bizId };
  if (status && VALID_STATUSES.includes(status.toUpperCase())) where.status = status.toUpperCase();
  if (customerId) where.customerId = customerId;

  const [invoices, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true } },
        lineItems: true,
        _count: { select: { payments: true } },
      },
      orderBy: { createdAt: 'desc' },
      take, skip,
    }),
    prisma.invoice.count({ where }),
  ]);

  const result = { data: invoices, meta: { total, page: parsedPage, limit: take, totalPages: Math.ceil(total / take) } };
  cacheSet(cacheKey, result, 60).catch(() => {});
  return res.json(result);
});

/**
 * @swagger
 * /invoices:
 *   post:
 *     summary: Create invoice
 *     tags: [Invoices]
 */
router.post('/', requireOwner, async (req: AuthRequest, res: Response) => {
  const result = invoiceSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Validation failed', details: result.error.issues });

  const { customerId, dueDate, notes, termsConditions, discountAmount, lineItems } = result.data;

  // Validate customer belongs to this business
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, businessId: req.user!.businessId },
  });
  if (!customer) return res.status(404).json({ error: 'Customer not found' });

  // Compute totals safely (prevent negative discount or total)
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const computedItems = lineItems.map((item) => ({
    ...item,
    amount: round2(item.quantity * item.rate),
  }));
  const subtotal = round2(computedItems.reduce((s, i) => s + i.amount, 0));
  if (discountAmount < 0 || discountAmount > subtotal) {
    return res.status(400).json({ error: 'Discount must be between 0 and the invoice subtotal' });
  }
  const totalAmount = round2(subtotal - discountAmount);

  // Generate business-scoped unique invoice number with collision retry
  const count = await prisma.invoice.count({ where: { businessId: req.user!.businessId } });
  const baseNumber = `INV-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;
  let invoice: any;
  for (let attempt = 0; attempt < 3; attempt++) {
    const invoiceNumber = attempt === 0
      ? baseNumber
      : `${baseNumber}-${Date.now().toString().slice(-4)}${attempt}`;
    try {
      invoice = await prisma.invoice.create({
        data: {
          invoiceNumber,
          businessId: req.user!.businessId,
          customerId,
          dueDate: dueDate ? new Date(dueDate) : undefined,
          notes, termsConditions, discountAmount,
          subtotal, totalAmount, paidAmount: 0,
          status: 'DRAFT',
          lineItems: { create: computedItems },
        },
        include: {
          lineItems: true,
          customer: { select: { id: true, name: true, phone: true, email: true, address: true } },
        },
      });
      break;
    } catch (err: any) {
      if (err?.code === 'P2002' && attempt < 2) continue;
      throw err;
    }
  }

  cacheDelPattern('invoices:*').catch(() => {});
  return res.status(201).json(invoice);
});

/**
 * @swagger
 * /invoices/{id}:
 *   get:
 *     summary: Get invoice details
 *     tags: [Invoices]
 */
router.get('/:id', requireInvoiceRead, async (req: AuthRequest, res: Response) => {
  const invoice = await prisma.invoice.findFirst({
    where: { id: req.params.id, businessId: req.user!.businessId },
    include: {
      lineItems: true,
      customer: true,
      payments: true,
    },
  });
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
  return res.json(invoice);
});

/**
 * @swagger
 * /invoices/{id}/status:
 *   patch:
 *     summary: Update invoice status
 *     tags: [Invoices]
 */
router.patch('/:id/status', requireOwner, async (req: AuthRequest, res: Response) => {
  const { status } = req.body;
  const valid = ['DRAFT', 'SENT', 'PAID', 'OVERDUE', 'CANCELLED'];
  if (!valid.includes(status)) return res.status(400).json({ error: 'Invalid status' });

  const existing = await prisma.invoice.findFirst({
    where: { id: req.params.id, businessId: req.user!.businessId },
  });
  if (!existing) return res.status(404).json({ error: 'Invoice not found' });

  const invoice = await prisma.invoice.update({
    where: { id: existing.id },
    data: { status },
    include: { customer: { select: { name: true, phone: true, email: true } } },
  });

  cacheDelPattern('invoices:*').catch(() => {});
  cacheDelPattern('dashboard:*').catch(() => {});
  return res.json(invoice);
});

/**
 * @swagger
 * /invoices/{id}/payment:
 *   post:
 *     summary: Record a payment against an invoice
 *     tags: [Invoices]
 */
router.post('/:id/payment', requireOwner, async (req: AuthRequest, res: Response) => {
  const { amount, method, reference, upiTxnId } = req.body;
  const numAmount = parseFloat(amount);
  if (!Number.isFinite(numAmount) || numAmount <= 0 || typeof method !== 'string' || !method.trim()) {
    return res.status(400).json({ error: 'Valid positive amount and method required' });
  }
  const cleanAmount = Math.round(numAmount * 100) / 100;

  const txOutcome = await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findFirst({
      where: { id: req.params.id, businessId: req.user!.businessId },
    });
    if (!invoice) return { statusCode: 404, error: 'Invoice not found' };
    if (invoice.status === 'CANCELLED') return { statusCode: 400, error: 'This invoice is cancelled' };
    const due = Math.round((invoice.totalAmount - invoice.paidAmount) * 100) / 100;
    if (due <= 0.01) return { statusCode: 400, error: 'This invoice is already fully paid' };
    if (cleanAmount > due + 0.01) return { statusCode: 400, error: `Amount is more than the ${due.toFixed(2)} due` };

    const newPaid = Math.round((invoice.paidAmount + cleanAmount) * 100) / 100;
    const newStatus = newPaid >= invoice.totalAmount - 0.01 ? 'PAID' : 'SENT';

    await tx.payment.create({
      data: {
        businessId: req.user!.businessId,
        invoiceId: invoice.id,
        customerId: invoice.customerId,
        amount: cleanAmount,
        method: method.trim(),
        reference: typeof reference === 'string' && reference.trim() ? reference.trim() : null,
        upiTxnId: typeof upiTxnId === 'string' && upiTxnId.trim() ? upiTxnId.trim() : null,
      },
    });
    await tx.invoice.update({
      where: { id: invoice.id },
      data: { paidAmount: newPaid, status: newStatus },
    });
    return { statusCode: 200, paidAmount: newPaid, status: newStatus };
  });

  if ('error' in txOutcome) {
    return res.status(txOutcome.statusCode).json({ error: txOutcome.error });
  }
  cacheDelPattern('invoices:*').catch(() => {});
  cacheDelPattern('dashboard:*').catch(() => {});
  return res.json({ message: 'Payment recorded', paidAmount: txOutcome.paidAmount, status: txOutcome.status });
});

/**
 * @swagger
 * /invoices/{id}/upi-link:
 *   get:
 *     summary: Generate UPI payment link for invoice
 *     tags: [Invoices]
 */
router.get('/:id/upi-link', requireInvoiceRead, async (req: AuthRequest, res: Response) => {
  const invoice = await prisma.invoice.findFirst({
    where: { id: req.params.id, businessId: req.user!.businessId },
  });
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

  const outstanding = Math.max(0, invoice.totalAmount - invoice.paidAmount);
  const vpa = encodeURIComponent(process.env.UPI_VPA || 'greengodavari@upi');
  const note = encodeURIComponent(`Invoice ${invoice.invoiceNumber}`);
  const upiLink = `upi://pay?pa=${vpa}&pn=Green+Godavari&am=${outstanding.toFixed(2)}&cu=INR&tn=${note}`;

  await prisma.invoice.update({ where: { id: invoice.id }, data: { upiLink } });
  return res.json({ upiLink, amount: outstanding });
});

export default router;
