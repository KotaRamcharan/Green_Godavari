import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from '@/stores';
import { ProtectedRoute } from './ProtectedRoute';

// Layouts
import { OwnerLayout, StaffLayout, AuthLayout } from '@/layouts';

// Pages
import {
  LoginPage,
  RegisterPage,
  OwnerDashboard,
  AttendancePage,
  StaffPage,
  LedgerPage,
  InventoryPage,
  PayrollPage,
  SettingsPage,
  StaffAttendance,
  StaffCustomers,
} from '@/pages';

export const AppRoutes: React.FC = () => {
  const { user } = useAuthStore();

  return (
    <Routes>
      {/* ── Auth Routes ─────────────────────────────────────────── */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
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
        <Route path="dashboard" element={<Navigate to="/staff/customers" replace />} />
        <Route path="attendance" element={<StaffAttendance />} />
        <Route path="customers" element={<StaffCustomers />} />
      </Route>

      {/* ── Root & Fallback Routing ──────────────────────────────── */}
      <Route
        path="/"
        element={
          user?.role === 'OWNER' ? (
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
  );
};
