import { Outlet, NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuthStore } from '@/stores';
import {
  ClipboardCheck, BookOpen,
  LogOut, Menu, ChevronDown, Hotel, ShoppingBag,
} from 'lucide-react';
import { useState } from 'react';
import { MobileBottomNav, NotificationBellButton, ScreenPopups } from '@/components/ui';

const NAV_ITEMS = [
  {
    to: '/staff/customers',
    icon: BookOpen,
    label: 'Customer Accounts',
    children: [
      { to: '/staff/customers',                icon: BookOpen,    label: 'All Accounts' },
      { to: '/staff/customers?category=HOTELS', icon: Hotel,       label: 'Hotels' },
      { to: '/staff/customers?category=SHOP',   icon: ShoppingBag, label: 'Shops' },
    ],
  },
  { to: '/staff/attendance', icon: ClipboardCheck, label: 'Attendance' },
];

export default function StaffLayout() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(true);

  const Sidebar = ({ isMobile }: { isMobile?: boolean }) => (
    <aside className={`sidebar ${isMobile ? 'mobile-sidebar' : ''}`} style={{ borderRight: '1px solid var(--border)' }}>
        {/* Brand Logo */}
        <div className="sidebar-logo" style={{ padding: '0.75rem 1rem 1rem', display: 'flex', alignItems: 'center' }}>
          <img
            src="/green_godavari_transparent.png"
            alt="Green Godavari"
            style={{ height: 38, width: 'auto', maxWidth: '100%', objectFit: 'contain' }}
          />
        </div>

        {/* User info */}
        <div style={{
          margin: '0 0.5rem 1.25rem', padding: '0.625rem 0.75rem',
          borderRadius: 10, background: 'var(--bg-overlay)',
          border: '1px solid var(--border)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            <div style={{
              width: 34, height: 34, borderRadius: '50%',
              background: 'var(--accent)', color: '#fff',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontWeight: 700, fontSize: '0.8rem', flexShrink: 0,
            }}>
              {user?.firstName?.[0]}{user?.lastName?.[0]}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: '0.85rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--text-primary)' }}>
                {user?.firstName} {user?.lastName}
              </div>
            </div>
          </div>
        </div>

        {/* Nav items */}
        {NAV_ITEMS.map((item: any) => {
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
                    <Icon size={16} strokeWidth={isParentActive ? 2.2 : 1.8} style={{ color: isParentActive ? '#2E7D32' : 'inherit' }} />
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
                          location.pathname === '/staff/customers' &&
                          (sub.to === '/staff/customers'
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
                                  background: '#2E7D32',
                                  boxShadow: '0 0 0 2px rgba(46,125,50,0.25)',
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
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              style={({ isActive }) => isActive ? {
                background: 'rgba(62,120,29,0.09)',
                color: '#2C5814',
              } : {}}
            >
              <Icon size={16} strokeWidth={2} />
              {item.label}
            </NavLink>
          );
        })}

        <div style={{ marginTop: 'auto', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
          <button className="nav-item" onClick={() => { logout(); navigate('/login'); }}
            style={{ color: '#DC2626' }}>
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </aside>
  );

  const mobileNavItems = [
    {
      id: 'customers',
      label: 'Accounts',
      icon: BookOpen,
      to: '/staff/customers',
    },
    {
      id: 'hotels',
      label: 'Hotels',
      icon: Hotel,
      to: '/staff/customers?category=HOTELS',
    },
    {
      id: 'shops',
      label: 'Shops',
      icon: ShoppingBag,
      to: '/staff/customers?category=SHOP',
    },
    {
      id: 'attendance',
      label: 'Attendance',
      icon: ClipboardCheck,
      to: '/staff/attendance',
    },
    {
      id: 'menu',
      label: 'Menu',
      icon: Menu,
      onClick: () => setSidebarOpen(true),
    },
  ];

  return (
    <div className="page-layout">
      {/* Floating On-Screen Popups */}
      <ScreenPopups />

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

      <div className="main-content">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            <button className="btn-icon btn-ghost mobile-only" onClick={() => setSidebarOpen(!sidebarOpen)} id="mobile-menu-btn" title="Open Menu">
              <Menu size={18} />
            </button>
            <div className="mobile-only" style={{ alignItems: 'center' }}>
              <img
                src="/green_godavari_transparent.png"
                alt="Green Godavari"
                style={{ height: 26, width: 'auto', objectFit: 'contain' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            {/* On-Screen Notifications Bell */}
            <NotificationBellButton />
            <div style={{
              display: 'flex', alignItems: 'center', gap: '0.45rem',
              padding: '0.35rem 0.65rem', borderRadius: 8,
              background: 'var(--bg-overlay)', border: '1px solid var(--border)',
            }}>
              <div style={{
                width: 26, height: 26, borderRadius: '50%',
                background: 'var(--staff-accent-raw, #2E7D32)', color: '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '0.68rem', fontWeight: 700, flexShrink: 0,
              }}>
                {user?.firstName?.[0]}{user?.lastName?.[0]}
              </div>
              <span className="desktop-only" style={{ fontSize: '0.825rem', fontWeight: 600 }}>{user?.firstName}</span>
            </div>

            <button
              onClick={() => { logout(); navigate('/login'); }}
              className="btn btn-ghost btn-sm"
              style={{ color: '#DC2626', gap: '0.35rem', padding: '0.35rem 0.65rem' }}
              title="Logout"
            >
              <LogOut size={15} />
              <span className="desktop-only">Logout</span>
            </button>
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

      {/* Mobile Bottom Navigation with Hover */}
      <MobileBottomNav items={mobileNavItems} portal="staff" />
    </div>
  );
}
