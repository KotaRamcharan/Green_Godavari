import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authenticate, requireOwner);

// ─── GET Business Settings ─────────────────────────────────────
router.get('/settings', async (req: AuthRequest, res: Response) => {
  const business = await prisma.business.findUnique({
    where: { id: req.user!.businessId },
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
  return res.json(business);
});

// ─── PATCH Business Settings ───────────────────────────────────
router.patch('/settings', async (req: AuthRequest, res: Response) => {
  const { name, legalName, pan, address, city, state, pincode, phone, email, currency, timezone, language } = req.body;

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
    where: { id: req.user!.businessId },
    data,
  });

  return res.json({ success: true, message: 'Business settings updated', data: updated });
});

// ─── GET Departments ───────────────────────────────────────────
router.get('/departments', async (req: AuthRequest, res: Response) => {
  const departments = await prisma.department.findMany({
    where: { businessId: req.user!.businessId },
    select: { id: true, name: true, description: true, createdAt: true },
    orderBy: { name: 'asc' },
  });

  return res.json({ data: departments });
});

// ─── POST Create Department ───────────────────────────────────
router.post('/departments', async (req: AuthRequest, res: Response) => {
  const { name, description } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Department name is required' });

  const trimmedName = name.trim();
  let existing = await prisma.department.findFirst({
    where: { businessId: req.user!.businessId, name: { equals: trimmedName, mode: 'insensitive' } },
  });

  if (existing) {
    return res.status(200).json(existing);
  }

  const dept = await prisma.department.create({
    data: {
      businessId: req.user!.businessId,
      name: trimmedName,
      description: description?.trim() || null,
    },
  });

  return res.status(201).json(dept);
});

// ─── GET Branches ──────────────────────────────────────────────
router.get('/branches', async (req: AuthRequest, res: Response) => {
  const branches = await prisma.branch.findMany({
    where: { businessId: req.user!.businessId },
    select: { id: true, name: true, address: true, phone: true, isHead: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });

  return res.json({ data: branches });
});

// ─── POST Create Branch ────────────────────────────────────────
router.post('/branches', async (req: AuthRequest, res: Response) => {
  const { name, address, phone, isHead } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Branch name is required' });

  const branch = await prisma.branch.create({
    data: {
      businessId: req.user!.businessId,
      name: name.trim(),
      address: address?.trim() || null,
      phone: phone?.trim() || null,
      isHead: Boolean(isHead),
    },
  });

  return res.status(201).json(branch);
});

export default router;
