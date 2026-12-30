import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheGet, cacheSet } from '../lib/redis';
import { getIstDayBoundsUtc, getIstMonthBoundsUtc } from '../lib/date';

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
  const { dateStr, start: todayStartUtc, end: todayEndUtc } = getIstDayBoundsUtc();
  const cacheKey = `dashboard:overview:${bizId}:${dateStr}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json(cached);

  const { start: monthStart, end: monthEnd } = getIstMonthBoundsUtc(dateStr);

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
    prisma.attendance.count({
      where: {
        date: todayStartUtc,
        status: { in: ['PRESENT', 'LATE'] },
        staff: { businessId: bizId, role: 'STAFF' },
      },
    }),
    prisma.ledgerEntry.aggregate({
      where: {
        OR: [{ businessId: bizId }, { customer: { businessId: bizId } }],
        type: 'CREDIT',
        date: { gte: monthStart, lt: monthEnd },
      },
      _sum: { amount: true },
    }),
    prisma.expense.aggregate({
      where: { businessId: bizId, date: { gte: monthStart, lt: monthEnd } },
      _sum: { amount: true },
    }),
    prisma.inventoryItem.count({
      where: {
        businessId: bizId,
        isActive: true,
        quantity: { lte: prisma.inventoryItem.fields.lowStockThreshold },
      },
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

  const [creditRows, debitRows, expenseRows] = await Promise.all([
    prisma.ledgerEntry.findMany({
      where: { OR: [{ businessId: bizId }, { customer: { businessId: bizId } }], type: 'CREDIT', date: { gte: from } },
      select: { date: true, amount: true },
    }),
    prisma.ledgerEntry.findMany({
      where: { OR: [{ businessId: bizId }, { customer: { businessId: bizId } }], type: 'DEBIT', date: { gte: from } },
      select: { date: true, amount: true },
    }),
    prisma.expense.findMany({
      where: { businessId: bizId, date: { gte: from } },
      select: { date: true, amount: true },
    }),
  ]);

  const byMonth = (rows: Array<{ date: Date; amount: number }>) => {
    const totals = new Map<string, number>();
    for (const r of rows) {
      const ym = r.date.toISOString().slice(0, 7);
      totals.set(ym, Math.round(((totals.get(ym) || 0) + r.amount) * 100) / 100);
    }
    return Array.from(totals.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, amount]) => ({ month, _sum: { amount } }));
  };

  return res.json({
    credits: byMonth(creditRows),
    debits: byMonth(debitRows),
    expenses: byMonth(expenseRows),
  });
});

export default router;
