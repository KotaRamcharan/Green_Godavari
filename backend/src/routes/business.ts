import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheGet, cacheSet, cacheDel } from '../lib/redis';

const router = Router();
router.use(authenticate, requireOwner);

// ─── GET Business Settings ─────────────────────────────────────
router.get('/settings', async (req: AuthRequest, res: Response) => {
  const bizId = req.user!.businessId;
  const cacheKey = `business:settings:${bizId}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json(cached);

  const business = await prisma.business.findUnique({
    where: { id: bizId },
    select: {
      id: true,
      name: true,
      legalName: true,
      pan: true,
      address: true,
      city: true,
      state: true,
      pincode: true,
      phone: true,
      email: true,
      logoUrl: true,
      currency: true,
      timezone: true,
      language: true,
      createdAt: true,
    },
  });

  if (!business) return res.status(404).json({ error: 'Business not found' });
  cacheSet(cacheKey, business, 300).catch(() => {});
  return res.json(business);
});

const settingsPatchSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  legalName: z.string().trim().max(200).nullable().optional(),
  pan: z.string().trim().max(20).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  state: z.string().trim().max(100).nullable().optional(),
  pincode: z.string().trim().max(20).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  email: z.string().trim().email().max(160).or(z.literal('')).nullable().optional(),
  currency: z.string().trim().min(1).max(10).optional(),
  timezone: z.string().trim().min(1).max(60).optional(),
  language: z.string().trim().min(1).max(20).optional(),
});

const createBranchSchema = z.object({
  name: z.string().trim().min(1, 'Branch name is required').max(120),
  address: z.string().trim().max(300).optional(),
  phone: z.string().trim().max(30).optional(),
  isHead: z.boolean().optional(),
});

// ─── PATCH Business Settings ───────────────────────────────────
router.patch('/settings', async (req: AuthRequest, res: Response) => {
  const parsed = settingsPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid business settings', details: parsed.error.issues });
  }
  const bizId = req.user!.businessId;
  const s = parsed.data;
  const data: Record<string, any> = {};
  if (s.name !== undefined) data.name = s.name;
  if (s.legalName !== undefined) data.legalName = s.legalName || null;
  if (s.pan !== undefined) data.pan = s.pan || null;
  if (s.address !== undefined) data.address = s.address || null;
  if (s.city !== undefined) data.city = s.city || null;
  if (s.state !== undefined) data.state = s.state || null;
  if (s.pincode !== undefined) data.pincode = s.pincode || null;
  if (s.phone !== undefined) data.phone = s.phone || null;
  if (s.email !== undefined) data.email = s.email || null;
  if (s.currency !== undefined) data.currency = s.currency;
  if (s.timezone !== undefined) data.timezone = s.timezone;
  if (s.language !== undefined) data.language = s.language;

  if (!Object.keys(data).length) {
    return res.status(400).json({ error: 'No changes provided' });
  }

  const updated = await prisma.business.update({
    where: { id: bizId },
    data,
  });

  cacheDel(`business:settings:${bizId}`).catch(() => {});
  return res.json({ success: true, message: 'Business settings updated', data: updated });
});

// ─── GET Branches ──────────────────────────────────────────────
router.get('/branches', async (req: AuthRequest, res: Response) => {
  const bizId = req.user!.businessId;
  const cacheKey = `business:branches:${bizId}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json({ data: cached });

  const branches = await prisma.branch.findMany({
    where: { businessId: bizId },
    select: { id: true, name: true, address: true, phone: true, isHead: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });

  cacheSet(cacheKey, branches, 300).catch(() => {});
  return res.json({ data: branches });
});

// ─── POST Create Branch ────────────────────────────────────────
router.post('/branches', async (req: AuthRequest, res: Response) => {
  const parsed = createBranchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Branch name is required' });
  }

  const bizId = req.user!.businessId;
  const branch = await prisma.branch.create({
    data: {
      businessId: bizId,
      name: parsed.data.name,
      address: parsed.data.address || null,
      phone: parsed.data.phone || null,
      isHead: Boolean(parsed.data.isHead),
    },
  });

  cacheDel(`business:branches:${bizId}`).catch(() => {});
  return res.status(201).json(branch);
});

// ─── Working Days Configuration (Persisted in PostgreSQL) ──────
const workingDaysSchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100),
  month: z.coerce.number().int().min(1).max(12),
  targetWorkingDays: z.coerce.number().int().min(1).max(31),
  weeklyOffDays: z.array(z.number().int().min(0).max(6)).default([0]),
  overrides: z.record(z.object({
    type: z.enum(['WORKING', 'WEEKLY_OFF', 'HOLIDAY', 'CUSTOM_WORKING', 'MAINTENANCE']),
    label: z.string().max(120),
  })).default({}),
  policyName: z.string().max(120).default('Standard 6-Day Business Schedule'),
});

router.get('/working-days', async (req: AuthRequest, res: Response) => {
  const year = parseInt(String(req.query.year || new Date().getFullYear()), 10);
  const month = parseInt(String(req.query.month || new Date().getMonth() + 1), 10);
  if (!Number.isInteger(year) || year < 2020 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) {
    return res.status(400).json({ error: 'Valid year (2020-2100) and month (1-12) are required' });
  }

  const bizId = req.user!.businessId;
  const cacheKey = `business:working-days:${bizId}:${year}:${month}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json({ data: cached });

  const cfg = await prisma.workingDaysConfig.findUnique({
    where: { businessId_year_month: { businessId: bizId, year, month } },
  });

  if (cfg) cacheSet(cacheKey, cfg, 300).catch(() => {});
  return res.json({ data: cfg || null });
});

router.put('/working-days', async (req: AuthRequest, res: Response) => {
  const parsed = workingDaysSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid working days configuration', details: parsed.error.issues });
  }

  const bizId = req.user!.businessId;
  const { year, month, targetWorkingDays, weeklyOffDays, overrides, policyName } = parsed.data;

  const saved = await prisma.workingDaysConfig.upsert({
    where: { businessId_year_month: { businessId: bizId, year, month } },
    update: { targetWorkingDays, weeklyOffDays, overrides, policyName },
    create: { businessId: bizId, year, month, targetWorkingDays, weeklyOffDays, overrides, policyName },
  });

  cacheDel(`business:working-days:${bizId}:${year}:${month}`).catch(() => {});
  return res.json({ success: true, data: saved });
});

export default router;
