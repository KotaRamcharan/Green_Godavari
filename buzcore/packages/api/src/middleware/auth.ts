import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, TokenPayload } from '../lib/jwt';

export interface AuthRequest extends Request {
  user?: TokenPayload;
}

// ─── Require valid JWT ────────────────────────────────────────
export function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid authorization header' });
  }
  try {
    const token = auth.slice(7);
    req.user = verifyAccessToken(token);
    next();
  } catch {
    return res.status(401).json({ error: 'Token expired or invalid' });
  }
}

// ─── OWNER only ──────────────────────────────────────────────
export function requireOwner(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.user?.role !== 'OWNER' && req.user?.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Owner access required' });
  }
  next();
}

// ─── ADMIN only ──────────────────────────────────────────────
export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.user?.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

// ─── Check specific permission ───────────────────────────────
export function requirePermission(permission: string) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    if (req.user?.role === 'OWNER' || req.user?.role === 'ADMIN') return next();
    const { prisma } = await import('../lib/prisma');
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { permissions: true },
    });
    if (!user?.permissions.includes(permission)) {
      return res.status(403).json({ error: `Permission '${permission}' required` });
    }
    next();
  };
}

// ─── Ensure same business ─────────────────────────────────────
export function requireSameBusiness(req: AuthRequest, res: Response, next: NextFunction) {
  const bizId = req.headers['x-business-id'] as string;
  if (bizId && req.user?.businessId !== bizId) {
    return res.status(403).json({ error: 'Cross-business access denied' });
  }
  next();
}
