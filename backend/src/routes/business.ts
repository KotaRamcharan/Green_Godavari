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

// ─── PATCH Business Settings ───────────────────────────────────
router.patch('/settings', async (req: AuthRequest, res: Response) => {
  const { name, legalName, pan, address, city, state, pincode, phone, email, currency, timezone, language } = req.body;
  const bizId = req.user!.businessId;

  const data: Record<string, any> = {};
  if (name !== undefined) data.name = name.trim();
  if (legalName !== undefined) data.legalName = legalName?.trim() || null;
  if (pan !== undefined) data.pan = pan?.trim() || null;
  if (address !== undefined) data.address = address?.trim() || null;
  if (city !== undefined) data.city = city?.trim() || null;
  if (state !== undefined) data.state = state?.trim() || null;
  if (pincode !== undefined) data.pincode = pincode?.trim() || null;
  if (phone !== undefined) data.phone = phone?.trim() || null;
  if (email !== undefined) data.email = email?.trim() || null;
  if (currency !== undefined) data.currency = currency;
  if (timezone !== undefined) data.timezone = timezone;
  if (language !== undefined) data.language = language;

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
  const { name, address, phone, isHead } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Branch name is required' });

  const bizId = req.user!.businessId;
  const branch = await prisma.branch.create({
    data: {
      businessId: bizId,
      name: name.trim(),
      address: address?.trim() || null,
      phone: phone?.trim() || null,
      isHead: Boolean(isHead),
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
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return res.status(400).json({ error: 'Valid year and month are required' });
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
