import VoiceAgent from '@/components/VoiceAgent';
import { Suspense } from 'react';
import Loader from '@/components/ui/Loader';
import AnimatedLogo from '@/components/ui/AnimatedLogo';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useState, useEffect } from 'react';
import { useAuthStore } from '@/stores';
import {
  LayoutDashboard, Users, ClipboardCheck, BookOpen,
  Package, CreditCard,
  Settings, LogOut, Menu,
  UserCircle,
  CalendarCheck2, LayoutGrid,
} from 'lucide-react';
import { MobileBottomNav } from '@/components/ui';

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
      {
        to: '/owner/ledger',
        icon: BookOpen,
        label: 'Customers',
        children: undefined as undefined | any[],
      },
      { to: '/owner/inventory', icon: Package,    label: 'Inventory' },
      { to: '/owner/payroll',   icon: CreditCard, label: 'Payroll' },
    ],
  },
];

export default function OwnerLayout() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  useEffect(() => {
    document.body.dataset.portal = 'owner';
    return () => { delete document.body.dataset.portal; };
  }, []);


  const handleLogout = () => {
    setConfirmLogout(false);
    setSidebarOpen(false);
    logout();
    navigate('/login');
  };

  const Sidebar = ({ isMobile }: { isMobile?: boolean }) => (
    <aside className={`sidebar ${isMobile ? 'mobile-sidebar' : ''}`}>
      {/* Brand Logo */}
      <div className="sidebar-logo" style={{ padding: '0.75rem 1rem 1rem', display: 'flex', alignItems: 'center' }}>
        <AnimatedLogo
          style={{ height: 38, width: 'auto', maxWidth: '100%', objectFit: 'contain' }}
        />
      </div>

      {/* Nav sections */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginTop: '0.25rem' }}>
        {NAV_SECTIONS.map((section) => (
          <div key={section.title} style={{ display: 'flex', flexDirection: 'column', gap: '0.125rem' }}>
            {section.items.map((item: any) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                  onClick={() => setSidebarOpen(false)}
                >
                  <Icon size={16} strokeWidth={2} />
                  {item.label}
                </NavLink>
              );
            })}
        </div>
      ))}
      </div>

      {/* Settings at bottom, clearly separated from Logout */}
      <div style={{ marginTop: 'auto', paddingTop: '1rem', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
        <NavLink
          to="/owner/settings"
          onClick={() => setSidebarOpen(false)}
          className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
        >
          <Settings size={16} />
          Settings
        </NavLink>
        <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid rgba(255,255,255,0.12)' }}>
          <button
            className="nav-item"
            onClick={() => { setSidebarOpen(false); setConfirmLogout(true); }}
            style={{ width: '100%', color: 'var(--error)' }}
          >
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </div>
    </aside>
  );

  const mobileNavItems = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      to: '/owner/dashboard',
    },
    {
      id: 'ledger',
      label: 'Accounts',
      icon: Users,
      to: '/owner/ledger',
    },
    {
      id: 'inventory',
      label: 'Inventory',
      icon: Package,
      to: '/owner/inventory',
    },
    {
      id: 'attendance',
      label: 'Attendance',
      icon: CalendarCheck2,
      to: '/owner/attendance',
    },
    {
      id: 'menu',
      label: 'Menu',
      icon: LayoutGrid,
      onClick: () => setSidebarOpen(true),
    },
  ];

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
              style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 99 }}
              onClick={() => setSidebarOpen(false)}
            />
            <motion.div
              initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              style={{ position: 'fixed', top: 0, left: 0, height: '100vh', zIndex: 100 }}
            >
              <Sidebar isMobile />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main */}
      <div className="main-content">
        {/* Topbar */}
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            <button className="btn-icon btn-ghost mobile-only" onClick={() => setSidebarOpen(!sidebarOpen)} id="mobile-menu-btn" title="Open Menu">
              <Menu size={18} />
            </button>
            <div className="mobile-only" style={{ alignItems: 'center' }}>
              <AnimatedLogo
                style={{ height: 26, width: 'auto', objectFit: 'contain' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            {/* Account: direct settings link */}
            <button className="btn btn-outline" aria-label="Settings" onClick={() => navigate('/owner/settings')}><UserCircle size={16} /><span className="desktop-only">{user?.firstName}</span></button>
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
            style={{ width: '100%', minWidth: 0, maxWidth: '100%', flex: 1, display: 'flex', flexDirection: 'column' }}
          >
            <Suspense fallback={<Loader />}><Outlet /></Suspense>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Persistent App-Wide Voice Assistant */}
      <VoiceAgent />

      {/* Mobile Bottom Navigation with Hover */}
      <MobileBottomNav items={mobileNavItems} portal="owner" />

      {/* Logout Confirmation Modal */}
      <AnimatePresence>
        {confirmLogout && (
          <div style={{ position: 'fixed', inset: 0, zIndex: 600, display: 'grid', placeItems: 'center', padding: '1rem' }}>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setConfirmLogout(false)}
              style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(3px)' }}
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              style={{
                position: 'relative', zIndex: 1, width: '100%', maxWidth: 340,
                background: 'var(--bg-raised, #fff)', border: '1px solid var(--border)',
                borderRadius: 16, padding: '1.25rem', boxShadow: '0 20px 45px rgba(0,0,0,0.2)',
                textAlign: 'center',
              }}
            >
              <h3 style={{ margin: '0 0 0.4rem', fontSize: '1.05rem', fontWeight: 700 }}>Log out?</h3>
              <p style={{ margin: '0 0 1.1rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                You will need to sign in again to access the Owner portal.
              </p>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button type="button" className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => setConfirmLogout(false)}>
                  Cancel
                </button>
                <button type="button" className="btn btn-sm" style={{ flex: 1, background: '#dc2626', color: '#fff', border: 'none', fontWeight: 700 }} onClick={handleLogout}>
                  Log out
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
