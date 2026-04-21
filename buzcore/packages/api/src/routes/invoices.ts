import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { invoicePdfQueue, whatsappQueue, smsReminderQueue } from '../queues';

const router = Router();
router.use(authenticate);

const lineItemSchema = z.object({
  description: z.string(),
  quantity: z.number().positive(),
  unit: z.string().optional(),
  rate: z.number().nonnegative(),
  gstRate: z.number().default(18),
  hsnCode: z.string().optional(),
});

const invoiceSchema = z.object({
  customerId: z.string(),
  dueDate: z.string().datetime().optional(),
  notes: z.string().optional(),
  termsConditions: z.string().optional(),
  discountAmount: z.number().default(0),
  lineItems: z.array(lineItemSchema).min(1),
});

/**
 * @swagger
 * /invoices:
 *   get:
 *     summary: List invoices
 *     tags: [Invoices]
 */
router.get('/', async (req: AuthRequest, res: Response) => {
  const { status, customerId, page = '1', limit = '20' } = req.query as Record<string, string>;
  const take = Math.min(parseInt(limit), 100);
  const skip = (parseInt(page) - 1) * take;

  const where: any = {};
  if (status) where.status = status;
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

  return res.json({ data: invoices, meta: { total, page: parseInt(page), limit: take, totalPages: Math.ceil(total / take) } });
});

/**
 * @swagger
 * /invoices:
 *   post:
 *     summary: Create GST-compliant invoice
 *     tags: [Invoices]
 */
router.post('/', requireOwner, async (req: AuthRequest, res: Response) => {
  const result = invoiceSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Validation failed', details: result.error.issues });

  const { customerId, dueDate, notes, termsConditions, discountAmount, lineItems } = result.data;

  // Compute totals
  const computedItems = lineItems.map((item) => ({
    ...item,
    amount: item.quantity * item.rate,
    gstAmount: (item.quantity * item.rate * item.gstRate) / 100,
  }));
  const subtotal = computedItems.reduce((s, i) => s + i.amount, 0);
  const gstAmount = computedItems.reduce((s, i) => s + i.gstAmount, 0);
  const totalAmount = subtotal + gstAmount - discountAmount;

  // Generate invoice number
  const count = await prisma.invoice.count();
  const invoiceNumber = `INV-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;

  const invoice = await prisma.invoice.create({
    data: {
      invoiceNumber,
      businessId: req.user!.businessId,
      customerId,
      dueDate: dueDate ? new Date(dueDate) : undefined,
      notes, termsConditions, discountAmount,
      subtotal, gstAmount, totalAmount, paidAmount: 0,
      status: 'DRAFT',
      lineItems: { create: computedItems },
    },
    include: {
      lineItems: true,
      customer: { select: { id: true, name: true, phone: true, email: true, address: true, gstin: true } },
    },
  });

  // Queue PDF generation
  await invoicePdfQueue.add({ invoiceId: invoice.id });

  return res.status(201).json(invoice);
});

/**
 * @swagger
 * /invoices/{id}:
 *   get:
 *     summary: Get invoice details
 *     tags: [Invoices]
 */
router.get('/:id', async (req: AuthRequest, res: Response) => {
  const invoice = await prisma.invoice.findUnique({
    where: { id: req.params.id },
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

  const invoice = await prisma.invoice.update({
    where: { id: req.params.id },
    data: { status },
    include: { customer: { select: { name: true, phone: true, email: true } } },
  });

  // Send WhatsApp notification on SENT
  if (status === 'SENT' && invoice.customer?.phone) {
    await whatsappQueue.add({
      phone: invoice.customer.phone,
      message: `Dear ${invoice.customer.name}, Invoice #${invoice.invoiceNumber} for ₹${invoice.totalAmount.toFixed(2)} has been sent. Please download: ${invoice.pdfUrl || 'link pending'}`,
    });
  }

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
  if (!amount || !method) return res.status(400).json({ error: 'amount and method required' });

  const invoice = await prisma.invoice.findUnique({ where: { id: req.params.id } });
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

  const newPaid = invoice.paidAmount + amount;
  const newStatus = newPaid >= invoice.totalAmount ? 'PAID' : 'SENT';

  await prisma.$transaction([
    prisma.payment.create({
      data: {
        businessId: req.user!.businessId,
        invoiceId: invoice.id,
        customerId: invoice.customerId,
        amount, method, reference, upiTxnId,
      },
    }),
    prisma.invoice.update({
      where: { id: invoice.id },
      data: { paidAmount: newPaid, status: newStatus },
    }),
  ]);

  return res.json({ message: 'Payment recorded', paidAmount: newPaid, status: newStatus });
});

/**
 * @swagger
 * /invoices/{id}/upi-link:
 *   get:
 *     summary: Generate UPI payment link for invoice
 *     tags: [Invoices]
 */
router.get('/:id/upi-link', async (req: AuthRequest, res: Response) => {
  const invoice = await prisma.invoice.findUnique({ where: { id: req.params.id } });
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

  const outstanding = invoice.totalAmount - invoice.paidAmount;
  const upiLink = `upi://pay?pa=${process.env.UPI_VPA || 'buzcore@upi'}&pn=Buzcore&am=${outstanding.toFixed(2)}&cu=INR&tn=Invoice ${invoice.invoiceNumber}`;

  await prisma.invoice.update({ where: { id: invoice.id }, data: { upiLink } });
  return res.json({ upiLink, amount: outstanding });
});

export default router;
