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
  Settings, LogOut, Menu, X, Bell,
  Building2, UserCircle, Zap,
  CalendarCheck2, LayoutGrid,
} from 'lucide-react';
import { MobileBottomNav, NotificationBellButton, ScreenPopups } from '@/components/ui';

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

  useEffect(() => {
    document.body.dataset.portal = 'owner';
    return () => { delete document.body.dataset.portal; };
  }, []);


  const handleLogout = async () => {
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

      {/* Settings at bottom */}
      <div style={{ marginTop: 'auto', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
        <NavLink to="/owner/settings" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Settings size={16} />
          Settings
        </NavLink>
        <button className="nav-item" onClick={handleLogout} style={{ color: 'var(--error)' }}>
          <LogOut size={16} />
          Logout
        </button>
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
      {/* Floating On-Screen Popups */}
      <ScreenPopups />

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
            {/* On-Screen Notifications Bell */}
            <NotificationBellButton />

            {/* Account: direct buttons, no menu */}
            <button className="btn btn-outline" aria-label="Settings" onClick={() => navigate('/owner/settings')}><UserCircle size={16} /><span className="desktop-only">{user?.firstName}</span></button>
            <button className="btn btn-outline" aria-label="Log out" onClick={handleLogout}><LogOut size={16} /></button>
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

      {/* Mobile Bottom Navigation with Hover */}
      <MobileBottomNav items={mobileNavItems} portal="owner" />
    </div>
  );
}
