import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheGet, cacheSet, cacheDelPattern } from '../lib/redis';
import { fcmQueue } from '../queues';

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

  const where: any = {};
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

  const heatmap = records.map((r) => ({
    date: r.date.toISOString().split('T')[0],
    status: r.status,
    method: r.method,
    value: r.status === 'PRESENT' ? 4 : r.status === 'HALF_DAY' ? 2 : r.status === 'LATE' ? 1 : 0,
  }));

  await cacheSet(cacheKey, heatmap, 300);
  return res.json(heatmap);
});

// ─── Mark Attendance (Owner Portal — Biometric/Face) ─────────
const markSchema = z.object({
  staffId: z.string(),
  method: z.enum(['FACE', 'BIOMETRIC', 'WEBAUTHN', 'MANUAL']),
  confidence: z.number().min(0).max(1).optional(),
  deviceId: z.string().optional(),
  livenessPassed: z.boolean().optional(),
  checkIn: z.string().datetime().optional(),
  checkOut: z.string().datetime().optional(),
  notes: z.string().optional(),
});

/**
 * @swagger
 * /attendance/mark:
 *   post:
 *     summary: Mark attendance (Owner Portal only — biometric/face/manual)
 *     tags: [Attendance]
 */
router.post('/mark', requireOwner, async (req: AuthRequest, res: Response) => {
  const result = markSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Validation failed', details: result.error.issues });

  const { staffId, method, confidence, deviceId, livenessPassed, checkIn, checkOut, notes } = result.data;

  // Liveness check required for FACE method
  if (method === 'FACE' && livenessPassed === false) {
    return res.status(400).json({ error: 'Liveness check failed — spoof detected' });
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const existing = await prisma.attendance.findUnique({
    where: { staffId_date: { staffId, date: today } },
  });

  const data: any = {
    method, confidence, deviceId, livenessPassed, notes,
    status: 'PRESENT',
    ipAddress: req.ip,
  };
  if (checkIn) data.checkIn = new Date(checkIn);
  if (checkOut) data.checkOut = new Date(checkOut);

  let record;
  if (existing) {
    record = await prisma.attendance.update({ where: { id: existing.id }, data });
  } else {
    record = await prisma.attendance.create({
      data: { ...data, staffId, date: today, checkIn: data.checkIn || new Date() },
    });
  }

  // Invalidate heatmap cache
  await cacheDelPattern(`attendance:heatmap:${staffId}`);

  // Push notification to staff
  await fcmQueue.add({ userId: staffId, title: 'Attendance Marked', body: `Your attendance has been marked via ${method}`, data: { type: 'ATTENDANCE' } });

  return res.status(existing ? 200 : 201).json(record);
});

// ─── Biometric Sync (ZKTeco webhook) ─────────────────────────
/**
 * @swagger
 * /attendance/biometric-sync:
 *   post:
 *     summary: Receive attendance events from ZKTeco/Suprema device
 *     tags: [Attendance]
 */
router.post('/biometric-sync', async (req: Request, res: Response) => {
  // ZKTeco sends: { empCode, attTime, verifyType, deviceSN }
  const { empCode, attTime, verifyType, deviceSN } = req.body;
  if (!empCode || !attTime) return res.status(400).json({ error: 'Invalid payload' });

  const user = await prisma.user.findFirst({ where: { biometricId: empCode } });
  if (!user) return res.status(404).json({ error: `No user linked to biometric ID: ${empCode}` });

  const timestamp = new Date(attTime);
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);

  const existing = await prisma.attendance.findUnique({
    where: { staffId_date: { staffId: user.id, date } },
  });

  if (existing) {
    await prisma.attendance.update({
      where: { id: existing.id },
      data: { checkOut: timestamp, deviceId: deviceSN },
    });
  } else {
    await prisma.attendance.create({
      data: {
        staffId: user.id, date, checkIn: timestamp,
        method: 'BIOMETRIC', deviceId: deviceSN, status: 'PRESENT',
      },
    });
  }

  await cacheDelPattern(`attendance:heatmap:${user.id}`);
  return res.json({ success: true });
});

// ─── Facial Verification (DeepFace) ──────────────────────────
/**
 * @swagger
 * /attendance/face-verify:
 *   post:
 *     summary: Verify face and mark attendance (sends image to DeepFace server)
 *     tags: [Attendance]
 */
router.post('/face-verify', requireOwner, async (req: AuthRequest, res: Response) => {
  const { staffId, imageBase64 } = req.body;
  if (!staffId || !imageBase64) return res.status(400).json({ error: 'staffId and imageBase64 required' });

  try {
    const deepfaceRes = await fetch(`${process.env.DEEPFACE_API_URL}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.DEEPFACE_API_KEY || '' },
      body: JSON.stringify({ staffId, image: imageBase64, livenessCheck: true }),
    });

    const deepfaceData = await deepfaceRes.json() as any;

    if (!deepfaceData.verified || !deepfaceData.liveness_passed) {
      return res.status(400).json({
        error: 'Face verification failed',
        verified: deepfaceData.verified,
        livenessPassed: deepfaceData.liveness_passed,
      });
    }

    // Mark attendance
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const existing = await prisma.attendance.findUnique({ where: { staffId_date: { staffId, date: today } } });

    if (!existing) {
      await prisma.attendance.create({
        data: {
          staffId, date: today, checkIn: new Date(),
          method: 'FACE', confidence: deepfaceData.distance,
          livenessPassed: true, status: 'PRESENT', ipAddress: req.ip,
        },
      });
    }

    await cacheDelPattern(`attendance:heatmap:${staffId}`);
    return res.json({ success: true, confidence: deepfaceData.distance });
  } catch (err) {
    return res.status(503).json({ error: 'DeepFace service unavailable' });
  }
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
    present: records.filter((r) => r.status === 'PRESENT').length,
    absent: records.filter((r) => r.status === 'ABSENT').length,
    late: records.filter((r) => r.status === 'LATE').length,
    halfDay: records.filter((r) => r.status === 'HALF_DAY').length,
    leave: records.filter((r) => r.status === 'LEAVE').length,
    totalOvertimeHours: records.reduce((sum, r) => sum + r.overtimeHours, 0),
    totalWorkingDays: end.getDate(),
  };

  return res.json(summary);
});

export default router;
