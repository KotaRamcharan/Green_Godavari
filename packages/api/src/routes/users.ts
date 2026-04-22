import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheDelPattern } from '../lib/redis';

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
  const { page = '1', limit = '20', search, departmentId, isActive } = req.query as Record<string, string>;
  const take = Math.min(parseInt(limit), 100);
  const skip = (parseInt(page) - 1) * take;

  const where: any = { businessId: req.user!.businessId };
  if (search) {
    where.OR = [
      { firstName: { contains: search, mode: 'insensitive' } },
      { lastName: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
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
        avatarUrl: true, phone: true, isActive: true, joiningDate: true,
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

  return res.json({ data: users, meta: { total, page: parseInt(page), limit: take, totalPages: Math.ceil(total / take) } });
});

const createStaffSchema = z.object({
  email: z.string().email(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().optional(),
  designation: z.string().optional(),
  employeeCode: z.string().optional(),
  baseSalary: z.number().nonnegative().default(0),
  joiningDate: z.string().datetime().optional(),
  departmentId: z.string().optional(),
  branchId: z.string().optional(),
  permissions: z.array(z.string()).default([]),
  role: z.enum(['STAFF', 'OWNER']).default('STAFF'),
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
  if (!result.success) return res.status(400).json({ error: 'Validation failed', details: result.error.issues });

  const existing = await prisma.user.findUnique({ where: { email: result.data.email } });
  if (existing) return res.status(409).json({ error: 'Email already in use' });

  // Generate temp password
  const tempPassword = Math.random().toString(36).slice(-8) + 'Bz1!';
  const passwordHash = await bcrypt.hash(tempPassword, 12);

  const user = await prisma.user.create({
    data: {
      ...result.data,
      businessId: req.user!.businessId,
      passwordHash,
      joiningDate: result.data.joiningDate ? new Date(result.data.joiningDate) : undefined,
    },
    select: {
      id: true, email: true, firstName: true, lastName: true,
      role: true, designation: true, employeeCode: true, permissions: true,
    },
  });

  // TODO: Send welcome email with temp password via email queue
  return res.status(201).json({ user, tempPassword, message: 'Staff created. Share temp password securely.' });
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
      avatarUrl: true, phone: true, isActive: true, joiningDate: true,
      baseSalary: true, permissions: true, lastSeenAt: true, darkMode: true, language: true,
      department: { select: { id: true, name: true } },
      branch: { select: { id: true, name: true } },
      driverScorecard: true,
      assignedVehicle: { select: { id: true, plateNumber: true, make: true, model: true } },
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

  const allowedFields = isOwner
    ? ['firstName', 'lastName', 'phone', 'designation', 'baseSalary', 'permissions', 'departmentId', 'branchId', 'isActive', 'biometricId', 'employeeCode', 'joiningDate']
    : ['firstName', 'lastName', 'phone', 'darkMode', 'language', 'avatarUrl'];

  const data: Record<string, unknown> = {};
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) data[field] = req.body[field];
  }
  if (data.joiningDate) data.joiningDate = new Date(data.joiningDate as string);

  const user = await prisma.user.update({ where: { id: targetId }, data });
  await cacheDelPattern(`user:${targetId}`);
  return res.json(user);
});

/**
 * @swagger
 * /users/{id}/reset-password:
 *   post:
 *     summary: Reset staff password (owner only)
 *     tags: [Users]
 */
router.post('/:id/reset-password', requireOwner, async (req: AuthRequest, res: Response) => {
  const tempPassword = Math.random().toString(36).slice(-8) + 'Bz1!';
  const passwordHash = await bcrypt.hash(tempPassword, 12);
  await prisma.user.update({ where: { id: req.params.id }, data: { passwordHash } });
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
  await prisma.user.update({ where: { id: req.params.id }, data: { isActive: false } });
  return res.json({ message: 'Staff account deactivated' });
});

export default router;
