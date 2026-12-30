import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Loader2, ShieldAlert, type LucideIcon } from 'lucide-react';
import { useScrollLock } from '@/lib';

export interface DangerConfirmModalProps {
  isOpen: boolean;
  eyebrow?: string;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  loadingLabel?: string;
  cancelLabel?: string;
  isLoading?: boolean;
  error?: string;
  icon?: LucideIcon;
  pulse?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Single shared obsidian-crimson confirmation dialog used across all destructive
 * or session-ending actions (Logout, Delete Entry, Delete Customer, Delete Staff).
 */
export function DangerConfirmModal({
  isOpen,
  eyebrow,
  title,
  description,
  confirmLabel,
  loadingLabel = 'Working...',
  cancelLabel = 'Cancel',
  isLoading = false,
  error,
  icon: Icon = AlertTriangle,
  pulse = false,
  onCancel,
  onConfirm,
}: DangerConfirmModalProps) {
  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isLoading, onCancel]);

  const ConfirmIcon = Icon === ShieldAlert ? undefined : Icon;

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 720,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.25rem',
          }}
        >
          {/* Blurred dark backdrop with subtle crimson vignette */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => !isLoading && onCancel()}
            style={{
              position: 'fixed',
              inset: 0,
              background:
                'radial-gradient(circle at 50% 42%, rgba(185, 28, 28, 0.22), rgba(9, 6, 8, 0.78) 65%)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
            }}
          />

          {/* Obsidian-crimson danger card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 10 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative',
              zIndex: 1,
              width: '100%',
              maxWidth: 370,
              overflow: 'hidden',
              borderRadius: 24,
              background: 'linear-gradient(165deg, #1E1013 0%, #11090B 60%, #0D0708 100%)',
              border: '1px solid rgba(239, 68, 68, 0.36)',
              boxShadow:
                '0 30px 75px rgba(0, 0, 0, 0.65), 0 0 42px rgba(220, 38, 38, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
              padding: '1.8rem 1.45rem 1.45rem',
              textAlign: 'center',
            }}
          >
            {/* Top crimson laser highlight */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: '14%',
                right: '14%',
                height: 2,
                background:
                  'linear-gradient(90deg, transparent, #EF4444, #FCA5A5, #EF4444, transparent)',
                boxShadow: '0 0 16px rgba(239, 68, 68, 0.9)',
              }}
            />

            {/* Soft internal top glow */}
            <div
              style={{
                position: 'absolute',
                top: -64,
                left: '50%',
                transform: 'translateX(-50%)',
                width: 220,
                height: 140,
                borderRadius: '50%',
                background: 'radial-gradient(circle, rgba(239, 68, 68, 0.28), transparent 70%)',
                pointerEvents: 'none',
              }}
            />

            {/* Icon Emblem */}
            <div
              style={{
                position: 'relative',
                width: 62,
                height: 62,
                margin: '0 auto 0.95rem',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              {pulse && (
                <motion.span
                  animate={{ scale: [1, 1.24, 1], opacity: [0.55, 0, 0.55] }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: '50%',
                    border: '1.5px solid rgba(239, 68, 68, 0.65)',
                  }}
                />
              )}
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: '50%',
                  display: 'grid',
                  placeItems: 'center',
                  background:
                    'linear-gradient(145deg, rgba(239, 68, 68, 0.24), rgba(127, 29, 29, 0.35))',
                  border: '1px solid rgba(248, 113, 113, 0.45)',
                  boxShadow:
                    '0 0 24px rgba(239, 68, 68, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
                  color: '#FCA5A5',
                }}
              >
                <Icon size={25} strokeWidth={2.2} />
              </div>
            </div>

            {eyebrow && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '3px 10px',
                  borderRadius: 99,
                  marginBottom: '0.55rem',
                  background: 'rgba(239, 68, 68, 0.14)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  color: '#F87171',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: '#EF4444',
                    boxShadow: '0 0 8px #EF4444',
                  }}
                />
                {eyebrow}
              </div>
            )}

            <h3
              style={{
                margin: '0 0 0.45rem',
                fontFamily: 'var(--font-display)',
                fontSize: '1.3rem',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                color: '#FFFFFF',
              }}
            >
              {title}
            </h3>

            <p
              style={{
                margin: '0 0 1.25rem',
                fontSize: '0.83rem',
                lineHeight: 1.55,
                color: 'rgba(241, 232, 234, 0.74)',
              }}
            >
              {description}
            </p>

            {error && (
              <div
                style={{
                  marginBottom: '0.95rem',
                  padding: '0.48rem 0.75rem',
                  borderRadius: 10,
                  background: 'rgba(239, 68, 68, 0.16)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  color: '#FCA5A5',
                  fontSize: '0.76rem',
                }}
              >
                {error}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
              <motion.button
                type="button"
                disabled={isLoading}
                whileHover={isLoading ? undefined : { backgroundColor: 'rgba(255, 255, 255, 0.11)' }}
                whileTap={isLoading ? undefined : { scale: 0.96 }}
                onClick={onCancel}
                style={{
                  height: 45,
                  borderRadius: 99,
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  background: 'rgba(255, 255, 255, 0.06)',
                  color: 'rgba(255, 255, 255, 0.9)',
                  fontFamily: 'inherit',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: isLoading ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {cancelLabel}
              </motion.button>

              <motion.button
                type="button"
                disabled={isLoading}
                whileHover={
                  isLoading
                    ? undefined
                    : { filter: 'brightness(1.1)', boxShadow: '0 10px 28px rgba(239, 68, 68, 0.58)' }
                }
                whileTap={isLoading ? undefined : { scale: 0.96 }}
                onClick={onConfirm}
                style={{
                  height: 45,
                  borderRadius: 99,
                  border: '1px solid rgba(252, 165, 165, 0.35)',
                  background: 'linear-gradient(135deg, #EF4444 0%, #DC2626 52%, #991B1B 100%)',
                  boxShadow: '0 8px 24px rgba(220, 38, 38, 0.45)',
                  color: '#FFFFFF',
                  fontFamily: 'inherit',
                  fontSize: '0.85rem',
                  fontWeight: 800,
                  letterSpacing: '0.01em',
                  cursor: isLoading ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.38rem',
                }}
              >
                {isLoading ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>{loadingLabel}</span>
                  </>
                ) : (
                  <>
                    {ConfirmIcon && <ConfirmIcon size={15} strokeWidth={2.3} />}
                    <span>{confirmLabel}</span>
                  </>
                )}
              </motion.button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
