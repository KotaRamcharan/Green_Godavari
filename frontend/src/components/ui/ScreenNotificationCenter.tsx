import React, { useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell, X, CheckCircle2, AlertCircle, Info, AlertTriangle,
  CheckCheck, Trash2, Sparkles, Volume2, VolumeX,
} from 'lucide-react';
import { useNotificationStore, NotificationType } from '@/stores';

// Color map for notification types
const TYPE_CONFIG: Record<
  NotificationType,
  { icon: any; bg: string; border: string; text: string; badgeBg: string }
> = {
  success: {
    icon: CheckCircle2,
    bg: '#F0FDF4',
    border: '#86EFAC',
    text: '#15803D',
    badgeBg: '#DCFCE7',
  },
  info: {
    icon: Info,
    bg: '#F0FDF4',
    border: '#A7F3D0',
    text: '#047857',
    badgeBg: '#D1FAE5',
  },
  warning: {
    icon: AlertTriangle,
    bg: '#FFFBEB',
    border: '#FDE68A',
    text: '#B45309',
    badgeBg: '#FEF3C7',
  },
  error: {
    icon: AlertCircle,
    bg: '#FEF2F2',
    border: '#FECACA',
    text: '#B91C1C',
    badgeBg: '#FEE2E2',
  },
};

/**
 * Floating On-Screen Popups (Toasts) that pop directly to the screen
 */
export const ScreenPopups: React.FC = () => {
  const { popups, dismissPopup } = useNotificationStore();

  return (
    <div
      style={{
        position: 'fixed',
        top: '1rem',
        right: '1rem',
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.625rem',
        maxWidth: 'calc(100vw - 2rem)',
        width: 380,
        pointerEvents: 'none',
      }}
    >
      <AnimatePresence>
        {popups.map((popup) => {
          const cfg = TYPE_CONFIG[popup.type] || TYPE_CONFIG.info;
          const Icon = cfg.icon;

          return (
            <motion.div
              key={popup.id}
              initial={{ opacity: 0, y: -20, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9, y: -10, transition: { duration: 0.18 } }}
              transition={{ type: 'spring', damping: 25, stiffness: 350 }}
              style={{
                pointerEvents: 'auto',
                background: '#FFFFFF',
                borderRadius: 12,
                padding: '0.875rem 1rem',
                border: `1.5px solid ${cfg.border}`,
                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.08)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.75rem',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              {/* Type indicator bar */}
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: 4,
                  background: cfg.text,
                }}
              />

              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: cfg.badgeBg,
                  color: cfg.text,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Icon size={18} strokeWidth={2.4} />
              </div>

              <div style={{ flex: 1, minWidth: 0, paddingRight: '0.5rem' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 2,
                  }}
                >
                  <h4
                    style={{
                      margin: 0,
                      fontSize: '0.875rem',
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      lineHeight: 1.2,
                    }}
                  >
                    {popup.title}
                  </h4>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      color: 'var(--text-muted)',
                      fontWeight: 500,
                    }}
                  >
                    {popup.timestamp}
                  </span>
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: '0.8rem',
                    color: 'var(--text-secondary)',
                    lineHeight: 1.35,
                    wordBreak: 'break-word',
                  }}
                >
                  {popup.message}
                </p>
              </div>

              <button
                onClick={() => dismissPopup(popup.id)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: 2,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 4,
                  flexShrink: 0,
                }}
                title="Dismiss"
              >
                <X size={15} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};

/**
 * On-Screen Notification Bell Dropdown Button & Popover
 */
export const NotificationBellButton: React.FC = () => {
  const {
    notifications,
    isBellOpen,
    toggleBell,
    markAllAsRead,
    clearAll,
    triggerScreenPopup,
    preferences,
    updatePreferences,
  } = useNotificationStore();

  const containerRef = useRef<HTMLDivElement>(null);
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  // Close when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        toggleBell(false);
      }
    }
    if (isBellOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isBellOpen, toggleBell]);

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      {/* Bell Trigger Button */}
      <button
        onClick={() => toggleBell()}
        className="btn-icon btn-ghost"
        style={{
          position: 'relative',
          background: isBellOpen ? 'var(--bg-overlay)' : 'transparent',
          borderRadius: 8,
        }}
        title="On-Screen Notifications"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: 2,
              right: 2,
              minWidth: 16,
              height: 16,
              borderRadius: 8,
              background: '#EF4444',
              color: '#FFFFFF',
              fontSize: '0.625rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 3px',
              border: '2px solid #FFFFFF',
              lineHeight: 1,
            }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown Panel */}
      <AnimatePresence>
        {isBellOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.16 }}
            style={{
              position: 'absolute',
              top: 'calc(100% + 8px)',
              right: 0,
              width: 360,
              maxWidth: 'calc(100vw - 2rem)',
              background: '#FFFFFF',
              borderRadius: 14,
              border: '1px solid var(--border)',
              boxShadow: '0 20px 40px -10px rgba(0,0,0,0.18), 0 8px 16px -6px rgba(0,0,0,0.1)',
              zIndex: 1000,
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {/* Header */}
            <div
              style={{
                padding: '0.875rem 1rem',
                borderBottom: '1px solid var(--border)',
                background: 'var(--bg-overlay, #FAFAFA)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Bell size={16} color="var(--accent)" />
                <span style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Screen Notifications
                </span>
                {unreadCount > 0 && (
                  <span
                    style={{
                      fontSize: '0.7rem',
                      background: 'rgba(62,120,29,0.12)',
                      color: 'var(--accent)',
                      padding: '1px 6px',
                      borderRadius: 10,
                      fontWeight: 600,
                    }}
                  >
                    {unreadCount} new
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <button
                  onClick={() => updatePreferences({ soundEnabled: !preferences.soundEnabled })}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: preferences.soundEnabled ? 'var(--accent)' : 'var(--text-muted)',
                    padding: 4,
                    display: 'flex',
                    alignItems: 'center',
                  }}
                  title={preferences.soundEnabled ? 'Chime sound enabled' : 'Chime sound muted'}
                >
                  {preferences.soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                </button>

                {unreadCount > 0 && (
                  <button
                    onClick={markAllAsRead}
                    style={{
                      background: 'none',
                      border: 'none',
                      fontSize: '0.75rem',
                      color: 'var(--accent)',
                      cursor: 'pointer',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 3,
                    }}
                    title="Mark all as read"
                  >
                    <CheckCheck size={13} />
                    Read
                  </button>
                )}

                {notifications.length > 0 && (
                  <button
                    onClick={clearAll}
                    style={{
                      background: 'none',
                      border: 'none',
                      fontSize: '0.75rem',
                      color: '#EF4444',
                      cursor: 'pointer',
                      padding: 4,
                      display: 'flex',
                      alignItems: 'center',
                    }}
                    title="Clear all notifications"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* List */}
            <div
              style={{
                maxHeight: 340,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {notifications.length === 0 ? (
                <div
                  style={{
                    padding: '2.5rem 1.5rem',
                    textAlign: 'center',
                    color: 'var(--text-muted)',
                  }}
                >
                  <Bell size={28} strokeWidth={1.5} style={{ opacity: 0.35, marginBottom: '0.5rem' }} />
                  <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: 600 }}>No Notifications</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.75rem' }}>
                    Alerts and reminders will pop up directly on your screen.
                  </p>
                </div>
              ) : (
                notifications.map((n) => {
                  const cfg = TYPE_CONFIG[n.type] || TYPE_CONFIG.info;
                  const Icon = cfg.icon;

                  return (
                    <div
                      key={n.id}
                      style={{
                        padding: '0.75rem 1rem',
                        borderBottom: '1px solid var(--border-light, #F3F4F6)',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '0.75rem',
                        background: n.isRead ? '#FFFFFF' : 'rgba(62, 120, 29, 0.04)',
                        transition: 'background 0.15s ease',
                      }}
                    >
                      <div
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: '50%',
                          background: cfg.badgeBg,
                          color: cfg.text,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          marginTop: 2,
                        }}
                      >
                        <Icon size={14} strokeWidth={2.4} />
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginBottom: 2,
                          }}
                        >
                          <span
                            style={{
                              fontSize: '0.8125rem',
                              fontWeight: n.isRead ? 600 : 700,
                              color: 'var(--text-primary)',
                            }}
                          >
                            {n.title}
                          </span>
                          <span style={{ fontSize: '0.675rem', color: 'var(--text-muted)' }}>
                            {n.timestamp}
                          </span>
                        </div>
                        <p
                          style={{
                            margin: 0,
                            fontSize: '0.75rem',
                            color: 'var(--text-secondary)',
                            lineHeight: 1.35,
                          }}
                        >
                          {n.message}
                        </p>
                      </div>

                      {!n.isRead && (
                        <div
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            background: 'var(--accent)',
                            flexShrink: 0,
                            marginTop: 6,
                          }}
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Quick Action */}
            <div
              style={{
                padding: '0.625rem 1rem',
                borderTop: '1px solid var(--border)',
                background: 'var(--bg-overlay, #FAFAFA)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <button
                onClick={() =>
                  triggerScreenPopup({
                    title: 'Test Screen Pop-up',
                    message: 'On-screen alert popped up successfully without SMS or Twilio!',
                    type: 'success',
                  })
                }
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--accent)',
                  cursor: 'pointer',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: 0,
                }}
              >
                <Sparkles size={13} />
                Test Pop-up
              </button>

              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                Screen Popups Only
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
