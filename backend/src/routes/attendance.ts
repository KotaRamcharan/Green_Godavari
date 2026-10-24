import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheGet, cacheSet, cacheDelPattern } from '../lib/redis';

const router = Router();
router.use(authenticate);

// ─── GET all staff (owner only) ──────────────────────────────
/**
 * @swagger
 * /attendance:
 *   get:
 *     summary: List attendance records
 *     tags: [Attendance]
 *     parameters:
 *       - in: query
 *         name: staffId
 *         schema: { type: string }
 *       - in: query
 *         name: month
 *         schema: { type: integer }
 *       - in: query
 *         name: year
 *         schema: { type: integer }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 31 }
 */
router.get('/', async (req: AuthRequest, res: Response) => {
  const { staffId, month, year, page = '1', limit = '31' } = req.query as Record<string, string>;
  const take = Math.max(1, Math.min(parseInt(limit) || 31, 100));
  const parsedPage = Math.max(1, parseInt(page) || 1);
  const skip = (parsedPage - 1) * take;
  const bizId = req.user!.businessId;

  const targetStaffId = req.user!.role === 'OWNER' ? (staffId || undefined) : req.user!.userId;

  const cacheKey = `attendance:list:${bizId}:${targetStaffId || ''}:${month || ''}:${year || ''}:${parsedPage}:${take}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json(cached);

  const where: any = {
    staff: { businessId: bizId, role: { not: 'OWNER' } },
  };
  if (targetStaffId) where.staffId = targetStaffId;
  if (month && year) {
    const start = new Date(parseInt(year), parseInt(month) - 1, 1);
    const end = new Date(parseInt(year), parseInt(month), 0, 23, 59, 59);
    where.date = { gte: start, lte: end };
  }

  const [records, total] = await Promise.all([
    prisma.attendance.findMany({
      where,
      include: {
        staff: { select: { id: true, firstName: true, lastName: true, avatarUrl: true, employeeCode: true } },
      },
      orderBy: { date: 'desc' },
      take, skip,
    }),
    prisma.attendance.count({ where }),
  ]);

  const result = { data: records, meta: { total, page: parsedPage, limit: take, totalPages: Math.ceil(total / take) } };
  cacheSet(cacheKey, result, 30).catch(() => {});
  return res.json(result);
});

// ─── Heatmap (GitHub-style calendar) ────────────────────────
/**
 * @swagger
 * /attendance/heatmap/{staffId}:
 *   get:
 *     summary: Get attendance heatmap data for a staff member (past 365 days)
 *     tags: [Attendance]
 */
router.get('/heatmap/:staffId', requireOwner, async (req: AuthRequest, res: Response) => {
  const { staffId } = req.params;
  const cacheKey = `attendance:heatmap:${staffId}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json(cached);

  const from = new Date();
  from.setFullYear(from.getFullYear() - 1);

  const records = await prisma.attendance.findMany({
    where: { staffId, staff: { businessId: req.user!.businessId }, date: { gte: from } },
    select: { date: true, status: true, method: true },
    orderBy: { date: 'asc' },
  });

  const heatmap = records.map((r: any) => ({
    date: r.date.toISOString().split('T')[0],
    status: r.status,
    method: r.method,
    value: r.status === 'PRESENT' ? 4 : r.status === 'HALF_DAY' ? 2 : r.status === 'LATE' ? 1 : 0,
  }));

  await cacheSet(cacheKey, heatmap, 300);
  return res.json(heatmap);
});

// ─── Mark Attendance (Owner Portal Only — Manual) ─────────────
const markSchema = z.object({
  staffId: z.string(),
  method: z.literal('MANUAL').default('MANUAL'),
  checkIn: z.string().datetime().optional(),
  checkOut: z.string().datetime().optional(),
  notes: z.string().optional(),
});

/**
 * @swagger
 * /attendance/mark:
 *   post:
 *     summary: Mark attendance (Owner Portal only — manual)
 *     tags: [Attendance]
 */
router.post('/mark', requireOwner, async (req: AuthRequest, res: Response) => {
  const result = markSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Validation failed', details: result.error.issues });

  const { staffId, checkIn, checkOut, notes } = result.data;

  // Validate staff member exists and belongs to business
  const user = await prisma.user.findFirst({
    where: { id: staffId, businessId: req.user!.businessId, role: 'STAFF' },
  });
  if (!user) return res.status(404).json({ error: 'Staff member not found or inactive.' });
  const resolvedStaffId = user.id;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const existing = await prisma.attendance.findUnique({
    where: { staffId_date: { staffId: resolvedStaffId, date: today } },
  });

  const data: any = {
    method: 'MANUAL',
    notes: notes || 'Marked manually by Business Owner',
    status: req.body.status || 'PRESENT',
    ipAddress: req.ip,
  };
  if (checkIn) data.checkIn = new Date(checkIn);
  if (checkOut) data.checkOut = new Date(checkOut);

  let record;
  if (existing) {
    record = await prisma.attendance.update({ where: { id: existing.id }, data });
  } else {
    record = await prisma.attendance.create({
      data: { ...data, staffId: resolvedStaffId, date: today, checkIn: data.checkIn || new Date() },
    });
  }

  cacheDelPattern(`attendance:*`).catch(() => {});
  return res.status(existing ? 200 : 201).json(record);
});

/**
 * @swagger
 * /attendance/{id}:
 *   patch:
 *     summary: Update attendance status (Owner only)
 *     tags: [Attendance]
 */
router.patch('/:id', requireOwner, async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { status, notes, checkIn, checkOut } = req.body;
  if (!status) return res.status(400).json({ error: 'Status is required' });

  const existing = await prisma.attendance.findFirst({
    where: { id, staff: { businessId: req.user!.businessId } },
  });
  if (!existing) return res.status(404).json({ error: 'Attendance record not found' });

  const record = await prisma.attendance.update({
    where: { id: existing.id },
    data: {
      status,
      notes: notes !== undefined ? notes : 'Updated by Business Owner',
      checkIn: checkIn ? new Date(checkIn) : undefined,
      checkOut: checkOut ? new Date(checkOut) : undefined,
    },
    include: {
      staff: { select: { id: true, firstName: true, lastName: true, avatarUrl: true, employeeCode: true } },
    },
  });

  cacheDelPattern(`attendance:*`).catch(() => {});
  return res.json({ success: true, data: record });
});

/**
 * @swagger
 * /attendance/override:
 *   post:
 *     summary: Owner override/set attendance for any staff member
 *     tags: [Attendance]
 */
router.post('/override', requireOwner, async (req: AuthRequest, res: Response) => {
  const { staffId, date, status, notes, checkIn, checkOut } = req.body;
  if (!staffId || !status) return res.status(400).json({ error: 'staffId and status required' });

  // Validate staff member exists and is not an owner
  const user = await prisma.user.findFirst({
    where: { id: staffId, businessId: req.user!.businessId },
  });
  if (!user) return res.status(404).json({ error: 'Staff member not found.' });
  if (user.role === 'OWNER') {
    return res.status(400).json({ error: 'Cannot mark attendance for a business owner. Owners do not have attendance.' });
  }
  const resolvedStaffId = user.id;

  const targetDate = date ? new Date(date) : new Date();
  targetDate.setHours(0, 0, 0, 0);

  const existing = await prisma.attendance.findUnique({
    where: { staffId_date: { staffId: resolvedStaffId, date: targetDate } },
  });

  let record;
  if (existing) {
    record = await prisma.attendance.update({
      where: { id: existing.id },
      data: {
        status,
        notes: notes || 'Updated by Business Owner',
        checkIn: checkIn ? new Date(checkIn) : (status === 'PRESENT' ? new Date() : undefined),
        checkOut: checkOut ? new Date(checkOut) : undefined,
      },
      include: {
        staff: { select: { id: true, firstName: true, lastName: true, avatarUrl: true, employeeCode: true } },
      },
    });
  } else {
    record = await prisma.attendance.create({
      data: {
        staffId: resolvedStaffId,
        date: targetDate,
        status,
        method: 'MANUAL',
        notes: notes || 'Marked by Business Owner',
        checkIn: checkIn ? new Date(checkIn) : (status === 'PRESENT' ? new Date() : undefined),
        checkOut: checkOut ? new Date(checkOut) : undefined,
      },
      include: {
        staff: { select: { id: true, firstName: true, lastName: true, avatarUrl: true, employeeCode: true } },
      },
    });
  }

  cacheDelPattern(`attendance:*`).catch(() => {});
  return res.json({ success: true, data: record });
});

/**
 * @swagger
 * /attendance/bulk-mark:
 *   post:
 *     summary: Bulk mark attendance for multiple staff members (Owner only)
 *     tags: [Attendance]
 */
router.post('/bulk-mark', requireOwner, async (req: AuthRequest, res: Response) => {
  const { date, records } = req.body;
  if (!Array.isArray(records)) return res.status(400).json({ error: 'records array required' });

  const targetDate = date ? new Date(date) : new Date();
  targetDate.setHours(0, 0, 0, 0);

  // 1. Batch validate staff members belonging to this business
  const validStaff = await prisma.user.findMany({
    where: { businessId: req.user!.businessId, role: 'STAFF' },
    select: { id: true },
  });
  const validStaffIds = new Set(validStaff.map((u) => u.id));

  const validItems = records.filter(
    (item: any) => item?.staffId && item?.status && validStaffIds.has(item.staffId)
  );

  if (validItems.length === 0) {
    return res.json({ success: true, count: 0, data: [] });
  }

  // 2. Batch fetch existing attendance for these staff on targetDate
  const existingRecords = await prisma.attendance.findMany({
    where: {
      staffId: { in: validItems.map((i: any) => i.staffId) },
      date: targetDate,
    },
  });
  const existingMap = new Map(existingRecords.map((r) => [r.staffId, r]));

  // 3. Parallel updates/creates for lightning speed
  const operations = validItems.map((item: any) => {
    const { staffId, status, notes, checkIn, checkOut } = item;
    const existing = existingMap.get(staffId);

    if (existing) {
      return prisma.attendance.update({
        where: { id: existing.id },
        data: {
          status,
          notes: notes || 'Owner Bulk Mark',
          checkIn: checkIn ? new Date(checkIn) : existing.checkIn,
          checkOut: checkOut ? new Date(checkOut) : existing.checkOut,
        },
      });
    } else {
      return prisma.attendance.create({
        data: {
          staffId,
          date: targetDate,
          status,
          method: 'MANUAL',
          notes: notes || 'Owner Bulk Mark',
          checkIn: checkIn ? new Date(checkIn) : (status === 'PRESENT' ? new Date() : undefined),
          checkOut: checkOut ? new Date(checkOut) : undefined,
        },
      });
    }
  });

  const results = await Promise.all(operations);
  cacheDelPattern(`attendance:*`).catch(() => {});
  return res.json({ success: true, count: results.length, data: results });
});

/**
 * @swagger
 * /attendance/{id}:
 *   delete:
 *     summary: Delete attendance record (Owner only)
 *     tags: [Attendance]
 */
router.delete('/:id', requireOwner, async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const existing = await prisma.attendance.findFirst({
    where: { id, staff: { businessId: req.user!.businessId } },
  });
  if (existing) {
    await prisma.attendance.delete({ where: { id: existing.id } }).catch(() => null);
  }
  cacheDelPattern(`attendance:*`).catch(() => {});
  return res.json({ success: true, message: 'Attendance record deleted' });
});

// ─── Summary stats ────────────────────────────────────────────
/**
 * @swagger
 * /attendance/summary/{staffId}:
 *   get:
 *     summary: Get monthly attendance summary for payroll calculation
 *     tags: [Attendance]
 */
router.get('/summary/:staffId', async (req: AuthRequest, res: Response) => {
  const { staffId } = req.params;
  const { month, year } = req.query as { month: string; year: string };

  if (req.user!.role === 'STAFF' && req.user!.userId !== staffId) {
    return res.status(403).json({ error: 'Access denied' });
  }

  if (!month || !year) return res.status(400).json({ error: 'month and year required' });

  const start = new Date(parseInt(year), parseInt(month) - 1, 1);
  const end = new Date(parseInt(year), parseInt(month), 0);

  const records = await prisma.attendance.findMany({
    where: { staffId, staff: { businessId: req.user!.businessId }, date: { gte: start, lte: end } },
    select: { status: true, overtimeHours: true },
  });

  const summary = {
    present: records.filter((r: any) => r.status === 'PRESENT').length,
    absent: records.filter((r: any) => r.status === 'ABSENT').length,
    late: records.filter((r: any) => r.status === 'LATE').length,
    halfDay: records.filter((r: any) => r.status === 'HALF_DAY').length,
    leave: records.filter((r: any) => r.status === 'LEAVE').length,
    totalOvertimeHours: records.reduce((sum: number, r: any) => sum + r.overtimeHours, 0),
    totalWorkingDays: end.getDate(),
  };

  return res.json(summary);
});

export default router;
