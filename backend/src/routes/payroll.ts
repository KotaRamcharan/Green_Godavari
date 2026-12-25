import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { payslipQueue } from '../queues';

const router = Router();
router.use(authenticate);

// ─── Date & Validation Helpers ───────────────────────────────
const recordPaymentSchema = z.object({
  staffId: z.string().min(1, 'Staff member is required'),
  amount: z.coerce.number().positive('Amount must be greater than 0').max(10_000_000),
  paidAt: z.string().optional(),
  method: z.enum(['CASH', 'UPI', 'BANK']).default('CASH'),
  note: z.string().max(240).optional(),
});

function monthBoundsUtc(year: number, month: number) {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    daysInMonth,
    // Exclusive range for DateTime timestamps (SalaryPayment.paidAt)
    start: new Date(Date.UTC(year, month - 1, 1, 0, 0, 0)),
    end: new Date(Date.UTC(year, month, 1, 0, 0, 0)),
    // Inclusive range for PostgreSQL @db.Date (Attendance.date)
    dateStart: new Date(Date.UTC(year, month - 1, 1)),
    dateEnd: new Date(Date.UTC(year, month, 0)),
  };
}

function parsePaymentDate(raw?: string): Date {
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    // Store at UTC noon so date never drifts across IST/UTC/local timezones
    return new Date(`${raw.trim()}T12:00:00.000Z`);
  }
  if (raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0));
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

// ─── Helper: compute monthly payroll summary for a business ──
async function buildSalarySummary(businessId: string, month: number, year: number, singleStaffId?: string) {
  const { daysInMonth, start, end, dateStart, dateEnd } = monthBoundsUtc(year, month);

  const [staffList, workingCfg] = await Promise.all([
    prisma.user.findMany({
      where: {
        businessId,
        role: 'STAFF',
        isActive: true,
        ...(singleStaffId ? { id: singleStaffId } : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        designation: true,
        phone: true,
        baseSalary: true,
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    }),
    prisma.workingDaysConfig.findUnique({
      where: { businessId_year_month: { businessId, year, month } },
      select: { targetWorkingDays: true },
    }),
  ]);

  const workingDays = workingCfg?.targetWorkingDays || daysInMonth;
  const staffIds = staffList.map((s) => s.id);

  if (staffIds.length === 0) {
    return {
      month,
      year,
      workingDays,
      totals: {
        staffCount: 0,
        totalMonthlySalary: 0,
        totalEarned: 0,
        totalPaid: 0,
        totalRemaining: 0,
        totalAdvance: 0,
        paymentCount: 0,
      },
      staff: [],
    };
  }

  const [attendanceRows, monthPayments, allTimeGroups] = await Promise.all([
    prisma.attendance.findMany({
      where: { staffId: { in: staffIds }, date: { gte: dateStart, lte: dateEnd } },
      select: { staffId: true, status: true },
    }),
    prisma.salaryPayment.findMany({
      where: { businessId, staffId: { in: staffIds }, paidAt: { gte: start, lt: end } },
      orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.salaryPayment.groupBy({
      by: ['staffId'],
      where: { businessId, staffId: { in: staffIds } },
      _sum: { amount: true },
      _count: { id: true },
    }),
  ]);

  const attByStaff = new Map<string, { present: number; absent: number; late: number; halfDay: number; leave: number }>();
  for (const row of attendanceRows) {
    const bucket = attByStaff.get(row.staffId) || { present: 0, absent: 0, late: 0, halfDay: 0, leave: 0 };
    if (row.status === 'PRESENT') bucket.present += 1;
    else if (row.status === 'ABSENT') bucket.absent += 1;
    else if (row.status === 'LATE') bucket.late += 1;
    else if (row.status === 'HALF_DAY') bucket.halfDay += 1;
    else if (row.status === 'LEAVE') bucket.leave += 1;
    attByStaff.set(row.staffId, bucket);
  }

  const paymentsByStaff = new Map<string, typeof monthPayments>();
  for (const p of monthPayments) {
    const list = paymentsByStaff.get(p.staffId) || [];
    list.push(p);
    paymentsByStaff.set(p.staffId, list);
  }

  const allTimeByStaff = new Map<string, number>();
  for (const g of allTimeGroups) {
    allTimeByStaff.set(g.staffId, roundMoney(g._sum.amount || 0));
  }

  let totalMonthlySalary = 0;
  let totalEarned = 0;
  let totalPaid = 0;
  let totalRemaining = 0;
  let totalAdvance = 0;

  const staffSummaries = staffList.map((s) => {
    const att = attByStaff.get(s.id) || { present: 0, absent: 0, late: 0, halfDay: 0, leave: 0 };
    const payments = paymentsByStaff.get(s.id) || [];
    const baseSalary = Number(s.baseSalary) || 0;
    const dailyRate = workingDays > 0 ? baseSalary / workingDays : 0;
    const deductions = Math.round(att.absent * dailyRate + att.late * (dailyRate * 0.25) + att.halfDay * (dailyRate * 0.5));
    const earnedThisMonth = Math.max(0, Math.round(baseSalary - deductions));
    const paidThisMonth = roundMoney(payments.reduce((sum, p) => sum + p.amount, 0));
    const diff = roundMoney(earnedThisMonth - paidThisMonth);
    const remainingThisMonth = diff > 0 ? diff : 0;
    const advanceThisMonth = diff < 0 ? roundMoney(Math.abs(diff)) : 0;

    let status: 'PAID' | 'PARTIAL' | 'ADVANCE' | 'UNPAID' = 'UNPAID';
    if (paidThisMonth > earnedThisMonth && paidThisMonth > 0) status = 'ADVANCE';
    else if (earnedThisMonth > 0 && paidThisMonth >= earnedThisMonth) status = 'PAID';
    else if (paidThisMonth > 0) status = 'PARTIAL';

    totalMonthlySalary += baseSalary;
    totalEarned += earnedThisMonth;
    totalPaid += paidThisMonth;
    totalRemaining += remainingThisMonth;
    totalAdvance += advanceThisMonth;

    return {
      staff: {
        id: s.id,
        firstName: s.firstName,
        lastName: s.lastName,
        designation: s.designation,
        phone: s.phone,
        baseSalary,
      },
      attendance: {
        ...att,
        markedDays: att.present + att.absent + att.late + att.halfDay + att.leave,
        workingDays,
      },
      monthlySalary: roundMoney(baseSalary),
      deductions,
      earnedThisMonth,
      paidThisMonth,
      remainingThisMonth,
      advanceThisMonth,
      totalPaidAllTime: allTimeByStaff.get(s.id) || 0,
      paymentCount: payments.length,
      status,
      payments,
    };
  });

  return {
    month,
    year,
    workingDays,
    totals: {
      staffCount: staffSummaries.length,
      totalMonthlySalary: roundMoney(totalMonthlySalary),
      totalEarned: roundMoney(totalEarned),
      totalPaid: roundMoney(totalPaid),
      totalRemaining: roundMoney(totalRemaining),
      totalAdvance: roundMoney(totalAdvance),
      paymentCount: monthPayments.length,
    },
    staff: staffSummaries,
  };
}

// ─── Helper function to calculate and upsert payroll snapshot ─
async function computeAndSavePayroll(staffId: string, month: number, year: number, businessId?: string) {
  const staff = await prisma.user.findFirst({
    where: { id: staffId, role: 'STAFF', ...(businessId ? { businessId } : {}) },
    select: { id: true, firstName: true, lastName: true, baseSalary: true, businessId: true },
  });
  if (!staff) return null;

  const { daysInMonth, dateStart, dateEnd } = monthBoundsUtc(year, month);
  const workingCfg = await prisma.workingDaysConfig.findUnique({
    where: { businessId_year_month: { businessId: staff.businessId, year, month } },
    select: { targetWorkingDays: true },
  });
  const totalWorkingDays = workingCfg?.targetWorkingDays || daysInMonth;

  const attendance = await prisma.attendance.findMany({
    where: { staffId: staff.id, date: { gte: dateStart, lte: dateEnd } },
    select: { status: true, overtimeHours: true },
  });

  const present = attendance.filter((a) => a.status === 'PRESENT').length;
  const absent = attendance.filter((a) => a.status === 'ABSENT').length;
  const late = attendance.filter((a) => a.status === 'LATE').length;
  const halfDay = attendance.filter((a) => a.status === 'HALF_DAY').length;
  const leave = attendance.filter((a) => a.status === 'LEAVE').length;
  const overtime = attendance.reduce((s, a) => s + a.overtimeHours, 0);

  const dailyRate = totalWorkingDays > 0 ? staff.baseSalary / totalWorkingDays : 0;
  const absentDeduction = absent * dailyRate;
  const lateDeduction = late * (dailyRate * 0.25);
  const halfDayDeduction = halfDay * (dailyRate * 0.5);
  const totalDeductions = absentDeduction + lateDeduction + halfDayDeduction;

  const hourlyRate = dailyRate / 8;
  const overtimePay = overtime * hourlyRate * 1.5;
  const netSalary = Math.max(0, staff.baseSalary - totalDeductions + overtimePay);

  const record = await prisma.payrollRecord.upsert({
    where: { staffId_month_year: { staffId: staff.id, month, year } },
    create: {
      staffId: staff.id,
      month,
      year,
      baseSalary: staff.baseSalary,
      presentDays: present,
      absentDays: absent,
      lateDays: late,
      leaveDays: leave,
      overtime: overtimePay,
      deductions: totalDeductions,
      netSalary,
    },
    update: {
      baseSalary: staff.baseSalary,
      presentDays: present,
      absentDays: absent,
      lateDays: late,
      leaveDays: leave,
      overtime: overtimePay,
      deductions: totalDeductions,
      netSalary,
    },
  });

  return { record, breakdown: { dailyRate, absentDeduction, lateDeduction, halfDayDeduction, overtimePay, netSalary } };
}

// ─── Owner: Live flexible salary summary (earned vs paid vs due) ─
router.get('/summary', requireOwner, async (req: AuthRequest, res: Response) => {
  const now = new Date();
  const month = Math.min(12, Math.max(1, parseInt(String(req.query.month || now.getMonth() + 1), 10) || (now.getMonth() + 1)));
  const year = Math.min(2100, Math.max(2020, parseInt(String(req.query.year || now.getFullYear()), 10) || now.getFullYear()));

  const summary = await buildSalarySummary(req.user!.businessId, month, year);
  return res.json(summary);
});

// ─── List individual partial/advance salary payments ─────────
router.get('/payments', async (req: AuthRequest, res: Response) => {
  const isOwner = req.user!.role === 'OWNER' || req.user!.role === 'ADMIN';
  const { staffId, month, year, allTime, limit = '200' } = req.query as Record<string, string>;
  const take = Math.max(1, Math.min(parseInt(limit, 10) || 200, 500));

  const where: any = {
    businessId: req.user!.businessId,
    ...(isOwner ? (staffId ? { staffId } : {}) : { staffId: req.user!.userId }),
  };

  if (allTime !== 'true' && month && year) {
    const m = parseInt(month, 10);
    const y = parseInt(year, 10);
    if (m >= 1 && m <= 12 && y >= 2020 && y <= 2100) {
      const { start, end } = monthBoundsUtc(y, m);
      where.paidAt = { gte: start, lt: end };
    }
  }

  const payments = await prisma.salaryPayment.findMany({
    where,
    include: {
      staff: {
        select: { id: true, firstName: true, lastName: true, designation: true },
      },
    },
    orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
    take,
  });

  const totalAmount = roundMoney(payments.reduce((sum, p) => sum + p.amount, 0));
  return res.json({ data: payments, totalAmount, count: payments.length });
});

// ─── Staff: Own monthly salary balance & payout history ──────
router.get('/my-payments', async (req: AuthRequest, res: Response) => {
  const now = new Date();
  const month = Math.min(12, Math.max(1, parseInt(String(req.query.month || now.getMonth() + 1), 10) || (now.getMonth() + 1)));
  const year = Math.min(2100, Math.max(2020, parseInt(String(req.query.year || now.getFullYear()), 10) || now.getFullYear()));

  const summary = await buildSalarySummary(req.user!.businessId, month, year, req.user!.userId);
  return res.json({
    month,
    year,
    workingDays: summary.workingDays,
    entry: summary.staff[0] || null,
  });
});

// ─── Owner: Record a partial, advance, or full salary payout ─
router.post('/payments', requireOwner, async (req: AuthRequest, res: Response) => {
  const parsed = recordPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid payment details' });
  }

  const { staffId, amount, paidAt, method, note } = parsed.data;
  const staff = await prisma.user.findFirst({
    where: { id: staffId, businessId: req.user!.businessId, role: 'STAFF' },
    select: { id: true, firstName: true, lastName: true },
  });
  if (!staff) return res.status(404).json({ error: 'Staff member not found' });

  const payment = await prisma.salaryPayment.create({
    data: {
      businessId: req.user!.businessId,
      staffId: staff.id,
      amount: roundMoney(amount),
      paidAt: parsePaymentDate(paidAt),
      method,
      note: note?.trim() || null,
      recordedBy: req.user!.userId,
    },
    include: {
      staff: { select: { id: true, firstName: true, lastName: true, designation: true } },
    },
  });

  return res.status(201).json({ success: true, data: payment });
});

// ─── Owner: Delete an erroneous salary payout ────────────────
router.delete('/payments/:id', requireOwner, async (req: AuthRequest, res: Response) => {
  const existing = await prisma.salaryPayment.findFirst({
    where: { id: req.params.id, businessId: req.user!.businessId },
    select: { id: true },
  });
  if (!existing) return res.status(404).json({ error: 'Payment record not found' });

  await prisma.salaryPayment.delete({ where: { id: existing.id } });
  return res.json({ success: true, deletedId: existing.id });
});

// ─── Staff: Get latest personal payslip ──────────────────────
router.get('/my-latest', async (req: AuthRequest, res: Response) => {
  const record = await prisma.payrollRecord.findFirst({
    where: { staffId: req.user!.userId },
    include: { staff: { select: { id: true, firstName: true, lastName: true, employeeCode: true, designation: true } } },
    orderBy: [{ year: 'desc' }, { month: 'desc' }],
  });

  if (!record) return res.status(404).json({ error: 'No payslip records found' });
  return res.json(record);
});

// ─── Owner: Calculate single staff payroll ───────────────────
router.post('/calculate/:staffId', requireOwner, async (req: AuthRequest, res: Response) => {
  const { month, year } = req.body;
  if (!month || !year) return res.status(400).json({ error: 'month and year required' });

  const result = await computeAndSavePayroll(req.params.staffId, parseInt(month, 10), parseInt(year, 10), req.user!.businessId);
  if (!result) return res.status(404).json({ error: 'Staff member not found' });

  return res.json(result);
});

// ─── Owner: Bulk calculate payroll for all active staff ──────
router.post('/bulk-calculate', requireOwner, async (req: AuthRequest, res: Response) => {
  const { month, year } = req.body;
  if (!month || !year) return res.status(400).json({ error: 'month and year required' });

  const targetMonth = parseInt(month, 10);
  const targetYear = parseInt(year, 10);

  const allStaff = await prisma.user.findMany({
    where: { businessId: req.user!.businessId, isActive: true, role: 'STAFF' },
    select: { id: true, email: true, firstName: true },
  });

  const results = [];
  for (const staff of allStaff) {
    const computed = await computeAndSavePayroll(staff.id, targetMonth, targetYear, req.user!.businessId);
    if (computed) results.push(computed.record);

    payslipQueue.add({
      staffId: staff.id,
      month: targetMonth,
      year: targetYear,
      email: staff.email,
      name: staff.firstName,
    }).catch(() => null);
  }

  return res.json({
    message: `Calculated payroll for ${results.length} staff members.`,
    count: results.length,
    data: results,
  });
});

// ─── Owner: List legacy payroll snapshot records ─────────────
router.get('/', requireOwner, async (req: AuthRequest, res: Response) => {
  const { month, year, staffId, page = '1', limit = '50' } = req.query as Record<string, string>;
  const take = Math.max(1, Math.min(parseInt(limit, 10) || 50, 200));
  const parsedPage = Math.max(1, parseInt(page, 10) || 1);
  const skip = (parsedPage - 1) * take;

  const where: any = {
    staff: { businessId: req.user!.businessId, role: 'STAFF' },
  };
  if (month) where.month = parseInt(month, 10);
  if (year) where.year = parseInt(year, 10);
  if (staffId) where.staffId = staffId;

  const [records, total] = await Promise.all([
    prisma.payrollRecord.findMany({
      where,
      include: {
        staff: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            designation: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
      take,
      skip,
    }),
    prisma.payrollRecord.count({ where }),
  ]);

  return res.json({ data: records, meta: { total, page: parsedPage, limit: take, totalPages: Math.ceil(total / take) } });
});

// ─── Owner: Mark legacy payroll snapshot as paid ─────────────
router.patch('/:id/pay', requireOwner, async (req: AuthRequest, res: Response) => {
  const existing = await prisma.payrollRecord.findFirst({
    where: { id: req.params.id, staff: { businessId: req.user!.businessId } },
  });
  if (!existing) return res.status(404).json({ error: 'Payroll record not found' });

  const record = await prisma.payrollRecord.update({
    where: { id: existing.id },
    data: { isPaid: true, paidAt: new Date() },
  });
  return res.json({ success: true, data: record });
});

// ─── Owner: Queue individual payslip PDF ─────────────────────
router.post('/:id/generate-payslip', requireOwner, async (req: AuthRequest, res: Response) => {
  const record = await prisma.payrollRecord.findFirst({
    where: { id: req.params.id, staff: { businessId: req.user!.businessId } },
    include: { staff: { select: { id: true, firstName: true, email: true } } },
  });
  if (!record) return res.status(404).json({ error: 'Payroll record not found' });

  payslipQueue.add({
    staffId: record.staffId,
    month: record.month,
    year: record.year,
    email: record.staff.email,
    name: record.staff.firstName,
  }).catch(() => null);

  return res.json({ message: 'Payslip generation queued.' });
});

// ─── Get payslip URL (Owner or Staff for own payslip) ────────
router.get('/:id/payslip-url', async (req: AuthRequest, res: Response) => {
  const isOwner = req.user!.role === 'OWNER' || req.user!.role === 'ADMIN';
  const record = await prisma.payrollRecord.findFirst({
    where: {
      id: req.params.id,
      ...(isOwner
        ? { staff: { businessId: req.user!.businessId } }
        : { staffId: req.user!.userId }),
    },
    select: { id: true, payslipUrl: true, month: true, year: true },
  });
  if (!record) return res.status(404).json({ error: 'Payroll record not found' });
  return res.json({ payslipUrl: record.payslipUrl || null, month: record.month, year: record.year });
});

export default router;
