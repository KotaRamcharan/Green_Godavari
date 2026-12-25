import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/stores';
import { UserRole } from '@/types';

export interface ProtectedRouteProps {
  children: React.ReactNode;
  role?: UserRole;
  allowPasswordChange?: boolean;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, role, allowPasswordChange = false }) => {
  const { user, accessToken } = useAuthStore();
  const location = useLocation();

  // If unauthenticated, redirect to login page preserving previous location
  if (!accessToken || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Enforce changing owner-assigned default password before accessing the portal
  if (user.mustChangePassword && !allowPasswordChange) {
    return <Navigate to="/change-password" replace />;
  }

  // Check role authorization (ADMIN has full access to all portals)
  if (role && user.role !== role && user.role !== 'ADMIN') {
    return <Navigate to="/unauthorized" replace />;
  }

  return <>{children}</>;
};
