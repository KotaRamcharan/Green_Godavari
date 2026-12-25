import { Router, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';

const generateTempPassword = () => `${crypto.randomBytes(6).toString('base64url')}!1A`;
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheGet, cacheSet, cacheDelPattern } from '../lib/redis';

const router = Router();
router.use(authenticate);

/**
 * @swagger
 * /users:
 *   get:
 *     summary: List all staff in the business
 *     tags: [Users]
 */
router.get('/', requireOwner, async (req: AuthRequest, res: Response) => {
  const { page = '1', limit = '20', search, departmentId, isActive, role } = req.query as Record<string, string>;
  const take = Math.max(1, Math.min(parseInt(limit) || 20, 100));
  const parsedPage = Math.max(1, parseInt(page) || 1);
  const skip = (parsedPage - 1) * take;
  const bizId = req.user!.businessId;

  const cacheKey = `users:list:${bizId}:${search || ''}:${departmentId || ''}:${isActive ?? ''}:${role || ''}:${parsedPage}:${take}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json(cached);

  const where: any = {
    businessId: bizId,
    // NEVER list OWNER as a staff member
    role: role ? (role as any) : { not: 'OWNER' },
  };

  if (search) {
    where.OR = [
      { firstName: { contains: search, mode: 'insensitive' } },
      { lastName: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
      { phone: { contains: search, mode: 'insensitive' } },
      { employeeCode: { contains: search, mode: 'insensitive' } },
    ];
  }
  if (departmentId) where.departmentId = departmentId;
  if (isActive !== undefined) where.isActive = isActive === 'true';

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        id: true, email: true, firstName: true, lastName: true,
        role: true, designation: true, employeeCode: true,
        avatarUrl: true, phone: true, assignedVehicle: true, isActive: true, joiningDate: true,
        baseSalary: true, permissions: true, lastSeenAt: true,
        department: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        _count: { select: { attendance: true } },
      },
      orderBy: { createdAt: 'desc' },
      take, skip,
    }),
    prisma.user.count({ where }),
  ]);

  const result = { data: users, meta: { total, page: parsedPage, limit: take, totalPages: Math.ceil(total / take) } };
  cacheSet(cacheKey, result, 60).catch(() => {});
  return res.json(result);
});

const createStaffSchema = z.object({
  email: z.string().optional(),
  phone: z.string().optional(),
  password: z.string().optional(),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  assignedVehicle: z.string().optional(),
  designation: z.string().optional(),
  employeeCode: z.string().optional(),
  dailyWage: z.coerce.number().optional(),
  baseSalary: z.coerce.number().nonnegative().optional(),
  joiningDate: z.string().optional(),
  departmentId: z.string().optional(),
  departmentName: z.string().optional(),
  branchId: z.string().optional(),
  permissions: z.array(z.string()).default([]),
  role: z.literal('STAFF').default('STAFF'),
}).refine((d) => (d.phone && d.phone.trim().length > 0) || (d.email && d.email.trim().length > 0), {
  message: 'Please provide either a mobile number or email address to create the staff account.',
  path: ['phone'],
});

/**
 * @swagger
 * /users/departments:
 *   get:
 *     summary: List all departments for the business
 *     tags: [Users]
 */
router.get('/departments', requireOwner, async (req: AuthRequest, res: Response) => {
  const departments = await prisma.department.findMany({
    where: { businessId: req.user!.businessId },
    select: { id: true, name: true, description: true },
    orderBy: { name: 'asc' },
  });
  return res.json({ data: departments });
});

/**
 * @swagger
 * /users:
 *   post:
 *     summary: Create a new staff account (owner only)
 *     tags: [Users]
 */
router.post('/', requireOwner, async (req: AuthRequest, res: Response) => {
  const result = createStaffSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: result.error.issues[0]?.message || 'Validation failed', details: result.error.issues });

  const rawPhone = result.data.phone?.trim() || null;
  let email = result.data.email?.trim() || null;

  // 1. If phone is provided, verify uniqueness within this business
  if (rawPhone) {
    const cleanDigits = rawPhone.replace(/[^0-9]/g, '');
    const phoneCandidates = cleanDigits.length >= 10
      ? [rawPhone, cleanDigits, cleanDigits.slice(-10), `+91${cleanDigits.slice(-10)}`]
      : [rawPhone];

    const existingPhone = await prisma.user.findFirst({
      where: {
        businessId: req.user!.businessId,
        phone: { in: phoneCandidates },
      },
    });
    if (existingPhone) {
      return res.status(409).json({ error: `A staff member with mobile number ${rawPhone} is already registered.` });
    }
  }

  // 2. If email is provided, verify uniqueness globally
  if (email) {
    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) {
      return res.status(409).json({ error: `An account with email ${email} is already registered.` });
    }
  } else {
    // Generate valid internal email for PostgreSQL unique constraint if only mobile was provided
    const cleanPhone = rawPhone ? rawPhone.replace(/[^0-9]/g, '') : Date.now().toString();
    email = `${cleanPhone}@staff.local`;
    const collision = await prisma.user.findUnique({ where: { email } });
    if (collision) {
      email = `${cleanPhone}.${Date.now().toString().slice(-4)}@staff.local`;
    }
  }

  // Calculate baseSalary from dailyWage if needed
  const baseSalary = result.data.baseSalary ?? (result.data.dailyWage ? result.data.dailyWage * 26 : 0);

  // Resolve or create Department if departmentName given
  let departmentId = result.data.departmentId;
  if (!departmentId && result.data.departmentName?.trim()) {
    const trimmedDept = result.data.departmentName.trim();
    let existingDept = await prisma.department.findFirst({
      where: { businessId: req.user!.businessId, name: { equals: trimmedDept, mode: 'insensitive' } },
    });
    if (!existingDept) {
      existingDept = await prisma.department.create({
        data: { businessId: req.user!.businessId, name: trimmedDept },
      });
    }
    departmentId = existingDept.id;
  }

  // Staff Account Password
  const plainPassword = result.data.password?.trim() || generateTempPassword();
  const passwordHash = await bcrypt.hash(plainPassword, 12);

  const user = await prisma.user.create({
    data: {
      firstName: result.data.firstName.trim(),
      lastName: result.data.lastName.trim(),
      email,
      phone: rawPhone,
      assignedVehicle: result.data.assignedVehicle?.trim() || null,
      designation: result.data.designation?.trim() || 'Staff',
      employeeCode: result.data.employeeCode?.trim() || null,
      baseSalary,
      departmentId,
      branchId: result.data.branchId,
      permissions: result.data.permissions,
      role: 'STAFF',
      businessId: req.user!.businessId,
      passwordHash,
      joiningDate: result.data.joiningDate ? new Date(result.data.joiningDate) : new Date(),
    },
    select: {
      id: true, email: true, firstName: true, lastName: true,
      role: true, designation: true, employeeCode: true, permissions: true, assignedVehicle: true, phone: true, baseSalary: true,
      department: { select: { id: true, name: true } },
    },
  });

  cacheDelPattern(`attendance:*`).catch(() => {});
  cacheDelPattern(`users:*`).catch(() => {});

  return res.status(201).json({
    success: true,
    data: user,
    user,
    credentials: {
      loginIdentifier: rawPhone || email,
      email: user.email,
      phone: user.phone,
      password: plainPassword,
    },
    message: `Staff account created successfully! Sign-in available using ${rawPhone || email}.`,
  });
});

/**
 * @swagger
 * /users/{id}:
 *   get:
 *     summary: Get staff profile
 *     tags: [Users]
 */
router.get('/:id', async (req: AuthRequest, res: Response) => {
  const targetId = req.params.id;
  // Staff can only view their own profile
  if (req.user!.role === 'STAFF' && req.user!.userId !== targetId) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const user = await prisma.user.findFirst({
    where: { id: targetId, businessId: req.user!.businessId },
    select: {
      id: true, email: true, firstName: true, lastName: true,
      role: true, designation: true, employeeCode: true,
      avatarUrl: true, phone: true, assignedVehicle: true, isActive: true, joiningDate: true,
      baseSalary: true, permissions: true, lastSeenAt: true, darkMode: true, language: true,
      department: { select: { id: true, name: true } },
      branch: { select: { id: true, name: true } },
    },
  });

  if (!user) return res.status(404).json({ error: 'User not found' });
  return res.json(user);
});

/**
 * @swagger
 * /users/{id}:
 *   patch:
 *     summary: Update staff profile or permissions
 *     tags: [Users]
 */
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  const targetId = req.params.id;
  const isOwner = req.user!.role === 'OWNER';

  // Staff can only update own non-sensitive fields
  if (!isOwner && req.user!.userId !== targetId) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const targetUser = await prisma.user.findFirst({
    where: { id: targetId, businessId: req.user!.businessId },
  });
  if (!targetUser) return res.status(404).json({ error: 'User not found' });

  const allowedFields = isOwner
    ? ['firstName', 'lastName', 'phone', 'assignedVehicle', 'designation', 'baseSalary', 'permissions', 'departmentId', 'branchId', 'isActive', 'employeeCode', 'joiningDate']
    : ['firstName', 'lastName', 'phone', 'darkMode', 'language', 'avatarUrl'];

  const data: Record<string, unknown> = {};
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) data[field] = req.body[field];
  }
  if (data.joiningDate) data.joiningDate = new Date(data.joiningDate as string);

  const user = await prisma.user.update({ where: { id: targetUser.id }, data });
  cacheDelPattern(`user:${targetId}`).catch(() => {});
  cacheDelPattern('users:*').catch(() => {});
  const { passwordHash: _hash, twoFASecret: _secret, ...safeUser } = user;
  return res.json(safeUser);
});

/**
 * @swagger
 * /users/{id}/reset-password:
 *   post:
 *     summary: Reset staff password (owner only)
 *     tags: [Users]
 */
router.post('/:id/reset-password', requireOwner, async (req: AuthRequest, res: Response) => {
  const targetUser = await prisma.user.findFirst({
    where: { id: req.params.id, businessId: req.user!.businessId },
  });
  if (!targetUser) return res.status(404).json({ error: 'Staff member not found' });

  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, 12);
  await prisma.user.update({ where: { id: targetUser.id }, data: { passwordHash } });
  cacheDelPattern(`user:${targetUser.id}`).catch(() => {});
  cacheDelPattern('users:*').catch(() => {});
  return res.json({ tempPassword, message: 'Password reset. Share with staff securely.' });
});

/**
 * @swagger
 * /users/{id}/deactivate:
 *   post:
 *     summary: Deactivate a staff account
 *     tags: [Users]
 */
router.post('/:id/deactivate', requireOwner, async (req: AuthRequest, res: Response) => {
  const targetUser = await prisma.user.findFirst({
    where: { id: req.params.id, businessId: req.user!.businessId },
  });
  if (!targetUser) return res.status(404).json({ error: 'Staff member not found' });
  if (targetUser.role === 'OWNER') {
    return res.status(403).json({ error: 'Cannot deactivate the business owner' });
  }

  await prisma.user.update({ where: { id: targetUser.id }, data: { isActive: false } });
  cacheDelPattern(`user:${targetUser.id}`).catch(() => {});
  cacheDelPattern('users:*').catch(() => {});
  return res.json({ message: 'Staff account deactivated' });
});

/**
 * @swagger
 * /users/{id}:
 *   delete:
 *     summary: Delete a staff account permanently (owner only)
 *     tags: [Users]
 */
router.delete('/:id', requireOwner, async (req: AuthRequest, res: Response) => {
  const targetId = req.params.id;
  const targetUser = await prisma.user.findFirst({
    where: { id: targetId, businessId: req.user!.businessId },
  });
  if (!targetUser) return res.status(404).json({ error: 'Staff member not found' });
  if (targetUser.role === 'OWNER') {
    return res.status(403).json({ error: 'Cannot delete the business owner' });
  }

  // Delete dependent records atomically
  await prisma.$transaction([
    prisma.attendance.deleteMany({ where: { staffId: targetId } }),
    prisma.payrollRecord.deleteMany({ where: { staffId: targetId } }),
    prisma.message.deleteMany({ where: { OR: [{ senderId: targetId }, { receiverId: targetId }] } }),
    prisma.user.delete({ where: { id: targetId } }),
  ]);

  cacheDelPattern(`user:${targetId}`).catch(() => {});
  cacheDelPattern('users:*').catch(() => {});
  return res.json({ message: 'Staff member permanently deleted' });
});

export default router;
