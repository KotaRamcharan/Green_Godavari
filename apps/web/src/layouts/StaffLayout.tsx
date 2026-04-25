import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuthStore } from '@/stores/authStore';
import {
import { LayoutDashboard, ClipboardCheck, CheckSquare, FolderOpen, MessageSquare, CreditCard, LogOut, Zap, Menu } from 'lucide-react';
import { useState } from 'react';

const NAV_ITEMS = [
  { to: '/staff/dashboard',  icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/staff/attendance', icon: ClipboardCheck,  label: 'My Attendance' },
  { to: '/staff/tasks',      icon: CheckSquare,     label: 'My Tasks' },
  { to: '/staff/files',      icon: FolderOpen,      label: 'Files' },
  { to: '/staff/messages',   icon: MessageSquare,   label: 'Messages' },
  { to: '/staff/payslips',   icon: CreditCard,      label: 'Payslips' },
];

export default function StaffLayout() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  return (
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const Sidebar = () => (
    <aside className="sidebar" style={{ borderRight: '1px solid var(--staff-border)' }}>
        {/* Logo */}
        <div className="sidebar-logo">
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: 'linear-gradient(135deg, #4DB6AC, #00695C)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Zap size={18} color="#fff" />
          </div>
          <span style={{ background: 'linear-gradient(135deg, #E0F2F1, #80CBC4)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            Buzcore
          </span>
        </div>

        {/* Staff badge */}
        <div style={{ padding: '0 0.875rem 1rem' }}>
          <span className="badge badge-green" style={{ fontSize: '0.65rem' }}>
            <span className="presence-dot online" />
            Staff Portal
          </span>
        </div>

        {/* User info */}
        <div style={{
          margin: '0 0.5rem 1rem', padding: '0.75rem',
          borderRadius: 10, background: 'rgba(77,182,172,0.1)',
          border: '1px solid var(--staff-border)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            <div style={{
              width: 36, height: 36, borderRadius: '50%',
              background: 'linear-gradient(135deg, #4DB6AC, #00695C)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontWeight: 700, fontSize: '0.8rem', flexShrink: 0,
            }}>
              {user?.firstName?.[0]}{user?.lastName?.[0]}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: '0.875rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user?.firstName} {user?.lastName}
              </div>
              <div style={{ fontSize: '0.7rem', opacity: 0.6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user?.email}
              </div>
            </div>
          </div>
        </div>

        {/* Nav items */}
        <div className="nav-section-title">Navigation</div>
        {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            style={({ isActive }) => isActive ? {
              background: 'rgba(77,182,172,0.15)',
              color: '#4DB6AC',
            } : {}}
          >
            <Icon size={16} strokeWidth={2} />
            {label}
          </NavLink>
        ))}

        <div style={{ marginTop: 'auto', paddingTop: '1rem', borderTop: '1px solid var(--staff-border)' }}>
          <button className="nav-item" onClick={() => { logout(); navigate('/login'); }}
            style={{ color: 'rgba(252,165,165,0.8)' }}>
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </aside>
  );

  return (
    <div className="page-layout">
      <Sidebar />

      {/* Mobile sidebar overlay */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 99 }}
              onClick={() => setSidebarOpen(false)}
            />
            <motion.div
              initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              style={{ position: 'fixed', top: 0, left: 0, height: '100vh', zIndex: 100 }}
            >
              <Sidebar />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <div className="main-content">
        <header className="topbar" style={{ borderColor: 'var(--staff-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button className="btn-icon btn-ghost mobile-only" onClick={() => setSidebarOpen(!sidebarOpen)} id="mobile-menu-btn">
              <Menu size={18} />
            </button>
            <div style={{ fontSize: '0.875rem', opacity: 0.6 }}>
              Welcome back, <strong style={{ color: '#4DB6AC' }}>{user?.firstName}</strong>
            </div>
          </div>
        </header>

        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
