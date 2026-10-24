import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { payslipQueue } from '../queues';
import { logger } from '../lib/logger';

const router = Router();
router.use(authenticate);

// ─── Helper function to calculate and upsert payroll ───────────
async function computeAndSavePayroll(staffId: string, month: number, year: number, businessId?: string) {
  const staff = await prisma.user.findFirst({
    where: { id: staffId, role: 'STAFF', ...(businessId ? { businessId } : {}) },
    select: { id: true, firstName: true, lastName: true, baseSalary: true },
  });
  if (!staff) return null;

  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0);
  const totalWorkingDays = end.getDate();

  const attendance = await prisma.attendance.findMany({
    where: { staffId: staff.id, date: { gte: start, lte: end } },
    select: { status: true, overtimeHours: true },
  });

  const present = attendance.filter((a: any) => a.status === 'PRESENT').length;
  const absent = attendance.filter((a: any) => a.status === 'ABSENT').length;
  const late = attendance.filter((a: any) => a.status === 'LATE').length;
  const halfDay = attendance.filter((a: any) => a.status === 'HALF_DAY').length;
  const leave = attendance.filter((a: any) => a.status === 'LEAVE').length;
  const overtime = attendance.reduce((s: number, a: any) => s + a.overtimeHours, 0);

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

// ─── Staff: Get latest personal payslip ─────────────────────────
router.get('/my-latest', async (req: AuthRequest, res: Response) => {
  const record = await prisma.payrollRecord.findFirst({
    where: { staffId: req.user!.userId },
    include: { staff: { select: { id: true, firstName: true, lastName: true, employeeCode: true, designation: true } } },
    orderBy: [{ year: 'desc' }, { month: 'desc' }],
  });

  if (!record) return res.status(404).json({ error: 'No payslip records found' });
  return res.json(record);
});

// ─── Owner: Calculate single staff payroll ──────────────────────
router.post('/calculate/:staffId', requireOwner, async (req: AuthRequest, res: Response) => {
  const { month, year } = req.body;
  if (!month || !year) return res.status(400).json({ error: 'month and year required' });

  const result = await computeAndSavePayroll(req.params.staffId, parseInt(month), parseInt(year), req.user!.businessId);
  if (!result) return res.status(404).json({ error: 'Staff member not found' });

  return res.json(result);
});

// ─── Owner: Bulk calculate payroll for all active staff ─────────
router.post('/bulk-calculate', requireOwner, async (req: AuthRequest, res: Response) => {
  const { month, year } = req.body;
  if (!month || !year) return res.status(400).json({ error: 'month and year required' });

  const targetMonth = parseInt(month);
  const targetYear = parseInt(year);

  const allStaff = await prisma.user.findMany({
    where: { businessId: req.user!.businessId, isActive: true, role: 'STAFF' },
    select: { id: true, email: true, firstName: true },
  });

  const results = [];
  for (const staff of allStaff) {
    const computed = await computeAndSavePayroll(staff.id, targetMonth, targetYear, req.user!.businessId);
    if (computed) results.push(computed.record);

    // Queue PDF background job if Bull/Redis available (silent fallback if offline)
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

// ─── Owner: List payroll records ────────────────────────────────
router.get('/', requireOwner, async (req: AuthRequest, res: Response) => {
  const { month, year, staffId, page = '1', limit = '50' } = req.query as Record<string, string>;
  const take = Math.max(1, Math.min(parseInt(limit) || 50, 200));
  const parsedPage = Math.max(1, parseInt(page) || 1);
  const skip = (parsedPage - 1) * take;

  const where: any = {
    staff: { businessId: req.user!.businessId, role: 'STAFF' },
  };
  if (month) where.month = parseInt(month);
  if (year) where.year = parseInt(year);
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
            department: { select: { id: true, name: true } },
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

// ─── Owner: Mark payroll as paid ────────────────────────────────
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

// ─── Owner: Queue individual payslip PDF ─────────────────────────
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

// ─── Get payslip URL (Owner or Staff for own payslip) ────────────
router.get('/:id/payslip-url', async (req: AuthRequest, res: Response) => {
  const isOwner = req.user!.role === 'OWNER';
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
