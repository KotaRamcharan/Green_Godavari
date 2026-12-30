import React, { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/stores';
import { ProtectedRoute } from './ProtectedRoute';
import Loader from '@/components/ui/Loader';

// Layouts
import { OwnerLayout, StaffLayout, AuthLayout } from '@/layouts';

const Delivery = React.lazy(() => import('@/pages/staff/Delivery'));
const LoginPage = React.lazy(() => import('@/pages/auth/LoginPage'));
const RegisterPage = React.lazy(() => import('@/pages/auth/RegisterPage'));
const ChangePasswordPage = React.lazy(() => import('@/pages/auth/ChangePasswordPage'));
const ForgotPasswordPage = React.lazy(() => import('@/pages/auth/ForgotPasswordPage'));
const OwnerDashboard = React.lazy(() => import('@/pages/owner/Dashboard'));
const AttendancePage = React.lazy(() => import('@/pages/owner/Attendance'));
const StaffPage = React.lazy(() => import('@/pages/owner/Staff'));
const LedgerPage = React.lazy(() => import('@/pages/owner/Ledger'));
const InventoryPage = React.lazy(() => import('@/pages/owner/Inventory'));
const PayrollPage = React.lazy(() => import('@/pages/owner/Payroll'));
const SettingsPage = React.lazy(() => import('@/pages/owner/Settings'));
const StaffAttendance = React.lazy(() => import('@/pages/staff/Attendance'));
const StaffCustomers = React.lazy(() => import('@/pages/staff/Customers'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

export const AppRoutes: React.FC = () => {
  const { user } = useAuthStore();

  return (
    <React.Suspense fallback={<Loader />}>
    <ScrollToTop />
    <Routes>
      {/* ── Auth Routes ─────────────────────────────────────────── */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route
          path="/change-password"
          element={
            <ProtectedRoute allowPasswordChange>
              <ChangePasswordPage />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* ── Owner Portal ────────────────────────────────────────── */}
      <Route
        path="/owner"
        element={
          <ProtectedRoute role="OWNER">
            <OwnerLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<OwnerDashboard />} />
        <Route path="attendance" element={<AttendancePage />} />
        <Route path="staff" element={<StaffPage />} />
        <Route path="ledger" element={<LedgerPage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="customers" element={<Navigate to="/owner/ledger" replace />} />
        <Route path="payroll" element={<PayrollPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      {/* ── Staff Portal ────────────────────────────────────────── */}
      <Route
        path="/staff"
        element={
          <ProtectedRoute>
            <StaffLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="customers" replace />} />
        <Route path="dashboard" element={<Navigate to="/staff/delivery" replace />} />
        <Route path="delivery" element={<Delivery />} />
        <Route path="attendance" element={<StaffAttendance />} />
        <Route path="customers" element={<StaffCustomers />} />
      </Route>

      {/* ── Root & Fallback Routing ──────────────────────────────── */}
      <Route
        path="/"
        element={
          user?.role === 'OWNER' || user?.role === 'ADMIN' ? (
            <Navigate to="/owner/dashboard" replace />
          ) : user ? (
            <Navigate to="/staff/customers" replace />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      <Route
        path="/unauthorized"
        element={
          <div className="auth-container">
            <div className="auth-card" style={{ textAlign: 'center' }}>
              <h2>Access Denied</h2>
              <p style={{ opacity: 0.7, marginTop: '0.5rem' }}>
                You do not have permission to access this area.
              </p>
            </div>
          </div>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </React.Suspense>
  );
};
