import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';

export interface MobileNavItem {
  id: string;
  label: string;
  icon: LucideIcon | React.ComponentType<any>;
  to?: string;
  onClick?: () => void;
  badge?: number | string;
  exact?: boolean;
}

export interface MobileBottomNavProps {
  items: MobileNavItem[];
  portal?: 'owner' | 'staff';
  className?: string;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  items,
  portal = 'owner',
  className,
}) => {
  const location = useLocation();
  const isStaff = portal === 'staff';
  const activeColor = isStaff ? 'var(--staff-accent-raw)' : 'var(--accent)';
  const capsuleBg = isStaff
    ? 'linear-gradient(135deg, rgba(30, 107, 82, 0.14) 0%, rgba(30, 107, 82, 0.06) 100%)'
    : 'linear-gradient(135deg, rgba(73, 117, 29, 0.14) 0%, rgba(73, 117, 29, 0.06) 100%)';
  const capsuleBorder = isStaff
    ? '1px solid rgba(30, 107, 82, 0.24)'
    : '1px solid rgba(73, 117, 29, 0.24)';

  return (
    <nav
      role="navigation"
      aria-label="Mobile Navigation Bar"
      className={cn('mobile-bottom-nav', className)}
    >
      <div className={cn('mobile-bottom-nav-inner', isStaff && 'staff')}>
        {items.map((item) => {
          const Icon = item.icon;
          const currentUrl = location.pathname + location.search;
          const isActive = item.to
            ? item.to.includes('?')
              ? currentUrl === item.to
              : item.exact
              ? location.pathname === item.to
              : location.pathname.startsWith(item.to) && (!location.search || !item.to.includes('?'))
            : false;

          const buttonContent = (
            <motion.div className="mobile-nav-item-content" whileTap={{ scale: 0.88 }}>
              {isActive && (
                <motion.div
                  layoutId={`mobile-nav-capsule-${portal}`}
                  className="mobile-nav-capsule"
                  style={{
                    background: capsuleBg,
                    border: capsuleBorder,
                  }}
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                />
              )}

              <motion.div
                className="mobile-nav-icon-wrap"
                animate={{
                  scale: isActive ? 1.06 : 1,
                  y: isActive ? -0.5 : 0,
                }}
                transition={{ type: 'spring', stiffness: 440, damping: 24 }}
                style={{
                  color: isActive ? activeColor : 'var(--text-muted, #6B7280)',
                }}
              >
                <Icon size={20} strokeWidth={isActive ? 2.35 : 1.8} />
                {item.badge !== undefined && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="mobile-nav-badge"
                  >
                    {item.badge}
                  </motion.span>
                )}
              </motion.div>

              <span
                className="mobile-nav-label"
                style={{
                  color: isActive ? activeColor : 'var(--text-muted, #6B7280)',
                  fontWeight: isActive ? 700 : 500,
                }}
              >
                {item.label}
              </span>
            </motion.div>
          );

          if (item.to) {
            return (
              <NavLink
                key={item.id}
                to={item.to}
                className={({ isActive: navActive }) =>
                  cn('mobile-nav-btn', navActive && 'active')
                }
                title={item.label}
                aria-label={item.label}
              >
                {buttonContent}
              </NavLink>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="mobile-nav-btn"
              title={item.label}
              aria-label={item.label}
            >
              {buttonContent}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
