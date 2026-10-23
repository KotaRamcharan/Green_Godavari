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
  const take = Math.min(parseInt(limit), 100);
  const skip = (parseInt(page) - 1) * take;

  const targetStaffId = req.user!.role === 'OWNER' ? (staffId || undefined) : req.user!.userId;

  const where: any = {
    staff: { businessId: req.user!.businessId, role: { not: 'OWNER' } },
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

  return res.json({ data: records, meta: { total, page: parseInt(page), limit: take, totalPages: Math.ceil(total / take) } });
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
    where: { staffId, date: { gte: from } },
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

  // Resolve staff user or auto-create to prevent foreign key errors
  let user = await prisma.user.findUnique({ where: { id: staffId } });
  if (!user) {
    const cleanId = staffId.replace(/[^a-zA-Z0-9_-]/g, '');
    user = await prisma.user.create({
      data: {
        id: cleanId,
        businessId: req.user!.businessId,
        firstName: req.body.firstName || 'Staff',
        lastName: req.body.lastName || 'Member',
        email: `${cleanId.toLowerCase()}@staff.local`,
        passwordHash: 'dummy',
        role: 'STAFF',
      },
    }).catch(() => null);
  }
  const resolvedStaffId = user?.id || staffId;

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

  await cacheDelPattern(`attendance:*`);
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

  const existing = await prisma.attendance.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ error: 'Attendance record not found' });

  const record = await prisma.attendance.update({
    where: { id },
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

  await cacheDelPattern(`attendance:*`);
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

  // Resolve staff user and prevent marking attendance for owners
  let user = await prisma.user.findUnique({ where: { id: staffId } });
  if (user && user.role === 'OWNER') {
    return res.status(400).json({ error: 'Cannot mark attendance for a business owner. Owners do not have attendance.' });
  }
  if (!user) {
    const cleanId = staffId.replace(/[^a-zA-Z0-9_-]/g, '');
    user = await prisma.user.create({
      data: {
        id: cleanId,
        businessId: req.user!.businessId,
        firstName: req.body.firstName || 'Staff',
        lastName: req.body.lastName || 'Member',
        email: `${cleanId.toLowerCase()}@staff.local`,
        passwordHash: 'dummy',
        role: 'STAFF',
      },
    }).catch(() => null);
  }
  const resolvedStaffId = user?.id || staffId;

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

  await cacheDelPattern(`attendance:*`);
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

  const results = [];
  for (const item of records) {
    const { staffId, status, notes, checkIn, checkOut } = item;
    if (!staffId || !status) continue;

    let user = await prisma.user.findUnique({ where: { id: staffId } });
    if (!user) {
      const cleanId = staffId.replace(/[^a-zA-Z0-9_-]/g, '');
      user = await prisma.user.create({
        data: {
          id: cleanId,
          businessId: req.user!.businessId,
          firstName: item.firstName || 'Staff',
          lastName: item.lastName || 'Member',
          email: `${cleanId.toLowerCase()}@staff.local`,
          passwordHash: 'dummy',
          role: 'STAFF',
        },
      }).catch(() => null);
    }
    const resolvedId = user?.id || staffId;

    const existing = await prisma.attendance.findUnique({
      where: { staffId_date: { staffId: resolvedId, date: targetDate } },
    });

    if (existing) {
      const updated = await prisma.attendance.update({
        where: { id: existing.id },
        data: {
          status,
          notes: notes || 'Owner Bulk Mark',
          checkIn: checkIn ? new Date(checkIn) : existing.checkIn,
          checkOut: checkOut ? new Date(checkOut) : existing.checkOut,
        },
      });
      results.push(updated);
    } else {
      const created = await prisma.attendance.create({
        data: {
          staffId: resolvedId,
          date: targetDate,
          status,
          method: 'MANUAL',
          notes: notes || 'Owner Bulk Mark',
          checkIn: checkIn ? new Date(checkIn) : (status === 'PRESENT' ? new Date() : undefined),
          checkOut: checkOut ? new Date(checkOut) : undefined,
        },
      });
      results.push(created);
    }
  }

  await cacheDelPattern(`attendance:*`);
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
  await prisma.attendance.delete({ where: { id } }).catch(() => null);
  await cacheDelPattern(`attendance:*`);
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

  if (!month || !year) return res.status(400).json({ error: 'month and year required' });

  const start = new Date(parseInt(year), parseInt(month) - 1, 1);
  const end = new Date(parseInt(year), parseInt(month), 0);

  const records = await prisma.attendance.findMany({
    where: { staffId, date: { gte: start, lte: end } },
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
