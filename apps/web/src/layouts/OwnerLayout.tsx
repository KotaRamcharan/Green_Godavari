import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import { useAuthStore } from '@/stores/authStore';
import {
  LayoutDashboard, Users, ClipboardCheck, BookOpen, FileText,
  Package, Truck, FolderOpen, CreditCard, CheckSquare, MessageSquare,
  BarChart3, Settings, LogOut, Menu, X, Bell, ChevronDown,
  Building2, UserCircle, Zap,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { notificationsApi } from '@/lib/api';

const NAV_SECTIONS = [
  {
    title: 'Overview',
    items: [
      { to: '/owner/dashboard',  icon: LayoutDashboard, label: 'Dashboard' },
      { to: '/owner/attendance', icon: ClipboardCheck,  label: 'Attendance' },
      { to: '/owner/staff',      icon: Users,           label: 'Staff' },
    ],
  },
  {
    title: 'Finance',
    items: [
      { to: '/owner/ledger',     icon: BookOpen,   label: 'Khata Ledger' },
      { to: '/owner/invoices',   icon: FileText,   label: 'Invoices' },
      { to: '/owner/customers',  icon: Building2,  label: 'Customers' },
      { to: '/owner/inventory',  icon: Package,    label: 'Inventory' },
      { to: '/owner/payroll',    icon: CreditCard, label: 'Payroll' },
    ],
  },
  {
    title: 'Fleet',
    items: [
      { to: '/owner/fleet', icon: Truck, label: 'Fleet Tracker' },
    ],
  },
  {
    title: 'Workspace',
    items: [
      { to: '/owner/files',    icon: FolderOpen,    label: 'Files' },
      { to: '/owner/tasks',    icon: CheckSquare,   label: 'Tasks' },
      { to: '/owner/messages', icon: MessageSquare, label: 'Messages' },
      { to: '/owner/reports',  icon: BarChart3,     label: 'Reports' },
    ],
  },
];

export default function OwnerLayout() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => notificationsApi.list({ limit: 1 }).then((r) => r.data),
    refetchInterval: 30000,
  });

  const handleLogout = async () => {
    logout();
    navigate('/login');
  };

  const Sidebar = () => (
    <aside className="sidebar">
      {/* Logo */}
      <div className="sidebar-logo">
        <div style={{
          width: 36, height: 36, borderRadius: 10,
          background: 'linear-gradient(135deg, #5C6BC0, #1A237E)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Zap size={18} color="#fff" />
        </div>
        <span style={{ background: 'linear-gradient(135deg, #fff, #9FA8DA)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
          Buzcore
        </span>
      </div>

      {/* Portal Badge */}
      <div style={{ padding: '0 0.875rem 1rem' }}>
        <span className="badge badge-blue" style={{ fontSize: '0.65rem' }}>
          <span className="presence-dot online" />
          Owner Portal
        </span>
      </div>

      {/* Nav sections */}
      {NAV_SECTIONS.map((section) => (
        <div key={section.title}>
          <div className="nav-section-title">{section.title}</div>
          {section.items.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon size={16} strokeWidth={2} />
              {label}
            </NavLink>
          ))}
        </div>
      ))}

      {/* Settings at bottom */}
      <div style={{ marginTop: 'auto', paddingTop: '1rem', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <NavLink to="/owner/settings" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Settings size={16} />
          Settings
        </NavLink>
        <button className="nav-item" onClick={handleLogout} style={{ color: 'rgba(252,165,165,0.8)' }}>
          <LogOut size={16} />
          Logout
        </button>
      </div>
    </aside>
  );

  return (
    <div className="page-layout">
      {/* Sidebar */}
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

      {/* Main */}
      <div className="main-content">
        {/* Topbar */}
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button className="btn-icon btn-ghost" onClick={() => setSidebarOpen(!sidebarOpen)}
              style={{ display: 'none' }} id="mobile-menu-btn">
              <Menu size={18} />
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            {/* Notifications */}
            <button className="btn-icon btn-ghost" style={{ position: 'relative' }}>
              <Bell size={18} />
              <span style={{
                position: 'absolute', top: 4, right: 4,
                width: 8, height: 8, borderRadius: '50%',
                background: '#EF4444', border: '2px solid var(--owner-bg)',
              }} />
            </button>

            {/* User menu */}
            <div style={{ position: 'relative' }}>
              <button
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.5rem',
                  padding: '0.375rem 0.75rem', borderRadius: 8,
                  background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.1)',
                  cursor: 'pointer', color: '#fff', fontSize: '0.875rem', fontWeight: 500,
                }}
              >
                <div style={{
                  width: 28, height: 28, borderRadius: '50%',
                  background: 'linear-gradient(135deg, #5C6BC0, #1A237E)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '0.7rem', fontWeight: 700,
                }}>
                  {user?.firstName?.[0]}{user?.lastName?.[0]}
                </div>
                {user?.firstName}
                <ChevronDown size={14} />
              </button>

              <AnimatePresence>
                {userMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.95 }}
                    style={{
                      position: 'absolute', top: 'calc(100% + 8px)', right: 0,
                      width: 200, borderRadius: 10,
                      background: 'rgba(15,32,96,0.97)', border: '1px solid rgba(92,107,192,0.3)',
                      boxShadow: '0 16px 48px rgba(0,0,0,0.4)', padding: '0.5rem',
                      backdropFilter: 'blur(20px)', zIndex: 200,
                    }}
                  >
                    <div style={{ padding: '0.5rem 0.75rem 0.75rem', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                      <div style={{ fontWeight: 600 }}>{user?.firstName} {user?.lastName}</div>
                      <div style={{ fontSize: '0.75rem', opacity: 0.6 }}>{user?.email}</div>
                    </div>
                    <button className="nav-item" onClick={() => { navigate('/owner/settings'); setUserMenuOpen(false); }}>
                      <UserCircle size={15} /> Profile
                    </button>
                    <button className="nav-item" style={{ color: 'rgba(252,165,165,0.8)' }} onClick={handleLogout}>
                      <LogOut size={15} /> Logout
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Page content */}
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
