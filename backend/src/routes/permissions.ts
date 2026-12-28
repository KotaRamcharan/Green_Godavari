import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate, requireOwner, AuthRequest } from '../middleware/auth';
import { cacheDelPattern } from '../lib/redis';

const router = Router();
router.use(authenticate, requireOwner);

// ─── GET Staff Permissions ─────────────────────────────────────
router.get('/:userId', async (req: AuthRequest, res: Response) => {
  const user = await prisma.user.findFirst({
    where: { id: req.params.userId, businessId: req.user!.businessId },
    select: { id: true, permissions: true, role: true },
  });

  if (!user) return res.status(404).json({ error: 'User not found' });

  // Map string array to boolean object
  const permMap: Record<string, boolean> = {};
  (user.permissions || []).forEach((p: string) => {
    permMap[p] = true;
  });

  return res.json(permMap);
});

// ─── PUT Bulk Set Permissions (registered before :userId to avoid shadowing) ──
router.put('/bulk', async (req: AuthRequest, res: Response) => {
  const { userIds, permissions } = req.body;
  if (
    !Array.isArray(userIds) ||
    !Array.isArray(permissions) ||
    !userIds.every((id) => typeof id === 'string') ||
    !permissions.every((p) => typeof p === 'string')
  ) {
    return res.status(400).json({ error: 'userIds and permissions string arrays required' });
  }

  await prisma.user.updateMany({
    where: { id: { in: userIds }, businessId: req.user!.businessId },
    data: { permissions },
  });

  cacheDelPattern('user:*').catch(() => {});
  cacheDelPattern('users:*').catch(() => {});
  cacheDelPattern('customers:*').catch(() => {});
  cacheDelPattern('ledger:*').catch(() => {});

  return res.json({ success: true, message: `Updated permissions for ${userIds.length} users` });
});

// ─── PUT Set Staff Permissions ─────────────────────────────────
router.put('/:userId', async (req: AuthRequest, res: Response) => {
  const rawData = req.body;
  const user = await prisma.user.findFirst({
    where: { id: req.params.userId, businessId: req.user!.businessId },
  });

  if (!user) return res.status(404).json({ error: 'User not found' });

  // Support both array of strings and object of boolean flags
  let newPermissions: string[] = [];
  if (Array.isArray(rawData)) {
    newPermissions = rawData.filter((x) => typeof x === 'string');
  } else if (typeof rawData === 'object' && rawData !== null) {
    newPermissions = Object.entries(rawData)
      .filter(([_, val]) => Boolean(val))
      .map(([key]) => key);
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { permissions: newPermissions },
    select: { id: true, permissions: true },
  });

  const permMap: Record<string, boolean> = {};
  updated.permissions.forEach((p: string) => {
    permMap[p] = true;
  });

  cacheDelPattern(`user:${user.id}`).catch(() => {});
  cacheDelPattern('users:*').catch(() => {});
  cacheDelPattern('customers:*').catch(() => {});
  cacheDelPattern('ledger:*').catch(() => {});

  return res.json({ success: true, data: permMap });
});

export default router;
