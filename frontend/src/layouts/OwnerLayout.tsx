import { Suspense } from 'react';
import Loader from '@/components/ui/Loader';
import AnimatedLogo from '@/components/ui/AnimatedLogo';
import { Outlet, NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useState, useEffect } from 'react';
import { useAuthStore } from '@/stores';
import {
  LayoutDashboard, Users, ClipboardCheck, BookOpen,
  Package, CreditCard,
  Settings, LogOut, Menu, X, Bell, ChevronDown,
  Building2, UserCircle, Zap, Hotel, ShoppingBag,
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
        label: 'Customer Accounts',
        children: [
          { to: '/owner/ledger',                icon: BookOpen,    label: 'All Accounts' },
          { to: '/owner/ledger?category=HOTELS', icon: Hotel,       label: 'Hotels' },
          { to: '/owner/ledger?category=SHOP',   icon: ShoppingBag, label: 'Shops' },
        ],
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
  const [ledgerOpen, setLedgerOpen] = useState(true);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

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
            if (item.children) {
              const isParentActive = location.pathname.startsWith(item.to);
              return (
                <div key={item.label} style={{ marginBottom: 2 }}>
                  <div
                    onClick={() => {
                      setLedgerOpen(!ledgerOpen);
                      navigate(item.to);
                    }}
                    className="nav-item"
                    style={{
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      userSelect: 'none',
                      background: 'transparent',
                      color: isParentActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                      fontWeight: 600,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                      <Icon size={16} strokeWidth={isParentActive ? 2.2 : 1.8} style={{ color: isParentActive ? 'var(--accent)' : 'inherit' }} />
                      <span>{item.label}</span>
                    </div>
                    <ChevronDown
                      size={14}
                      style={{
                        transform: ledgerOpen ? 'rotate(0deg)' : 'rotate(-90deg)',
                        transition: 'transform 0.2s ease',
                        opacity: 0.7,
                      }}
                    />
                  </div>

                  <AnimatePresence initial={false}>
                    {ledgerOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        style={{
                          overflow: 'hidden',
                          paddingLeft: '0.75rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '2px',
                          marginTop: '2px',
                          marginBottom: '4px',
                        }}
                      >
                        {item.children.map((sub: any) => {
                          const SubIcon = sub.icon;
                          const isSubActive =
                            location.pathname === '/owner/ledger' &&
                            (sub.to === '/owner/ledger'
                              ? !location.search
                              : location.search === sub.to.slice(sub.to.indexOf('?')));

                          return (
                            <Link
                              key={sub.to}
                              to={sub.to}
                              onClick={() => setSidebarOpen(false)}
                              className={`sub-nav-item ${isSubActive ? 'active-subitem' : ''}`}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                                <SubIcon
                                  size={15}
                                  strokeWidth={isSubActive ? 2.2 : 1.7}
                                />
                                <span>{sub.label}</span>
                              </div>
                              {isSubActive && (
                                <div
                                  style={{
                                    width: 6,
                                    height: 6,
                                    borderRadius: '50%',
                                    background: 'var(--accent)',
                                    boxShadow: '0 0 0 2px var(--accent-glow)',
                                  }}
                                />
                              )}
                            </Link>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            }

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

            {/* User menu */}
            <div style={{ position: 'relative' }}>
              <button
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.45rem',
                  padding: '0.35rem 0.65rem', borderRadius: 8,
                  background: 'var(--bg-overlay)', border: '1px solid var(--border)',
                  cursor: 'pointer', color: 'var(--text-primary)', fontSize: '0.85rem', fontWeight: 500,
                }}
              >
                <div style={{
                  width: 26, height: 26, borderRadius: '50%',
                  background: 'var(--accent)', color: '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '0.68rem', fontWeight: 700, flexShrink: 0,
                }}>
                  {user?.firstName?.[0]}{user?.lastName?.[0]}
                </div>
                <span className="desktop-only" style={{ fontSize: '0.825rem' }}>{user?.firstName}</span>
                <ChevronDown size={13} style={{ opacity: 0.6 }} />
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
                      background: '#FFFFFF', border: '1px solid var(--border)',
                      boxShadow: 'var(--shadow-lg)', padding: '0.5rem',
                      zIndex: 200,
                    }}
                  >
                    <div style={{ padding: '0.5rem 0.75rem 0.75rem', borderBottom: '1px solid var(--border)' }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{user?.firstName} {user?.lastName}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{user?.businessName || 'Business Owner'}</div>
                    </div>
                    <button className="nav-item" onClick={() => { navigate('/owner/settings'); setUserMenuOpen(false); }}>
                      <UserCircle size={15} /> Profile
                    </button>
                    <button className="nav-item" style={{ color: 'var(--error)' }} onClick={handleLogout}>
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
