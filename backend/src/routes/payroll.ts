import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { payslipQueue } from '../queues';

const router = Router();
router.use(authenticate, requireOwner);

/**
 * @swagger
 * /payroll/calculate/{staffId}:
 *   post:
 *     summary: Calculate payroll for a staff member for a given month
 *     tags: [Payroll]
 */
router.post('/calculate/:staffId', async (req: AuthRequest, res: Response) => {
  const { month, year } = req.body;
  if (!month || !year) return res.status(400).json({ error: 'month and year required' });

  const staff = await prisma.user.findUnique({
    where: { id: req.params.staffId },
    select: { id: true, firstName: true, lastName: true, baseSalary: true },
  });
  if (!staff) return res.status(404).json({ error: 'Staff not found' });

  // Fetch attendance summary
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

  // Calculate deductions
  const dailyRate = staff.baseSalary / totalWorkingDays;
  const absentDeduction = absent * dailyRate;
  const lateDeduction = late * (dailyRate * 0.25);   // 25% of daily rate per late
  const halfDayDeduction = halfDay * (dailyRate * 0.5);
  const totalDeductions = absentDeduction + lateDeduction + halfDayDeduction;

  // Overtime pay (1.5x hourly rate)
  const hourlyRate = dailyRate / 8;
  const overtimePay = overtime * hourlyRate * 1.5;

  const netSalary = Math.max(0, staff.baseSalary - totalDeductions + overtimePay);

  const record = await prisma.payrollRecord.upsert({
    where: { staffId_month_year: { staffId: staff.id, month, year } },
    create: {
      staffId: staff.id, month, year,
      baseSalary: staff.baseSalary,
      presentDays: present, absentDays: absent,
      lateDays: late, leaveDays: leave,
      overtime: overtimePay,
      deductions: totalDeductions,
      netSalary,
    },
    update: {
      baseSalary: staff.baseSalary,
      presentDays: present, absentDays: absent,
      lateDays: late, leaveDays: leave,
      overtime: overtimePay, deductions: totalDeductions, netSalary,
    },
  });

  return res.json({ record, breakdown: { dailyRate, absentDeduction, lateDeduction, halfDayDeduction, overtimePay, netSalary } });
});

/**
 * @swagger
 * /payroll:
 *   get:
 *     summary: List payroll records
 *     tags: [Payroll]
 */
router.get('/', async (req: AuthRequest, res: Response) => {
  const { month, year, staffId, page = '1', limit = '20' } = req.query as Record<string, string>;
  const take = parseInt(limit);
  const skip = (parseInt(page) - 1) * take;
  const where: any = {};
  if (month) where.month = parseInt(month);
  if (year) where.year = parseInt(year);
  if (staffId) where.staffId = staffId;

  const [records, total] = await Promise.all([
    prisma.payrollRecord.findMany({
      where,
      include: { staff: { select: { id: true, firstName: true, lastName: true, employeeCode: true, avatarUrl: true } } },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
      take, skip,
    }),
    prisma.payrollRecord.count({ where }),
  ]);

  return res.json({ data: records, meta: { total, page: parseInt(page), limit: take, totalPages: Math.ceil(total / take) } });
});

/**
 * @swagger
 * /payroll/{id}/generate-payslip:
 *   post:
 *     summary: Queue payslip PDF generation and email
 *     tags: [Payroll]
 */
router.post('/:id/generate-payslip', async (req: AuthRequest, res: Response) => {
  const record = await prisma.payrollRecord.findUnique({
    where: { id: req.params.id },
    include: { staff: { select: { id: true, firstName: true, email: true } } },
  });
  if (!record) return res.status(404).json({ error: 'Payroll record not found' });

  await payslipQueue.add({
    staffId: record.staffId, month: record.month, year: record.year,
    email: record.staff.email, name: `${record.staff.firstName}`,
  });

  return res.json({ message: 'Payslip generation queued. Will be emailed when ready.' });
});

/**
 * @swagger
 * /payroll/bulk-calculate:
 *   post:
 *     summary: Run payroll calculation for all active staff
 *     tags: [Payroll]
 */
router.post('/bulk-calculate', async (req: AuthRequest, res: Response) => {
  const { month, year } = req.body;
  if (!month || !year) return res.status(400).json({ error: 'month and year required' });

  const allStaff = await prisma.user.findMany({
    where: { businessId: req.user!.businessId, isActive: true, role: 'STAFF' },
    select: { id: true },
  });

  // Queue all payslip jobs
  for (const staff of allStaff) {
    await payslipQueue.add({ staffId: staff.id, month, year });
  }

  return res.json({ message: `Payroll calculation queued for ${allStaff.length} staff members.`, count: allStaff.length });
});

export default router;
