import { Router, Response } from 'express';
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

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayIstStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const todayStartUtc = new Date(`${todayIstStr}T00:00:00.000Z`);
  const todayEndUtc = new Date(todayStartUtc.getTime() + 86_400_000);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);

  const [
    totalStaff,
    presentToday,
    monthRevenue,
    monthExpenses,
    lowStockItems,
    entriesToday,
    todayCreditAgg,
    todayDebitAgg,
  ] = await Promise.all([
    prisma.user.count({ where: { businessId: bizId, isActive: true, role: 'STAFF' } }),
    prisma.attendance.count({ where: { date: today, status: 'PRESENT', staff: { businessId: bizId } } }),
    prisma.ledgerEntry.aggregate({
      where: {
        OR: [{ businessId: bizId }, { customer: { businessId: bizId } }],
        type: 'CREDIT',
        date: { gte: monthStart, lte: monthEnd },
      },
      _sum: { amount: true },
    }),
    prisma.expense.aggregate({
      where: { businessId: bizId, date: { gte: monthStart, lte: monthEnd } },
      _sum: { amount: true },
    }),
    prisma.inventoryItem.count({
      where: { businessId: bizId, isActive: true, quantity: { lte: 10 } },
    }),
    prisma.ledgerEntry.count({
      where: {
        OR: [{ businessId: bizId }, { customer: { businessId: bizId } }],
        date: { gte: todayStartUtc, lt: todayEndUtc },
      },
    }),
    prisma.ledgerEntry.aggregate({
      where: {
        OR: [{ businessId: bizId }, { customer: { businessId: bizId } }],
        type: 'CREDIT',
        date: { gte: todayStartUtc, lt: todayEndUtc },
      },
      _sum: { amount: true },
    }),
    prisma.ledgerEntry.aggregate({
      where: {
        OR: [{ businessId: bizId }, { customer: { businessId: bizId } }],
        type: 'DEBIT',
        date: { gte: todayStartUtc, lt: todayEndUtc },
      },
      _sum: { amount: true },
    }),
  ]);

  const todayCredit = todayCreditAgg._sum.amount ?? 0;
  const todayDebit = todayDebitAgg._sum.amount ?? 0;
  const todayDueAdded = Math.max(0, todayDebit - todayCredit);

  const result = {
    staff: { total: totalStaff, presentToday },
    entries: {
      today: entriesToday,
      todayCredit,
      todayDebit,
      todayDueAdded,
    },
    finance: {
      monthRevenue: monthRevenue._sum.amount ?? 0,
      monthExpenses: monthExpenses._sum.amount ?? 0,
      netProfit: (monthRevenue._sum.amount ?? 0) - (monthExpenses._sum.amount ?? 0),
    },
    inventory: { lowStockItems },
    alerts: [],
    generatedAt: new Date().toISOString(),
  };

  cacheSet(cacheKey, result, 120).catch(() => {}); // non-blocking cache write
  return res.json(result);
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
      by: ['date'],
      where: { OR: [{ businessId: bizId }, { customer: { businessId: bizId } }], type: 'CREDIT', date: { gte: from } },
      _sum: { amount: true },
    }),
    prisma.ledgerEntry.groupBy({
      by: ['date'],
      where: { OR: [{ businessId: bizId }, { customer: { businessId: bizId } }], type: 'DEBIT', date: { gte: from } },
      _sum: { amount: true },
    }),
    prisma.expense.groupBy({
      by: ['date'],
      where: { businessId: bizId, date: { gte: from } },
      _sum: { amount: true },
    }),
  ]);

  return res.json({ credits, debits, expenses });
});

export default router;
