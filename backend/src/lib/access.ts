import { prisma } from './prisma';
import { AuthRequest } from '../middleware/auth';

export interface ModuleAccess {
  isOwner: boolean;
  canHotels: boolean;
  canShops: boolean;
  permissions: string[];
}

export async function getModuleAccess(req: AuthRequest): Promise<ModuleAccess> {
  const isOwner = req.user!.role === 'OWNER' || req.user!.role === 'ADMIN';
  if (isOwner) {
    return { isOwner: true, canHotels: true, canShops: true, permissions: ['hotels', 'shops'] };
  }
  const user = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: { permissions: true },
  });
  const permissions = user?.permissions || [];
  return {
    isOwner: false,
    canHotels: permissions.includes('hotels'),
    canShops: permissions.includes('shops'),
    permissions,
  };
}

export function isCategoryAllowed(access: ModuleAccess, category?: string | null): boolean {
  if (access.isOwner) return true;
  const isShop = String(category || '').toUpperCase() === 'SHOP';
  return isShop ? access.canShops : access.canHotels;
}

export function categoryLabel(category?: string | null): 'Shops' | 'Hotels' {
  return String(category || '').toUpperCase() === 'SHOP' ? 'Shops' : 'Hotels';
}
