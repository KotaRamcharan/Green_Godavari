import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import * as speakeasy from 'speakeasy';
import * as qrcode from 'qrcode';
import { prisma } from '../lib/prisma';
import {
  signAccessToken, signRefreshToken, verifyRefreshToken,
  saveRefreshToken, revokeRefreshToken, revokeAllUserTokens,
} from '../lib/jwt';
import { authenticate, AuthRequest } from '../middleware/auth';
import { cacheSet, cacheDel } from '../lib/redis';

const router = Router();

// ─── Schemas ─────────────────────────────────────────────────
const registerSchema = z.object({
  businessName: z.string().min(2),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email(),
  phone: z.string().optional(),
  password: z.string().min(8),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
  totpCode: z.string().optional(),
});

const refreshSchema = z.object({ refreshToken: z.string() });

/**
 * @swagger
 * /auth/register:
 *   post:
 *     summary: Register a new business owner
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [businessName, firstName, lastName, email, password]
 *             properties:
 *               businessName: { type: string }
 *               firstName: { type: string }
 *               lastName: { type: string }
 *               email: { type: string, format: email }
 *               phone: { type: string }
 *               password: { type: string, minLength: 8 }
 *     responses:
 *       201: { description: Registration successful }
 *       400: { description: Validation error }
 *       409: { description: Email already in use }
 */
router.post('/register', async (req: Request, res: Response) => {
  const result = registerSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Validation failed', details: result.error.issues });

  const { businessName, firstName, lastName, email, phone, password } = result.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return res.status(409).json({ error: 'Email already registered' });

  const passwordHash = await bcrypt.hash(password, 12);

  const [business, user] = await prisma.$transaction(async (tx) => {
    const biz = await tx.business.create({
      data: { name: businessName, email },
    });
    const u = await tx.user.create({
      data: {
        businessId: biz.id, firstName, lastName,
        email, phone, passwordHash, role: 'OWNER',
      },
    });
    await tx.branch.create({ data: { businessId: biz.id, name: 'Head Office', isHead: true } });
    return [biz, u];
  });

  const payload = { userId: user.id, businessId: business.id, role: user.role, email: user.email };
  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);
  await saveRefreshToken(user.id, refreshToken);

  return res.status(201).json({
    message: 'Registration successful',
    accessToken,
    refreshToken,
    user: { id: user.id, email: user.email, firstName: user.firstName, role: user.role, businessId: business.id },
  });
});

/**
 * @swagger
 * /auth/login:
 *   post:
 *     summary: Login (owner or staff)
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string }
 *               password: { type: string }
 *               totpCode: { type: string, description: "Required if 2FA is enabled" }
 *     responses:
 *       200: { description: Login successful }
 *       401: { description: Invalid credentials }
 *       403: { description: 2FA code required or invalid }
 */
router.post('/login', async (req: Request, res: Response) => {
  const result = loginSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Validation failed', details: result.error.issues });

  const { email, password, totpCode } = result.data;

  const user = await prisma.user.findUnique({
    where: { email },
    include: { business: { select: { id: true, name: true } } },
  });

  if (!user || !user.isActive) return res.status(401).json({ error: 'Invalid credentials' });

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

  // 2FA check
  if (user.isTwoFAEnabled && user.twoFASecret) {
    if (!totpCode) return res.status(403).json({ error: '2FA code required', twoFARequired: true });
    const verified = speakeasy.totp.verify({
      secret: user.twoFASecret,
      encoding: 'base32',
      token: totpCode,
      window: 2,
    });
    if (!verified) return res.status(403).json({ error: 'Invalid 2FA code' });
  }

  const payload = { userId: user.id, businessId: user.businessId, role: user.role, email: user.email };
  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);
  await saveRefreshToken(user.id, refreshToken);

  // Cache user profile
  await cacheSet(`user:${user.id}`, {
    id: user.id, email: user.email, firstName: user.firstName,
    lastName: user.lastName, role: user.role, businessId: user.businessId,
    permissions: user.permissions, avatarUrl: user.avatarUrl,
  }, 900);

  return res.json({
    accessToken,
    refreshToken,
    user: {
      id: user.id, email: user.email, firstName: user.firstName,
      lastName: user.lastName, role: user.role,
      businessId: user.businessId, businessName: user.business?.name,
      isTwoFAEnabled: user.isTwoFAEnabled, avatarUrl: user.avatarUrl,
      permissions: user.permissions, language: user.language, darkMode: user.darkMode,
    },
  });
});

/**
 * @swagger
 * /auth/refresh:
 *   post:
 *     summary: Refresh access token
 *     tags: [Auth]
 *     security: []
 */
router.post('/refresh', async (req: Request, res: Response) => {
  const result = refreshSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Refresh token required' });

  try {
    const payload = verifyRefreshToken(result.data.refreshToken);
    const stored = await prisma.refreshToken.findUnique({ where: { token: result.data.refreshToken } });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      return res.status(401).json({ error: 'Refresh token expired or revoked' });
    }

    const user = await prisma.user.findUnique({ where: { id: payload.userId }, select: { isActive: true } });
    if (!user?.isActive) return res.status(401).json({ error: 'Account deactivated' });

    const newPayload = { userId: payload.userId, businessId: payload.businessId, role: payload.role, email: payload.email };
    const accessToken = signAccessToken(newPayload);
    return res.json({ accessToken });
  } catch {
    return res.status(401).json({ error: 'Invalid refresh token' });
  }
});

/**
 * @swagger
 * /auth/logout:
 *   post:
 *     summary: Logout and revoke refresh token
 *     tags: [Auth]
 */
router.post('/logout', authenticate, async (req: AuthRequest, res: Response) => {
  const { refreshToken } = req.body;
  if (refreshToken) await revokeRefreshToken(refreshToken);
  await cacheDel(`user:${req.user!.userId}`);
  return res.json({ message: 'Logged out successfully' });
});

/**
 * @swagger
 * /auth/2fa/setup:
 *   post:
 *     summary: Initialize 2FA setup, returns QR code
 *     tags: [Auth]
 */
router.post('/2fa/setup', authenticate, async (req: AuthRequest, res: Response) => {
  const secret = speakeasy.generateSecret({
    name: `${process.env.TOTP_APP_NAME} (${req.user!.email})`,
    length: 20,
  });

  await prisma.user.update({
    where: { id: req.user!.userId },
    data: { twoFASecret: secret.base32 },
  });

  const qrDataUrl = await qrcode.toDataURL(secret.otpauth_url!);
  return res.json({ secret: secret.base32, qrCode: qrDataUrl });
});

/**
 * @swagger
 * /auth/2fa/verify:
 *   post:
 *     summary: Verify TOTP code and enable 2FA
 *     tags: [Auth]
 */
router.post('/2fa/verify', authenticate, async (req: AuthRequest, res: Response) => {
  const { code } = req.body;
  if (!code) return res.status(400).json({ error: 'TOTP code required' });

  const user = await prisma.user.findUnique({ where: { id: req.user!.userId }, select: { twoFASecret: true } });
  if (!user?.twoFASecret) return res.status(400).json({ error: '2FA not initialized' });

  const valid = speakeasy.totp.verify({ secret: user.twoFASecret, encoding: 'base32', token: code, window: 2 });
  if (!valid) return res.status(400).json({ error: 'Invalid TOTP code' });

  await prisma.user.update({ where: { id: req.user!.userId }, data: { isTwoFAEnabled: true } });
  return res.json({ message: '2FA enabled successfully' });
});

/**
 * @swagger
 * /auth/2fa/disable:
 *   post:
 *     summary: Disable 2FA
 *     tags: [Auth]
 */
router.post('/2fa/disable', authenticate, async (req: AuthRequest, res: Response) => {
  const { password } = req.body;
  const user = await prisma.user.findUnique({ where: { id: req.user!.userId }, select: { passwordHash: true } });
  if (!user) return res.status(404).json({ error: 'User not found' });

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) return res.status(401).json({ error: 'Invalid password' });

  await prisma.user.update({
    where: { id: req.user!.userId },
    data: { isTwoFAEnabled: false, twoFASecret: null },
  });
  return res.json({ message: '2FA disabled' });
});

/**
 * @swagger
 * /auth/me:
 *   get:
 *     summary: Get current user profile
 *     tags: [Auth]
 */
router.get('/me', authenticate, async (req: AuthRequest, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: {
      id: true, email: true, firstName: true, lastName: true,
      role: true, businessId: true, branchId: true, departmentId: true,
      avatarUrl: true, phone: true, designation: true, employeeCode: true,
      joiningDate: true, baseSalary: true, permissions: true,
      isTwoFAEnabled: true, language: true, darkMode: true, lastSeenAt: true,
      createdAt: true,
      business: { select: { id: true, name: true, logoUrl: true, currency: true } },
      department: { select: { id: true, name: true } },
    },
  });
  if (!user) return res.status(404).json({ error: 'User not found' });
  return res.json(user);
});

export default router;
