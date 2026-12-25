import { Router, Response } from 'express';
import { z } from 'zod';
import { AttendanceStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheGet, cacheSet, cacheDelPattern } from '../lib/redis';

const router = Router();
router.use(authenticate);

// ─── Helpers ─────────────────────────────────────────────────
const STATUS_ENUM = z.enum(['PRESENT', 'ABSENT', 'LATE', 'HALF_DAY', 'LEAVE']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Returns today's YYYY-MM-DD in IST/local server time. */
function todayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parses a YYYY-MM-DD (or ISO string) deterministically into UTC midnight
 * so PostgreSQL `@db.Date` columns never shift by timezone offset.
 */
function parseDateOnly(input?: string): Date {
  if (input && DATE_RE.test(input.trim())) {
    return new Date(`${input.trim()}T00:00:00.000Z`);
  }
  if (input) {
    const parsed = new Date(input);
    if (!isNaN(parsed.getTime())) {
      return new Date(`${parsed.toISOString().slice(0, 10)}T00:00:00.000Z`);
    }
  }
  return new Date(`${todayDateStr()}T00:00:00.000Z`);
}

function isToday(dateStr: string): boolean {
  return dateStr === todayDateStr();
}

const staffSelect = {
  id: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
  employeeCode: true,
  designation: true,
};

// ─── Validation Schemas ──────────────────────────────────────
const markSchema = z.object({
  staffId: z.string().min(1),
  date: z.string().optional(),
  status: STATUS_ENUM.default('PRESENT'),
  method: z.literal('MANUAL').default('MANUAL'),
  checkIn: z.string().datetime().optional(),
  checkOut: z.string().datetime().optional(),
  notes: z.string().optional(),
});

const patchSchema = z.object({
  status: STATUS_ENUM,
  notes: z.string().optional(),
  checkIn: z.string().datetime().optional(),
  checkOut: z.string().datetime().optional(),
});

const overrideSchema = z.object({
  staffId: z.string().min(1),
  date: z.string().optional(),
  status: STATUS_ENUM,
  notes: z.string().optional(),
  checkIn: z.string().datetime().optional(),
  checkOut: z.string().datetime().optional(),
});

const bulkMarkSchema = z.object({
  date: z.string().optional(),
  records: z.array(
    z.object({
      staffId: z.string().min(1),
      status: STATUS_ENUM,
      notes: z.string().optional(),
      checkIn: z.string().datetime().optional(),
      checkOut: z.string().datetime().optional(),
    })
  ),
});

// ─── GET /attendance ─────────────────────────────────────────
router.get('/', async (req: AuthRequest, res: Response) => {
  const {
    staffId, month, year, from, to, status,
    page = '1', limit = '100',
  } = req.query as Record<string, string>;

  const take = Math.max(1, Math.min(parseInt(limit, 10) || 100, 1000));
  const parsedPage = Math.max(1, parseInt(page, 10) || 1);
  const skip = (parsedPage - 1) * take;
  const bizId = req.user!.businessId;

  const targetStaffId = req.user!.role === 'OWNER' ? (staffId || undefined) : req.user!.userId;
  const statusFilter = status && STATUS_ENUM.safeParse(status).success ? (status as AttendanceStatus) : undefined;

  const cacheKey = `attendance:list:${bizId}:${targetStaffId || ''}:${from || ''}:${to || ''}:${month || ''}:${year || ''}:${statusFilter || ''}:${parsedPage}:${take}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json(cached);

  const where: any = {
    staff: { businessId: bizId, role: { not: 'OWNER' } },
  };
  if (targetStaffId) where.staffId = targetStaffId;
  if (statusFilter) where.status = statusFilter;

  if (from || to) {
    const dateRange: any = {};
    if (from) dateRange.gte = parseDateOnly(from);
    if (to) dateRange.lte = parseDateOnly(to);
    where.date = dateRange;
  } else if (month && year) {
    const y = parseInt(year, 10);
    const m = parseInt(month, 10);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const mm = String(m).padStart(2, '0');
    where.date = {
      gte: new Date(`${y}-${mm}-01T00:00:00.000Z`),
      lte: new Date(`${y}-${mm}-${String(lastDay).padStart(2, '0')}T00:00:00.000Z`),
    };
  }

  const [records, total] = await Promise.all([
    prisma.attendance.findMany({
      where,
      include: { staff: { select: staffSelect } },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take,
      skip,
    }),
    prisma.attendance.count({ where }),
  ]);

  const result = {
    data: records,
    meta: { total, page: parsedPage, limit: take, totalPages: Math.ceil(total / take) },
  };
  cacheSet(cacheKey, result, 30).catch(() => {});
  return res.json(result);
});

// ─── GET /attendance/heatmap/:staffId ────────────────────────
router.get('/heatmap/:staffId', async (req: AuthRequest, res: Response) => {
  const { staffId } = req.params;
  if (req.user!.role !== 'OWNER' && req.user!.userId !== staffId) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const cacheKey = `attendance:heatmap:${staffId}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json(cached);

  const from = new Date();
  from.setUTCFullYear(from.getUTCFullYear() - 1);
  from.setUTCHours(0, 0, 0, 0);

  const records = await prisma.attendance.findMany({
    where: { staffId, staff: { businessId: req.user!.businessId }, date: { gte: from } },
    select: { date: true, status: true, method: true },
    orderBy: { date: 'asc' },
  });

  const heatmap = records.map((r) => ({
    date: r.date.toISOString().slice(0, 10),
    status: r.status,
    method: r.method,
    value: r.status === 'PRESENT' ? 4 : r.status === 'HALF_DAY' ? 2 : r.status === 'LATE' ? 1 : 0,
  }));

  await cacheSet(cacheKey, heatmap, 300).catch(() => {});
  return res.json(heatmap);
});

// ─── POST /attendance/mark (Owner manual mark) ───────────────
router.post('/mark', requireOwner, async (req: AuthRequest, res: Response) => {
  const result = markSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Validation failed', details: result.error.issues });

  const { staffId, date, status, checkIn, checkOut, notes } = result.data;
  const user = await prisma.user.findFirst({
    where: { id: staffId, businessId: req.user!.businessId, role: 'STAFF' },
  });
  if (!user) return res.status(404).json({ error: 'Staff member not found or inactive.' });

  const targetDate = parseDateOnly(date);
  const dateKey = targetDate.toISOString().slice(0, 10);
  const defaultCheckIn = (status === 'PRESENT' || status === 'LATE') && isToday(dateKey) ? new Date() : undefined;

  const existing = await prisma.attendance.findUnique({
    where: { staffId_date: { staffId: user.id, date: targetDate } },
  });

  const record = await prisma.attendance.upsert({
    where: { staffId_date: { staffId: user.id, date: targetDate } },
    update: {
      status,
      method: 'MANUAL',
      notes: notes ?? 'Marked manually by Business Owner',
      checkIn: checkIn ? new Date(checkIn) : existing?.checkIn ?? defaultCheckIn,
      checkOut: checkOut ? new Date(checkOut) : existing?.checkOut,
      ipAddress: req.ip,
    },
    create: {
      staffId: user.id,
      date: targetDate,
      status,
      method: 'MANUAL',
      notes: notes ?? 'Marked manually by Business Owner',
      checkIn: checkIn ? new Date(checkIn) : defaultCheckIn,
      checkOut: checkOut ? new Date(checkOut) : undefined,
      ipAddress: req.ip,
    },
    include: { staff: { select: staffSelect } },
  });

  cacheDelPattern('attendance:*').catch(() => {});
  return res.status(existing ? 200 : 201).json(record);
});

// ─── PATCH /attendance/:id (Owner update) ────────────────────
router.patch('/:id', requireOwner, async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid attendance payload', details: parsed.error.issues });

  const existing = await prisma.attendance.findFirst({
    where: { id, staff: { businessId: req.user!.businessId } },
  });
  if (!existing) return res.status(404).json({ error: 'Attendance record not found' });

  const { status, notes, checkIn, checkOut } = parsed.data;
  const record = await prisma.attendance.update({
    where: { id: existing.id },
    data: {
      status,
      notes: notes !== undefined ? notes : 'Updated by Business Owner',
      ...(checkIn !== undefined ? { checkIn: new Date(checkIn) } : {}),
      ...(checkOut !== undefined ? { checkOut: new Date(checkOut) } : {}),
    },
    include: { staff: { select: staffSelect } },
  });

  cacheDelPattern('attendance:*').catch(() => {});
  return res.json({ success: true, data: record });
});

// ─── POST /attendance/override (Owner upsert for any date) ──
router.post('/override', requireOwner, async (req: AuthRequest, res: Response) => {
  const parsed = overrideSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'staffId and valid status required', details: parsed.error.issues });

  const { staffId, date, status, notes, checkIn, checkOut } = parsed.data;
  const user = await prisma.user.findFirst({
    where: { id: staffId, businessId: req.user!.businessId },
  });
  if (!user) return res.status(404).json({ error: 'Staff member not found.' });
  if (user.role === 'OWNER') {
    return res.status(400).json({ error: 'Cannot mark attendance for a business owner.' });
  }

  const targetDate = parseDateOnly(date);
  const dateKey = targetDate.toISOString().slice(0, 10);
  const shouldSetCheckIn = (status === 'PRESENT' || status === 'LATE') && isToday(dateKey);

  const existing = await prisma.attendance.findUnique({
    where: { staffId_date: { staffId: user.id, date: targetDate } },
  });

  const record = await prisma.attendance.upsert({
    where: { staffId_date: { staffId: user.id, date: targetDate } },
    update: {
      status,
      method: 'MANUAL',
      notes: notes ?? 'Updated by Business Owner',
      checkIn: checkIn ? new Date(checkIn) : (shouldSetCheckIn ? (existing?.checkIn ?? new Date()) : existing?.checkIn),
      checkOut: checkOut ? new Date(checkOut) : existing?.checkOut,
    },
    create: {
      staffId: user.id,
      date: targetDate,
      status,
      method: 'MANUAL',
      notes: notes ?? 'Marked by Business Owner',
      checkIn: checkIn ? new Date(checkIn) : (shouldSetCheckIn ? new Date() : undefined),
      checkOut: checkOut ? new Date(checkOut) : undefined,
    },
    include: { staff: { select: staffSelect } },
  });

  cacheDelPattern('attendance:*').catch(() => {});
  return res.json({ success: true, data: record });
});

// ─── POST /attendance/bulk-mark (Owner bulk upsert) ──────────
router.post('/bulk-mark', requireOwner, async (req: AuthRequest, res: Response) => {
  const parsed = bulkMarkSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'records array with valid statuses required', details: parsed.error.issues });

  const targetDate = parseDateOnly(parsed.data.date);
  const dateKey = targetDate.toISOString().slice(0, 10);
  const markNow = isToday(dateKey);

  const validStaff = await prisma.user.findMany({
    where: { businessId: req.user!.businessId, role: 'STAFF' },
    select: { id: true },
  });
  const validStaffIds = new Set(validStaff.map((u) => u.id));
  const validItems = parsed.data.records.filter((item) => validStaffIds.has(item.staffId));

  if (validItems.length === 0) {
    return res.json({ success: true, count: 0, data: [] });
  }

  const existingRecords = await prisma.attendance.findMany({
    where: { staffId: { in: validItems.map((i) => i.staffId) }, date: targetDate },
  });
  const existingMap = new Map(existingRecords.map((r) => [r.staffId, r]));

  const results = await Promise.all(
    validItems.map(({ staffId, status, notes, checkIn, checkOut }) => {
      const existing = existingMap.get(staffId);
      const defaultIn = (status === 'PRESENT' || status === 'LATE') && markNow ? new Date() : undefined;
      return prisma.attendance.upsert({
        where: { staffId_date: { staffId, date: targetDate } },
        update: {
          status,
          method: 'MANUAL',
          notes: notes ?? 'Owner Bulk Mark',
          checkIn: checkIn ? new Date(checkIn) : existing?.checkIn ?? defaultIn,
          checkOut: checkOut ? new Date(checkOut) : existing?.checkOut,
        },
        create: {
          staffId,
          date: targetDate,
          status,
          method: 'MANUAL',
          notes: notes ?? 'Owner Bulk Mark',
          checkIn: checkIn ? new Date(checkIn) : defaultIn,
          checkOut: checkOut ? new Date(checkOut) : undefined,
        },
      });
    })
  );

  cacheDelPattern('attendance:*').catch(() => {});
  return res.json({ success: true, count: results.length, data: results });
});

// ─── DELETE /attendance/:id (Owner delete) ───────────────────
router.delete('/:id', requireOwner, async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const existing = await prisma.attendance.findFirst({
    where: { id, staff: { businessId: req.user!.businessId } },
  });
  if (existing) {
    await prisma.attendance.delete({ where: { id: existing.id } }).catch(() => null);
  }
  cacheDelPattern('attendance:*').catch(() => {});
  return res.json({ success: true, message: 'Attendance record deleted' });
});

// ─── GET /attendance/summary/:staffId ────────────────────────
router.get('/summary/:staffId', async (req: AuthRequest, res: Response) => {
  const { staffId } = req.params;
  const { month, year } = req.query as { month: string; year: string };

  if (req.user!.role === 'STAFF' && req.user!.userId !== staffId) {
    return res.status(403).json({ error: 'Access denied' });
  }
  if (!month || !year) return res.status(400).json({ error: 'month and year required' });

  const y = parseInt(year, 10);
  const m = parseInt(month, 10);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, '0');
  const start = new Date(`${y}-${mm}-01T00:00:00.000Z`);
  const end = new Date(`${y}-${mm}-${String(lastDay).padStart(2, '0')}T00:00:00.000Z`);

  const records = await prisma.attendance.findMany({
    where: { staffId, staff: { businessId: req.user!.businessId }, date: { gte: start, lte: end } },
    select: { status: true, overtimeHours: true },
  });

  return res.json({
    present: records.filter((r) => r.status === 'PRESENT').length,
    absent: records.filter((r) => r.status === 'ABSENT').length,
    late: records.filter((r) => r.status === 'LATE').length,
    halfDay: records.filter((r) => r.status === 'HALF_DAY').length,
    leave: records.filter((r) => r.status === 'LEAVE').length,
    totalOvertimeHours: records.reduce((sum, r) => sum + r.overtimeHours, 0),
    totalWorkingDays: lastDay,
  });
});

export default router;
