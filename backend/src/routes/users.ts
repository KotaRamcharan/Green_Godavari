import { Router, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';

const generateTempPassword = () => `${crypto.randomBytes(6).toString('base64url')}!1A`;
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { revokeAllUserTokens } from '../lib/jwt';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheGet, cacheSet, cacheDel, cacheDelPattern } from '../lib/redis';
import { disconnectUser } from '../socket';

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
  const { page = '1', limit = '20', search, isActive, role } = req.query as Record<string, string>;
  const take = Math.max(1, Math.min(parseInt(limit) || 20, 100));
  const parsedPage = Math.max(1, parseInt(page) || 1);
  const skip = (parsedPage - 1) * take;
  const bizId = req.user!.businessId;

  const cacheKey = `users:list:${bizId}:${search || ''}:${isActive ?? ''}:${role || ''}:${parsedPage}:${take}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return res.json(cached);

  const where: any = {
    businessId: bizId,
    // NEVER list OWNER as a staff member
    role: role === 'STAFF' || role === 'ADMIN' ? role : { not: 'OWNER' },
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
  if (isActive !== undefined) where.isActive = isActive === 'true';

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        id: true, email: true, firstName: true, lastName: true,
        role: true, designation: true, employeeCode: true,
        avatarUrl: true, phone: true, assignedVehicle: true, isActive: true, joiningDate: true,
        baseSalary: true, permissions: true, lastSeenAt: true,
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
  dailyWage: z.coerce.number().nonnegative().optional(),
  baseSalary: z.coerce.number().nonnegative().optional(),
  joiningDate: z.string().optional(),
  branchId: z.string().optional(),
  permissions: z.array(z.string()).default([]),
  role: z.literal('STAFF').default('STAFF'),
}).refine((d) => (d.phone && d.phone.trim().length > 0) || (d.email && d.email.trim().length > 0), {
  message: 'Please provide either a mobile number or email address to create the staff account.',
  path: ['phone'],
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
  let email = result.data.email?.trim().toLowerCase() || null;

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

  // Validate optional branch ownership and joiningDate
  let validBranchId: string | undefined;
  if (result.data.branchId) {
    const branch = await prisma.branch.findFirst({
      where: { id: result.data.branchId, businessId: req.user!.businessId },
      select: { id: true },
    });
    if (!branch) return res.status(400).json({ error: 'Invalid branch' });
    validBranchId = branch.id;
  }
  let joiningDate = new Date();
  if (result.data.joiningDate) {
    const parsed = new Date(result.data.joiningDate);
    if (isNaN(parsed.getTime())) return res.status(400).json({ error: 'Invalid joining date' });
    joiningDate = parsed;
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
      branchId: validBranchId,
      permissions: result.data.permissions,
      role: 'STAFF',
      businessId: req.user!.businessId,
      passwordHash,
      mustChangePassword: true,
      joiningDate,
    },
    select: {
      id: true, email: true, firstName: true, lastName: true,
      role: true, designation: true, employeeCode: true, permissions: true, assignedVehicle: true, phone: true, baseSalary: true,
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
    ? ['firstName', 'lastName', 'phone', 'assignedVehicle', 'designation', 'baseSalary', 'permissions', 'branchId', 'isActive', 'employeeCode', 'joiningDate']
    : ['firstName', 'lastName', 'phone', 'darkMode', 'language', 'avatarUrl'];

  const data: Record<string, unknown> = {};
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) data[field] = req.body[field];
  }
  if (data.joiningDate) {
    const parsedDate = new Date(data.joiningDate as string);
    if (isNaN(parsedDate.getTime())) return res.status(400).json({ error: 'Invalid joiningDate' });
    data.joiningDate = parsedDate;
  }
  if (data.branchId) {
    const branch = await prisma.branch.findFirst({
      where: { id: String(data.branchId), businessId: req.user!.businessId },
      select: { id: true },
    });
    if (!branch) return res.status(400).json({ error: 'Branch not found in your business' });
  }

  const user = await prisma.user.update({ where: { id: targetUser.id }, data });
  if (isOwner && data.isActive === false) {
    await revokeAllUserTokens(targetUser.id);
    await cacheSet(`auth:status:${targetId}`, 'revoked', 960).catch(() => {});
    disconnectUser(targetUser.id);
  } else if (isOwner && data.isActive === true) {
    await cacheDel(`auth:status:${targetId}`).catch(() => {});
  }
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
  await prisma.user.update({ where: { id: targetUser.id }, data: { passwordHash, mustChangePassword: true } });
  await revokeAllUserTokens(targetUser.id);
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
  await revokeAllUserTokens(targetUser.id);
  await cacheSet(`auth:status:${targetUser.id}`, 'revoked', 960).catch(() => {});
  disconnectUser(targetUser.id);
  cacheDelPattern(`user:${targetUser.id}`).catch(() => {});
  cacheDelPattern('users:*').catch(() => {});
  return res.json({ message: 'Staff account deactivated and app access revoked.' });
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
  if (targetUser.id === req.user!.userId) {
    return res.status(403).json({ error: 'You cannot delete your own account' });
  }

  // Revoke all active tokens and delete dependent records atomically
  await revokeAllUserTokens(targetId);
  await prisma.$transaction([
    prisma.refreshToken.deleteMany({ where: { userId: targetId } }),
    prisma.attendance.deleteMany({ where: { staffId: targetId } }),
    prisma.leaveRequest.deleteMany({ where: { staffId: targetId } }),
    prisma.salaryPayment.deleteMany({ where: { staffId: targetId } }),
    prisma.payrollRecord.deleteMany({ where: { staffId: targetId } }),
    prisma.message.deleteMany({ where: { OR: [{ senderId: targetId }, { receiverId: targetId }] } }),
    prisma.user.delete({ where: { id: targetId } }),
  ]);

  await cacheSet(`auth:status:${targetId}`, 'revoked', 960).catch(() => {});
  disconnectUser(targetId);
  cacheDelPattern(`user:${targetId}`).catch(() => {});
  cacheDelPattern('users:*').catch(() => {});
  cacheDelPattern('attendance:*').catch(() => {});
  return res.json({ success: true, deletedId: targetId, message: 'Staff member permanently deleted and app access revoked.' });
});

export default router;
