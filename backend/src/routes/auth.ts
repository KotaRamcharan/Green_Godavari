import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import {
  signAccessToken, signRefreshToken, verifyRefreshToken,
  saveRefreshToken, revokeRefreshToken, revokeAllUserTokens,
} from '../lib/jwt';
import { authenticate, AuthRequest } from '../middleware/auth';
import { cacheSet, cacheDel } from '../lib/redis';
import { logger } from '../lib/logger';
import { isEmailConfigured, sendPasswordResetOtpEmail } from '../lib/email';
import { createResetOtp, verifyResetOtp, clearResetOtp } from '../lib/otp';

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
  email: z.string().min(1, 'Email or mobile number is required'),
  password: z.string().min(1, 'Password is required'),
});

const refreshSchema = z.object({ refreshToken: z.string() });

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

const forgotPasswordSchema = z.object({
  email: z.string().min(1, 'Email or mobile number is required'),
});

const resetPasswordSchema = z.object({
  email: z.string().min(1, 'Email or mobile number is required'),
  otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

async function findUserByIdentifier(rawIdentifier: string) {
  const trimmed = rawIdentifier.trim();
  const cleanDigits = trimmed.replace(/[^0-9]/g, '');
  const phoneCandidates = cleanDigits.length >= 10
    ? [trimmed, cleanDigits, cleanDigits.slice(-10), `+91${cleanDigits.slice(-10)}`, `+91 ${cleanDigits.slice(-10)}`]
    : (cleanDigits.length > 0 ? [trimmed, cleanDigits] : []);

  return prisma.user.findFirst({
    where: {
      OR: [
        { email: { equals: trimmed, mode: 'insensitive' } },
        ...(phoneCandidates.length > 0 ? [{ phone: { in: phoneCandidates } }] : []),
      ],
    },
    include: { business: { select: { id: true, name: true } } },
  });
}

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
  try {
    const result = registerSchema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ error: 'Validation failed', details: result.error.issues });

    const { businessName, firstName, lastName, phone, password } = result.data;
    const email = result.data.email.trim().toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(409).json({ error: 'Email already registered' });

    const passwordHash = await bcrypt.hash(password, 12);

    const business = await prisma.business.create({
      data: {
        name: businessName,
        email,
        users: {
          create: {
            firstName,
            lastName,
            email,
            phone,
            passwordHash,
            role: 'OWNER',
          },
        },
        branches: {
          create: {
            name: 'Head Office',
            isHead: true,
          },
        },
      },
      include: {
        users: true,
      },
    });

    const user = business.users[0];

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
  } catch (err: any) {
    logger.error('Registration failed:', err);
    const msg = process.env.NODE_ENV === 'production' ? 'Registration failed' : (err.message || 'Registration failed');
    return res.status(500).json({ error: msg });
  }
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
 *     responses:
 *       200: { description: Login successful }
 *       401: { description: Invalid credentials }
 */
router.post('/login', async (req: Request, res: Response) => {
  const result = loginSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Validation failed', details: result.error.issues });

  const { email: rawIdentifier, password } = result.data;
  const user = await findUserByIdentifier(rawIdentifier);

  if (!user || !user.isActive) return res.status(401).json({ error: 'Invalid credentials' });

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

  const payload = { userId: user.id, businessId: user.businessId, role: user.role, email: user.email };
  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);
  await saveRefreshToken(user.id, refreshToken);

  // Cache user profile (non-blocking)
  cacheSet(`user:${user.id}`, {
    id: user.id, email: user.email, firstName: user.firstName,
    lastName: user.lastName, role: user.role, businessId: user.businessId,
    permissions: user.permissions, avatarUrl: user.avatarUrl,
  }, 900).catch(() => {});

  return res.json({
    accessToken,
    refreshToken,
    user: {
      id: user.id, email: user.email, firstName: user.firstName,
      lastName: user.lastName, role: user.role,
      businessId: user.businessId, businessName: user.business?.name,
      avatarUrl: user.avatarUrl,
      mustChangePassword: user.mustChangePassword,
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
    if (!stored || stored.userId !== payload.userId || stored.revokedAt || stored.expiresAt < new Date()) {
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
  const refreshToken = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken.trim() : '';
  if (refreshToken) await revokeRefreshToken(refreshToken);
  cacheDel(`user:${req.user!.userId}`).catch(() => {});
  return res.json({ message: 'Logged out successfully' });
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
      role: true, businessId: true, branchId: true,
      avatarUrl: true, phone: true, designation: true, employeeCode: true,
      joiningDate: true, baseSalary: true, permissions: true,
      mustChangePassword: true, language: true, darkMode: true, lastSeenAt: true,
      createdAt: true,
      business: { select: { id: true, name: true, logoUrl: true, currency: true } },
    },
  });
  if (!user) return res.status(404).json({ error: 'User not found' });
  return res.json(user);
});

/**
 * @swagger
 * /auth/change-password:
 *   post:
 *     summary: Change signed-in user password (clears mustChangePassword flag)
 *     tags: [Auth]
 */
router.post('/change-password', authenticate, async (req: AuthRequest, res: Response) => {
  const result = changePasswordSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ error: result.error.issues[0]?.message || 'Validation failed' });
  }

  const { currentPassword, newPassword } = result.data;
  if (currentPassword === newPassword) {
    return res.status(400).json({ error: 'New password must be different from your current password' });
  }

  const user = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: { id: true, passwordHash: true, isActive: true },
  });
  if (!user || !user.isActive) {
    return res.status(404).json({ error: 'User not found' });
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash, mustChangePassword: false },
  });

  await revokeAllUserTokens(user.id);
  cacheDel(`user:${user.id}`).catch(() => {});
  cacheDel(`auth:status:${user.id}`).catch(() => {});
  return res.json({ success: true, mustChangePassword: false, message: 'Password changed successfully.' });
});

/**
 * @swagger
 * /auth/forgot-password:
 *   post:
 *     summary: Send a 6-digit password reset OTP via Resend email
 *     tags: [Auth]
 *     security: []
 */
router.post('/forgot-password', async (req: Request, res: Response) => {
  const result = forgotPasswordSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ error: result.error.issues[0]?.message || 'Email or mobile number is required' });
  }

  if (!isEmailConfigured()) {
    logger.warn('Password reset requested but RESEND_API_KEY is not configured.');
    return res.status(503).json({
      error: 'Email OTP service is not configured yet. Please ask the business owner to reset your password.',
    });
  }

  const genericResponse = {
    success: true,
    message: 'If an account with a registered email exists, a 6-digit verification code has been sent.',
    expiresInMinutes: 10,
  };

  const user = await findUserByIdentifier(result.data.email);
  if (!user || !user.isActive) {
    return res.json(genericResponse);
  }

  if (!user.email || !user.email.includes('@') || user.email.toLowerCase().endsWith('.local')) {
    return res.status(400).json({
      code: 'NO_EMAIL',
      error: 'No email address is linked to this account. Please ask your business owner to reset your password.',
    });
  }

  const otpResult = await createResetOtp(user.id);
  if (!otpResult.ok) {
    return res.status(429).json({
      error: `Please wait ${otpResult.retryAfterSeconds} seconds before requesting another code.`,
      retryAfterSeconds: otpResult.retryAfterSeconds,
    });
  }

  const emailResult = await sendPasswordResetOtpEmail({
    to: user.email,
    name: user.firstName,
    otp: otpResult.otp,
    expiresMinutes: otpResult.expiresMinutes,
  });

  if (!emailResult.ok) {
    await clearResetOtp(user.id);
    return res.status(502).json({
      error: 'Could not send verification email right now. Please try again shortly.',
    });
  }

  return res.json(genericResponse);
});

/**
 * @swagger
 * /auth/reset-password:
 *   post:
 *     summary: Verify 6-digit email OTP and set a new password
 *     tags: [Auth]
 *     security: []
 */
router.post('/reset-password', async (req: Request, res: Response) => {
  const result = resetPasswordSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ error: result.error.issues[0]?.message || 'Validation failed' });
  }

  const user = await findUserByIdentifier(result.data.email);
  if (!user || !user.isActive) {
    return res.status(400).json({ error: 'Verification code is invalid or has expired.' });
  }

  const verification = await verifyResetOtp(user.id, result.data.otp);
  if (!verification.ok) {
    return res.status(verification.status).json({ error: verification.error });
  }

  const passwordHash = await bcrypt.hash(result.data.newPassword, 12);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash, mustChangePassword: false },
  });

  await revokeAllUserTokens(user.id);
  cacheDel(`user:${user.id}`).catch(() => {});
  cacheDel(`auth:status:${user.id}`).catch(() => {});

  return res.json({
    success: true,
    message: 'Password reset successfully. You can now sign in with your new password.',
  });
});

export default router;
