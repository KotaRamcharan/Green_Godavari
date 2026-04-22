import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheGet, cacheSet } from '../lib/redis';

const router = Router();
router.use(authenticate, requireOwner);

/**
 * @swagger
 * /dashboard/overview:
 *   get:
 *     summary: Owner dashboard — business overview stats
 *     tags: [Dashboard]
 */
router.get('/overview', async (req: AuthRequest, res: Response) => {
  const bizId = req.user!.businessId;
  const cacheKey = `dashboard:overview:${bizId}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json(cached);

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);

  const [
    totalStaff, activeVehicles, presentToday,
    monthRevenue, monthExpenses, lowStockItems,
    openInvoices, unreadMessages, pendingLeaves,
    recentAlerts,
  ] = await Promise.all([
    prisma.user.count({ where: { businessId: bizId, isActive: true, role: 'STAFF' } }),
    prisma.vehicle.count({ where: { businessId: bizId, status: { in: ['ACTIVE', 'IDLE'] } } }),
    prisma.attendance.count({ where: { date: today, status: 'PRESENT', staff: { businessId: bizId } } }),
    prisma.ledgerEntry.aggregate({
      where: { type: 'CREDIT', date: { gte: monthStart, lte: monthEnd } },
      _sum: { amount: true },
    }),
    prisma.expense.aggregate({
      where: { businessId: bizId, date: { gte: monthStart, lte: monthEnd } },
      _sum: { amount: true },
    }),
    prisma.inventoryItem.count({
      where: { businessId: bizId, isActive: true, quantity: { lte: prisma.inventoryItem.fields.lowStockThreshold } },
    }),
    prisma.invoice.count({ where: { businessId: bizId, status: { in: ['SENT', 'OVERDUE'] } } }),
    prisma.message.count({ where: { isRead: false, receiver: { businessId: bizId } } }),
    prisma.leaveRequest.count({ where: { status: 'PENDING', staff: { businessId: bizId } } }),
    prisma.dashcamAlert.findMany({
      where: { vehicle: { businessId: bizId }, isReviewed: false },
      orderBy: { timestamp: 'desc' },
      take: 5,
      include: { vehicle: { select: { plateNumber: true } } },
    }),
  ]);

  const result = {
    staff: { total: totalStaff, presentToday },
    fleet: { activeVehicles },
    finance: {
      monthRevenue: monthRevenue._sum.amount || 0,
      monthExpenses: monthExpenses._sum.amount || 0,
      netProfit: (monthRevenue._sum.amount || 0) - (monthExpenses._sum.amount || 0),
      openInvoices,
    },
    inventory: { lowStockItems },
    messages: { unread: unreadMessages },
    leaves: { pending: pendingLeaves },
    alerts: recentAlerts,
    generatedAt: new Date().toISOString(),
  };

  await cacheSet(cacheKey, result, 120); // cache 2 mins
  return res.json(result);
});

/**
 * @swagger
 * /dashboard/attendance-trend:
 *   get:
 *     summary: Attendance trend for past 30 days (chart data)
 *     tags: [Dashboard]
 */
router.get('/attendance-trend', async (req: AuthRequest, res: Response) => {
  const bizId = req.user!.businessId;
  const days = 30;
  const from = new Date();
  from.setDate(from.getDate() - days);

  const records = await prisma.attendance.groupBy({
    by: ['date', 'status'],
    where: { date: { gte: from }, staff: { businessId: bizId } },
    _count: true,
    orderBy: { date: 'asc' },
  });

  // Format: [{date, present, absent, late}]
  const map = new Map<string, { present: number; absent: number; late: number; halfDay: number }>();
  for (const r of records) {
    const key = r.date.toISOString().split('T')[0];
    if (!map.has(key)) map.set(key, { present: 0, absent: 0, late: 0, halfDay: 0 });
    const entry = map.get(key)!;
    if (r.status === 'PRESENT') entry.present = r._count;
    if (r.status === 'ABSENT') entry.absent = r._count;
    if (r.status === 'LATE') entry.late = r._count;
    if (r.status === 'HALF_DAY') entry.halfDay = r._count;
  }

  const trend = Array.from(map.entries()).map(([date, counts]) => ({ date, ...counts }));
  return res.json(trend);
});

/**
 * @swagger
 * /dashboard/revenue-trend:
 *   get:
 *     summary: Monthly revenue vs expenses (last 6 months)
 *     tags: [Dashboard]
 */
router.get('/revenue-trend', async (req: AuthRequest, res: Response) => {
  const bizId = req.user!.businessId;
  const months = 6;
  const from = new Date();
  from.setMonth(from.getMonth() - months);

  const [credits, debits, expenses] = await Promise.all([
    prisma.ledgerEntry.groupBy({
      by: ['date'], where: { type: 'CREDIT', date: { gte: from } },
      _sum: { amount: true },
    }),
    prisma.ledgerEntry.groupBy({
      by: ['date'], where: { type: 'DEBIT', date: { gte: from } },
      _sum: { amount: true },
    }),
    prisma.expense.groupBy({
      by: ['date'], where: { businessId: bizId, date: { gte: from } },
      _sum: { amount: true },
    }),
  ]);

  return res.json({ credits, debits, expenses });
});

/**
 * @swagger
 * /dashboard/fleet-summary:
 *   get:
 *     summary: Fleet utilization summary
 *     tags: [Dashboard]
 */
router.get('/fleet-summary', async (req: AuthRequest, res: Response) => {
  const bizId = req.user!.businessId;
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  const [statusCounts, tripStats, fuelStats] = await Promise.all([
    prisma.vehicle.groupBy({
      by: ['status'],
      where: { businessId: bizId },
      _count: true,
    }),
    prisma.trip.aggregate({
      where: { vehicle: { businessId: bizId }, startedAt: { gte: monthStart } },
      _sum: { distanceKm: true, fuelUsed: true, durationMin: true },
      _count: true,
    }),
    prisma.fuelLog.aggregate({
      where: { vehicle: { businessId: bizId }, filledAt: { gte: monthStart } },
      _sum: { totalCost: true, liters: true },
    }),
  ]);

  return res.json({ statusCounts, tripStats, fuelStats });
});

export default router;
