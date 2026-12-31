import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheGet, cacheSet, cacheDelPattern } from '../lib/redis';
import { categoryLabel, getModuleAccess, isCategoryAllowed } from '../lib/access';
import { recomputeCustomerBalances } from '../lib/ledger';

const router = Router();
router.use(authenticate);

/** Normalizes customer name or village/route for duplicate comparison (trim, collapse spaces, lowercase). */
const normKey = (s?: string | null): string =>
  (s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

async function findCustomerDuplicate(
  businessId: string,
  name: string,
  address?: string | null,
  excludeId?: string,
) {
  const candidates = await prisma.customer.findMany({
    where: {
      businessId,
      name: { equals: name.trim(), mode: 'insensitive' },
      ...(excludeId ? { NOT: { id: excludeId } } : {}),
    },
    select: { id: true, name: true, address: true },
  });
  const targetAddr = normKey(address);
  return candidates.find((c) => normKey(c.address) === targetAddr) || null;
}

function duplicateCustomerMessage(name: string, address?: string | null): string {
  const cleanAddr = (address ?? '').trim();
  return cleanAddr
    ? `Customer "${name}" in "${cleanAddr}" already exists.`
    : `Customer "${name}" already exists. Add a village/route to add another business with the same name.`;
}

async function applyCustomerUpdate(
  req: AuthRequest,
  res: Response,
  customer: { id: string; name: string; notes: string | null; address: string | null },
) {
  const { newName, category, phone, address, village, city } = req.body ?? {};
  const access = await getModuleAccess(req);
  if (!isCategoryAllowed(access, customer.notes)) {
    return res.status(403).json({ error: `You do not have access to the ${categoryLabel(customer.notes)} module.` });
  }
  const cleanCategory = category !== undefined ? String(category).trim().toUpperCase() : undefined;
  if (cleanCategory && cleanCategory !== 'HOTELS' && cleanCategory !== 'SHOP') {
    return res.status(400).json({ error: 'Category must be HOTELS or SHOP' });
  }
  if (cleanCategory && !isCategoryAllowed(access, cleanCategory)) {
    return res.status(403).json({ error: `You do not have access to the ${categoryLabel(cleanCategory)} module.` });
  }
  const cleanNewName = typeof newName === 'string' && newName.trim() ? newName.trim() : undefined;
  if (cleanNewName && cleanNewName.toLowerCase() !== customer.name.toLowerCase() && !access.isOwner) {
    return res.status(403).json({ error: 'Only the owner can rename a customer.' });
  }

  const cleanOpt = (v: unknown) => (typeof v === 'string' ? v.trim() || null : null);
  const resolvedAddress = village !== undefined || city !== undefined
    ? (cleanOpt(village) || cleanOpt(city))
    : (address !== undefined ? cleanOpt(address) : undefined);

  const effectiveName = cleanNewName ?? customer.name;
  const effectiveAddress = resolvedAddress !== undefined ? resolvedAddress : customer.address;
  const nameChanged = normKey(effectiveName) !== normKey(customer.name);
  const addressChanged = normKey(effectiveAddress) !== normKey(customer.address);

  if (nameChanged || addressChanged) {
    const collision = await findCustomerDuplicate(req.user!.businessId, effectiveName, effectiveAddress, customer.id);
    if (collision) {
      return res.status(409).json({ error: duplicateCustomerMessage(effectiveName, effectiveAddress) });
    }
  }

  await prisma.customer.update({
    where: { id: customer.id },
    data: {
      ...(cleanNewName ? { name: cleanNewName } : {}),
      ...(cleanCategory ? { notes: cleanCategory } : {}),
      ...(phone !== undefined ? { phone: cleanOpt(phone) } : {}),
      ...(resolvedAddress !== undefined ? { address: resolvedAddress } : {}),
    },
  });

  cacheDelPattern('customers:*').catch(() => {});
  cacheDelPattern('ledger:*').catch(() => {});
  cacheDelPattern('dashboard:*').catch(() => {});
  return res.json({ message: 'Customer updated successfully' });
}

async function applyCustomerDelete(
  res: Response,
  customer: { id: string; name: string },
) {
  try {
    await prisma.$transaction([
      prisma.ledgerEntry.deleteMany({ where: { customerId: customer.id } }),
      prisma.customer.delete({ where: { id: customer.id } }),
    ]);
  } catch {
    return res.status(409).json({ error: `Cannot delete "${customer.name}" because linked invoices or payments exist.` });
  }
  cacheDelPattern('ledger:*').catch(() => {});
  cacheDelPattern('customers:*').catch(() => {});
  cacheDelPattern('dashboard:*').catch(() => {});
  return res.json({ message: `Customer ${customer.name} and associated transactions deleted successfully` });
}

// ─── Schemas ─────────────────────────────────────────────────
const entrySchema = z.object({
  customerId: z.string().optional(),
  customerName: z.string().optional(),
  category: z.string().optional(),
  supplierId: z.string().optional(),
  branchId: z.string().optional(),
  type: z.enum(['CREDIT', 'DEBIT']),
  amount: z.coerce.number().finite().positive().max(100_000_000),
  description: z.string().optional(),
  note: z.string().optional(),
  totalPieces: z.coerce.number().finite().nonnegative().optional(),
  items: z.any().optional(),
  invoiceId: z.string().optional(),
  date: z.string().optional(),
  tdsAmount: z.coerce.number().finite().min(0).max(100_000_000).default(0),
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
  const access = await getModuleAccess(req);
  const filterAllowed = (rows: any[]) =>
    access.isOwner ? rows : rows.filter((c) => isCategoryAllowed(access, c.notes));

  const cacheKey = `customers:${req.user!.businessId}`;
  const cached = await cacheGet<any[]>(cacheKey);
  if (cached) return res.json({ data: filterAllowed(cached) });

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
  return res.json({ data: filterAllowed(customers) });
});

router.post('/customers', async (req: AuthRequest, res: Response) => {
  const { name, phone, address, village, city, creditLimit, category } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Customer name is required' });
  }
  const targetCategory = String(category || 'HOTELS').toUpperCase() === 'SHOP' ? 'SHOP' : 'HOTELS';
  const access = await getModuleAccess(req);
  if (!isCategoryAllowed(access, targetCategory)) {
    return res.status(403).json({ error: `You do not have access to the ${categoryLabel(targetCategory)} module.` });
  }
  const cleanName = name.trim();
  const rawLimit = creditLimit !== undefined ? parseFloat(creditLimit) : 0;
  const safeLimit = Number.isFinite(rawLimit) && rawLimit >= 0 ? rawLimit : 0;
  const pickStr = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const resolvedAddress = pickStr(village) || pickStr(city) || pickStr(address);

  const existing = await findCustomerDuplicate(req.user!.businessId, cleanName, resolvedAddress);
  if (existing) {
    return res.status(409).json({ error: duplicateCustomerMessage(cleanName, resolvedAddress) });
  }

  const customer = await prisma.customer.create({
    data: {
      name: cleanName,
      phone: pickStr(phone),
      address: resolvedAddress,
      creditLimit: safeLimit,
      notes: targetCategory,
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

  const access = await getModuleAccess(req);
  const isOwner = access.isOwner;
  const filterEntriesForRole = (rows: any[]) => {
    if (isOwner) return rows;
    return rows
      .filter((e) => !e.customer || isCategoryAllowed(access, e.customer.notes))
      .map(({ addedById: _id, addedByName: _name, ...rest }) => rest);
  };

  const cacheKey = `ledger:list:${bizId}:${customerId || ''}:${supplierId || ''}:${type || ''}:${from || ''}:${to || ''}:${parsedPage}:${take}`;
  const cached = await cacheGet<any>(cacheKey);
  if (cached) return res.json({ ...cached, data: filterEntriesForRole(cached.data || []) });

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
  if (type === 'CREDIT' || type === 'DEBIT') where.type = type;
  if (from || to) {
    const dateRange: Record<string, Date> = {};
    if (from) {
      const d = new Date(from);
      if (!isNaN(d.getTime())) dateRange.gte = d;
    }
    if (to) {
      const d = new Date(to);
      if (!isNaN(d.getTime())) dateRange.lte = d;
    }
    if (Object.keys(dateRange).length > 0) where.date = dateRange;
  }

  const [entries, total] = await Promise.all([
    prisma.ledgerEntry.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, phone: true, notes: true, balance: true, address: true } },
        supplier: { select: { id: true, name: true } },
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take, skip,
    }),
    prisma.ledgerEntry.count({ where }),
  ]);

  const result = { data: entries, meta: { total, page: parsedPage, limit: take, totalPages: Math.ceil(total / take) } };
  cacheSet(cacheKey, result, 60).catch(() => {});
  return res.json({ ...result, data: filterEntriesForRole(entries) });
});

router.post('/', async (req: AuthRequest, res: Response) => {
  const result = entrySchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Validation failed', details: result.error.issues });

  const data = result.data;
  const bizId = req.user!.businessId;
  const access = await getModuleAccess(req);
  let customerId = data.customerId;

  // 1. Fast customer resolution + module access check
  if (customerId) {
    const customer = await prisma.customer.findFirst({
      where: { id: customerId, businessId: bizId },
      select: { id: true, notes: true },
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    if (!isCategoryAllowed(access, customer.notes)) {
      return res.status(403).json({ error: `You do not have access to the ${categoryLabel(customer.notes)} module.` });
    }
  } else if (data.customerName && bizId) {
    const cleanCustomerName = data.customerName.trim();
    const pickOpt = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    const reqAddress = pickOpt((data as any).village) || pickOpt((data as any).city) || pickOpt((data as any).address);
    const matches = await prisma.customer.findMany({
      where: { name: { equals: cleanCustomerName, mode: 'insensitive' }, businessId: bizId },
      select: { id: true, notes: true, address: true },
    });
    let customer = reqAddress
      ? matches.find((m) => normKey(m.address) === normKey(reqAddress))
      : matches.length === 1
        ? matches[0]
        : undefined;

    if (!customer && !reqAddress && matches.length > 1) {
      const routes = matches.map((m) => m.address || 'No Route').join(', ');
      return res.status(409).json({
        error: `Multiple customers named "${cleanCustomerName}" exist (${routes}). Select one by village/route.`,
      });
    }
    if (customer && !isCategoryAllowed(access, customer.notes)) {
      return res.status(403).json({ error: `You do not have access to the ${categoryLabel(customer.notes)} module.` });
    }
    if (!customer) {
      const targetCategory = String(data.category || 'HOTELS').toUpperCase() === 'SHOP' ? 'SHOP' : 'HOTELS';
      if (!isCategoryAllowed(access, targetCategory)) {
        return res.status(403).json({ error: `You do not have access to the ${categoryLabel(targetCategory)} module.` });
      }
      customer = await prisma.customer.create({
        data: {
          name: cleanCustomerName,
          notes: targetCategory,
          address: reqAddress,
          businessId: bizId,
        },
        select: { id: true, notes: true, address: true },
      });
      cacheDelPattern('customers:*').catch(() => {});
    }
    customerId = customer.id;
  }

  if (data.supplierId && !customerId) {
    const supplier = await prisma.supplier.findFirst({
      where: { id: data.supplierId, businessId: bizId },
      select: { id: true },
    });
    if (!supplier) return res.status(404).json({ error: 'Supplier not found' });
  }

  // Prevent cross-tenant IDOR on optional branchId / invoiceId links
  if (data.branchId) {
    const branch = await prisma.branch.findFirst({
      where: { id: data.branchId, businessId: bizId },
      select: { id: true },
    });
    if (!branch) return res.status(400).json({ error: 'Invalid branch' });
  }
  if (data.invoiceId) {
    const invoice = await prisma.invoice.findFirst({
      where: { id: data.invoiceId, businessId: bizId },
      select: { id: true },
    });
    if (!invoice) return res.status(400).json({ error: 'Invalid invoice' });
  }

  const parsedEntryDate = data.date ? new Date(data.date) : new Date();
  if (Number.isNaN(parsedEntryDate.getTime())) {
    return res.status(400).json({ error: 'Invalid date' });
  }

  const { customerName: _cName, category: _cat, note, totalPieces, items, ...restData } = data;
  const description = data.description || note;
  const actor = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: { firstName: true, lastName: true },
  });
  const addedByName = actor ? `${actor.firstName} ${actor.lastName}`.trim() : null;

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
      data: {
        ...restData,
        businessId: bizId,
        description,
        customerId,
        balance: party?.balance ?? delta,
        date: parsedEntryDate,
        addedById: req.user!.userId,
        addedByName,
      },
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
    select: { id: true, name: true, balance: true, creditLimit: true, notes: true },
  });

  if (customer) {
    const access = await getModuleAccess(req);
    if (!isCategoryAllowed(access, customer.notes)) {
      return res.status(403).json({ error: `You do not have access to the ${categoryLabel(customer.notes)} module.` });
    }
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

  const access = await getModuleAccess(req);
  if (customer) {
    if (!isCategoryAllowed(access, customer.notes)) {
      return res.status(403).json({ error: `You do not have access to the ${categoryLabel(customer.notes)} module.` });
    }
    where.customerId = entityId;
  } else {
    supplier = await prisma.supplier.findFirst({ where: { id: entityId, businessId } });
    if (!supplier) return res.status(404).json({ error: 'Entity not found' });
    where.supplierId = entityId;
  }

  if (from) {
    const d = new Date(from);
    if (Number.isNaN(d.getTime())) return res.status(400).json({ error: 'Invalid from date' });
    where.date = { ...(where.date || {}), gte: d };
  }
  if (to) {
    const d = new Date(to);
    if (Number.isNaN(d.getTime())) return res.status(400).json({ error: 'Invalid to date' });
    where.date = { ...(where.date || {}), lte: d };
  }

  const entries = await prisma.ledgerEntry.findMany({
    where,
    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
  });

  const totalCredit = entries.filter((e: any) => e.type === 'CREDIT').reduce((s: number, e: any) => s + e.amount, 0);
  const totalDebit = entries.filter((e: any) => e.type === 'DEBIT').reduce((s: number, e: any) => s + e.amount, 0);
  const closingBalance = entries.length ? entries[entries.length - 1].balance : 0;

  const isOwner = req.user!.role === 'OWNER' || req.user!.role === 'ADMIN';
  const safeEntries = isOwner ? entries : entries.map(({ addedById: _id, addedByName: _name, ...rest }) => rest);

  return res.json({
    entity: customer || supplier,
    entries: safeEntries,
    summary: { totalCredit, totalDebit, closingBalance },
  });
});

/**
 * @swagger
 * /ledger/send-reminder/{entityId}:
 *   post:
 *     summary: Generate payment reminder with optional WhatsApp link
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

router.delete('/customer-by-id/:id', requireOwner, async (req: AuthRequest, res: Response) => {
  const customer = await prisma.customer.findFirst({
    where: { id: req.params.id, businessId: req.user!.businessId },
    select: { id: true, name: true },
  });
  if (!customer) return res.status(404).json({ error: 'Customer not found' });
  return applyCustomerDelete(res, customer);
});

router.patch('/customer-by-id/:id', async (req: AuthRequest, res: Response) => {
  const customer = await prisma.customer.findFirst({
    where: { id: req.params.id, businessId: req.user!.businessId },
    select: { id: true, name: true, notes: true, address: true },
  });
  if (!customer) return res.status(404).json({ error: 'Customer not found' });
  return applyCustomerUpdate(req, res, customer);
});

/**
 * @swagger
 * /ledger/customer/{name}:
 *   delete:
 *     summary: Delete a customer and their ledger transactions (owner only)
 *     tags: [Ledger]
 */
router.delete('/customer/:name', requireOwner, async (req: AuthRequest, res: Response) => {
  const customerName = decodeURIComponent(req.params.name).trim();
  const qAddr = typeof req.query.address === 'string' ? req.query.address : undefined;
  const matches = await prisma.customer.findMany({
    where: { name: { equals: customerName, mode: 'insensitive' }, businessId: req.user!.businessId },
    select: { id: true, name: true, address: true },
  });
  if (matches.length > 1 && qAddr === undefined) {
    return res.status(409).json({ error: `Multiple customers named "${customerName}" exist. Please delete by ID.` });
  }
  const customer = qAddr !== undefined
    ? matches.find((m) => normKey(m.address) === normKey(qAddr))
    : matches[0];
  if (!customer) {
    cacheDelPattern('ledger:*').catch(() => {});
    cacheDelPattern('customers:*').catch(() => {});
    return res.json({ message: `Customer ${customerName} and associated transactions deleted successfully` });
  }
  return applyCustomerDelete(res, customer);
});

/**
 * @swagger
 * /ledger/customer/{name}:
 *   patch:
 *     summary: Update customer details
 *     tags: [Ledger]
 */
router.patch('/customer/:name', async (req: AuthRequest, res: Response) => {
  const customerName = decodeURIComponent(req.params.name).trim();
  const curAddr = typeof req.body?.currentAddress === 'string' ? req.body.currentAddress : undefined;
  const matches = await prisma.customer.findMany({
    where: { name: { equals: customerName, mode: 'insensitive' }, businessId: req.user!.businessId },
    select: { id: true, name: true, notes: true, address: true },
  });
  if (matches.length > 1 && curAddr === undefined) {
    return res.status(409).json({ error: `Multiple customers named "${customerName}" exist. Please update by ID.` });
  }
  const customer = curAddr !== undefined
    ? matches.find((m) => normKey(m.address) === normKey(curAddr))
    : matches[0];
  if (!customer) {
    cacheDelPattern('customers:*').catch(() => {});
    cacheDelPattern('ledger:*').catch(() => {});
    return res.json({ message: 'Customer updated successfully' });
  }
  return applyCustomerUpdate(req, res, customer);
});

/**
 * @swagger
 * /ledger/{id}:
 *   delete:
 *     summary: Delete a single ledger entry and recompute balance (owner only)
 *     tags: [Ledger]
 */
router.delete('/:id', requireOwner, async (req: AuthRequest, res: Response) => {
  const entryId = req.params.id?.trim();
  const bizId = req.user!.businessId;
  if (!entryId) return res.status(400).json({ error: 'Entry ID is required' });

  const existing = await prisma.ledgerEntry.findFirst({
    where: {
      id: entryId,
      OR: [
        { businessId: bizId },
        { customer: { businessId: bizId } },
        { supplier: { businessId: bizId } },
      ],
    },
    select: { id: true, customerId: true, supplierId: true, type: true, amount: true },
  });
  if (!existing) return res.status(404).json({ error: 'Ledger entry not found' });

  const reverseDelta = existing.type === 'CREDIT' ? -existing.amount : existing.amount;
  const newBalance = await prisma.$transaction(async (tx) => {
    await tx.ledgerEntry.delete({ where: { id: existing.id } });
    if (existing.customerId) {
      return recomputeCustomerBalances(tx, existing.customerId);
    }
    if (existing.supplierId) {
      const updatedSupplier = await tx.supplier.update({
        where: { id: existing.supplierId },
        data: { balance: { increment: reverseDelta } },
        select: { balance: true },
      });
      return updatedSupplier.balance;
    }
    return null;
  });

  cacheDelPattern('ledger:*').catch(() => {});
  cacheDelPattern('customers:*').catch(() => {});
  cacheDelPattern('dashboard:*').catch(() => {});

  return res.json({ success: true, deletedId: existing.id, newBalance });
});

export default router;
