import VoiceAgent from '@/components/VoiceAgent';
import { Truck } from 'lucide-react';
import { Suspense } from 'react';
import Loader from '@/components/ui/Loader';
import AnimatedLogo from '@/components/ui/AnimatedLogo';
import { Outlet, NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuthStore } from '@/stores';
import { authApi } from '@/lib';
import {
  ClipboardCheck, BookOpen,
  LogOut, Menu, ChevronDown, KeyRound,
  Users, CalendarCheck2, LayoutGrid,
} from 'lucide-react';
import { useState, useEffect } from 'react';
import { MobileBottomNav } from '@/components/ui';

const NAV_ITEMS = [
  { to: '/staff/delivery', icon: Truck, label: 'Deliver' },
  {
    to: '/staff/customers',
    icon: BookOpen,
    label: 'Customer Accounts',
    children: undefined as undefined | any[],
  },
  { to: '/staff/attendance', icon: ClipboardCheck, label: 'Attendance' },
];

export default function StaffLayout() {
  const { user, logout, updateUser } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(true);
  const [confirmLogout, setConfirmLogout] = useState(false);

  useEffect(() => {
    document.body.dataset.portal = 'staff';
    return () => { delete document.body.dataset.portal; };
  }, []);

  // Keep assigned modules (Hotels / Shops) synced with latest owner settings
  useEffect(() => {
    authApi.me().then((r) => {
      if (Array.isArray(r.data?.permissions)) {
        updateUser({ permissions: r.data.permissions });
      }
    }).catch(() => {});
  }, [updateUser]);

  const Sidebar = ({ isMobile }: { isMobile?: boolean }) => (
    <aside className={`sidebar ${isMobile ? 'mobile-sidebar' : ''}`} style={{ borderRight: '1px solid var(--border)' }}>
        {/* Brand Logo */}
        <div className="sidebar-logo" style={{ padding: '0.75rem 1rem 1rem', display: 'flex', alignItems: 'center' }}>
          <AnimatedLogo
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
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <Icon size={16} strokeWidth={2} />
              {item.label}
            </NavLink>
          );
        })}

        <div style={{ marginTop: 'auto', paddingTop: '1rem', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
          <NavLink
            to="/change-password"
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <KeyRound size={16} />
            Change Password
          </NavLink>
          <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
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
    { id: 'nav-deliver', label: 'Deliver', icon: Truck, to: '/staff/delivery' },
    {
      id: 'customers',
      label: 'Customers',
      icon: Users,
      to: '/staff/customers',
    },
    {
      id: 'attendance',
      label: 'Attendance',
      icon: CalendarCheck2,
      to: '/staff/attendance',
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
              <AnimatedLogo
                style={{ height: 26, width: 'auto', objectFit: 'contain' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: '0.45rem',
              padding: '0.35rem 0.65rem', borderRadius: 8,
              background: 'var(--bg-overlay)', border: '1px solid var(--border)',
            }}>
              <div style={{
                width: 26, height: 26, borderRadius: '50%',
                background: 'var(--staff-accent-raw)', color: '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '0.68rem', fontWeight: 700, flexShrink: 0,
              }}>
                {user?.firstName?.[0]}{user?.lastName?.[0]}
              </div>
              <span className="desktop-only" style={{ fontSize: '0.825rem', fontWeight: 600 }}>{user?.firstName}</span>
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
            style={{ width: '100%', minWidth: 0, maxWidth: '100%', flex: 1, display: 'flex', flexDirection: 'column' }}
          >
            <Suspense fallback={<Loader />}><Outlet /></Suspense>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Persistent App-Wide Voice Assistant */}
      <VoiceAgent />

      {/* Mobile Bottom Navigation with Hover */}
      <MobileBottomNav items={mobileNavItems} portal="staff" />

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
                You will need to sign in again to access the Staff portal.
              </p>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button type="button" className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => setConfirmLogout(false)}>
                  Cancel
                </button>
                <button type="button" className="btn btn-sm" style={{ flex: 1, background: '#dc2626', color: '#fff', border: 'none', fontWeight: 700 }} onClick={() => { setConfirmLogout(false); logout(); navigate('/login'); }}>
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
