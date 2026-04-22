import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import { useEffect } from 'react';
import { initSocket } from '@/lib/socket';

// Layouts
import OwnerLayout from '@/layouts/OwnerLayout';
import StaffLayout from '@/layouts/StaffLayout';
import AuthLayout from '@/layouts/AuthLayout';

// Auth Pages
import LoginPage from '@/pages/auth/LoginPage';
import RegisterPage from '@/pages/auth/RegisterPage';

// Owner Pages
import OwnerDashboard from '@/pages/owner/Dashboard';
import AttendancePage from '@/pages/owner/Attendance';
import StaffPage from '@/pages/owner/Staff';
import LedgerPage from '@/pages/owner/Ledger';
import InvoicesPage from '@/pages/owner/Invoices';
import InventoryPage from '@/pages/owner/Inventory';
import CustomersPage from '@/pages/owner/Customers';
import FleetPage from '@/pages/owner/Fleet';
import FilesPage from '@/pages/owner/Files';
import PayrollPage from '@/pages/owner/Payroll';
import TasksPage from '@/pages/owner/Tasks';
import MessagesPage from '@/pages/owner/Messages';
import ReportsPage from '@/pages/owner/Reports';
import SettingsPage from '@/pages/owner/Settings';

// Staff Pages
import StaffDashboard from '@/pages/staff/Dashboard';
import StaffAttendance from '@/pages/staff/Attendance';
import StaffTasks from '@/pages/staff/Tasks';
import StaffFiles from '@/pages/staff/Files';
import StaffMessages from '@/pages/staff/Messages';
import StaffPayslips from '@/pages/staff/Payslips';

function PrivateRoute({ children, role }: { children: React.ReactNode; role?: string }) {
  const { user, accessToken } = useAuthStore();
  if (!accessToken || !user) return <Navigate to="/login" replace />;
  if (role && user.role !== role && user.role !== 'ADMIN') return <Navigate to="/unauthorized" replace />;
  return <>{children}</>;
}

export default function App() {
  const { user, accessToken } = useAuthStore();

  useEffect(() => {
    if (accessToken && user) {
      // Set portal theme
      document.body.dataset.portal = user.role === 'OWNER' ? 'owner' : 'staff';
      initSocket(accessToken);
    }
  }, [accessToken, user]);

  return (
    <Routes>
      {/* ─ Auth ─────────────────────────────────────────── */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      {/* ─ Owner Portal ─────────────────────────────────── */}
      <Route path="/owner" element={
        <PrivateRoute role="OWNER"><OwnerLayout /></PrivateRoute>
      }>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard"  element={<OwnerDashboard />} />
        <Route path="attendance" element={<AttendancePage />} />
        <Route path="staff"      element={<StaffPage />} />
        <Route path="ledger"     element={<LedgerPage />} />
        <Route path="invoices"   element={<InvoicesPage />} />
        <Route path="inventory"  element={<InventoryPage />} />
        <Route path="customers"  element={<CustomersPage />} />
        <Route path="fleet"      element={<FleetPage />} />
        <Route path="files"      element={<FilesPage />} />
        <Route path="payroll"    element={<PayrollPage />} />
        <Route path="tasks"      element={<TasksPage />} />
        <Route path="messages"   element={<MessagesPage />} />
        <Route path="reports"    element={<ReportsPage />} />
        <Route path="settings"   element={<SettingsPage />} />
      </Route>

      {/* ─ Staff Portal ─────────────────────────────────── */}
      <Route path="/staff" element={
        <PrivateRoute><StaffLayout /></PrivateRoute>
      }>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard"  element={<StaffDashboard />} />
        <Route path="attendance" element={<StaffAttendance />} />
        <Route path="tasks"      element={<StaffTasks />} />
        <Route path="files"      element={<StaffFiles />} />
        <Route path="messages"   element={<StaffMessages />} />
        <Route path="payslips"   element={<StaffPayslips />} />
      </Route>

      {/* ─ Root redirect ────────────────────────────────── */}
      <Route path="/" element={
        user?.role === 'OWNER' ? <Navigate to="/owner/dashboard" replace /> :
        user ? <Navigate to="/staff/dashboard" replace /> :
        <Navigate to="/login" replace />
      } />

      <Route path="/unauthorized" element={
        <div className="auth-container">
          <div className="auth-card" style={{ textAlign: 'center' }}>
            <h2>Access Denied</h2>
            <p style={{ opacity: 0.7, marginTop: '0.5rem' }}>You don't have permission to view this page.</p>
          </div>
        </div>
      } />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
