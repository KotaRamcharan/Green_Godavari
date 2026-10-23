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
  const activeBg = portal === 'staff' ? 'rgba(46, 125, 50, 0.12)' : 'rgba(62, 120, 29, 0.12)';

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
            <div
              className="mobile-nav-item-content"
              onMouseEnter={() => setHoveredId(item.id)}
              onMouseLeave={() => setHoveredId(null)}
              onTouchStart={() => setHoveredId(item.id)}
              onTouchEnd={() => setTimeout(() => setHoveredId(null), 1200)}
            >
              {/* Floating Tooltip Tag on Hover */}
              <div
                className={cn('mobile-nav-tooltip', isHovered && 'visible')}
              >
                <span>{item.label}</span>
                <div className="mobile-nav-tooltip-arrow" />
              </div>

              {/* Background Hover / Active Pill */}
              <motion.div
                className="mobile-nav-pill"
                animate={{
                  opacity: isActive ? 1 : isHovered ? 0.8 : 0,
                  scale: isHovered ? 1.05 : 1,
                  backgroundColor: isActive ? activeBg : 'var(--bg-overlay, #F2F6F0)',
                }}
                transition={{ duration: 0.18 }}
              />

              {/* Active Top Glow Bar */}
              {isActive && (
                <motion.div
                  layoutId={`active-bar-${portal}`}
                  className="mobile-nav-indicator"
                  style={{ backgroundColor: activeColor }}
                  transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                />
              )}

              {/* Icon Container with Hover Bounce and Scale */}
              <motion.div
                className="mobile-nav-icon-wrap"
                animate={{
                  y: isHovered ? -3 : 0,
                  scale: isHovered ? 1.15 : isActive ? 1.08 : 1,
                }}
                transition={{ type: 'spring', stiffness: 400, damping: 22 }}
                style={{
                  color: isActive ? activeColor : isHovered ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <Icon size={22} strokeWidth={isActive ? 2.3 : 1.9} />
                {item.badge !== undefined && (
                  <span className="mobile-nav-badge">
                    {item.badge}
                  </span>
                )}
              </motion.div>
            </div>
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
