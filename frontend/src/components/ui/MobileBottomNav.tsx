import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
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
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const activeColor = portal === 'staff' ? 'var(--staff-accent-raw, #2E7D32)' : 'var(--accent, #3E781D)';

  return (
    <nav
      role="navigation"
      aria-label="Mobile Navigation Bar"
      className={cn('mobile-bottom-nav', className)}
    >
      <div className="mobile-bottom-nav-inner">
        {items.map((item) => {
          const Icon = item.icon;
          const isHovered = hoveredId === item.id;
          const currentUrl = location.pathname + location.search;
          const isActive = item.to
            ? item.to.includes('?')
              ? currentUrl === item.to
              : item.exact
              ? location.pathname === item.to
              : location.pathname.startsWith(item.to) && (!location.search || !item.to.includes('?'))
            : false;

          const buttonContent = (
            <motion.div
              className="mobile-nav-item-content"
              whileTap={{ scale: 0.84 }}
              onMouseEnter={() => setHoveredId(item.id)}
              onMouseLeave={() => setHoveredId(null)}
              onTouchStart={() => setHoveredId(item.id)}
              onTouchEnd={() => setTimeout(() => setHoveredId(null), 800)}
            >
              {/* Animated Floating Active Capsule */}
              {isActive && (
                <motion.div
                  layoutId={`mobile-nav-capsule-${portal}`}
                  className="mobile-nav-capsule"
                  style={{
                    background: portal === 'staff'
                      ? 'linear-gradient(135deg, rgba(46, 125, 50, 0.14) 0%, rgba(46, 125, 50, 0.05) 100%)'
                      : 'linear-gradient(135deg, rgba(62, 120, 29, 0.14) 0%, rgba(62, 120, 29, 0.05) 100%)',
                    border: portal === 'staff'
                      ? '1px solid rgba(46, 125, 50, 0.22)'
                      : '1px solid rgba(62, 120, 29, 0.22)',
                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
                  }}
                  transition={{ type: 'spring', stiffness: 480, damping: 32 }}
                />
              )}

              {/* Active Bottom Glow Pill */}
              {isActive && (
                <motion.div
                  layoutId={`mobile-nav-dot-${portal}`}
                  className="mobile-nav-dot"
                  style={{
                    backgroundColor: activeColor,
                    boxShadow: portal === 'staff'
                      ? '0 1px 6px rgba(46, 125, 50, 0.5)'
                      : '0 1px 6px rgba(62, 120, 29, 0.5)',
                  }}
                  transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                />
              )}

              {/* Icon Container with Spring Animation */}
              <motion.div
                className="mobile-nav-icon-wrap"
                animate={{
                  scale: isActive ? [0.92, 1.15, 1.05] : isHovered ? 1.08 : 1,
                  y: isActive ? -1 : 0,
                }}
                transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                style={{
                  color: isActive ? activeColor : 'var(--text-muted, #6B7280)',
                  filter: isActive
                    ? (portal === 'staff'
                        ? 'drop-shadow(0 2px 6px rgba(46, 125, 50, 0.32))'
                        : 'drop-shadow(0 2px 6px rgba(62, 120, 29, 0.32))')
                    : 'none',
                }}
              >
                <Icon size={21} strokeWidth={isActive ? 2.35 : 1.85} />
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

              {/* Micro-Label with State Transition */}
              <span
                className="mobile-nav-label"
                style={{
                  color: isActive ? activeColor : 'var(--text-muted, #717D6E)',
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
