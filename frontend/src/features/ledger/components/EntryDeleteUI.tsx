import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { formatCurrency, formatDate } from '@/lib';
import { DangerConfirmModal } from '@/components/ui';

const LONG_PRESS_MS = 480;
const MOVE_CANCEL_PX = 10;

/**
 * Tracks a single long-pressed entry row so its Delete action can slide in
 * without interfering with normal scrolling or short-tap inspection.
 */
export function useLongPressReveal(enabled: boolean) {
  const [armedId, setArmedId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const triggeredRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startRef.current = null;
  }, []);

  useEffect(() => {
    if (!enabled && armedId) setArmedId(null);
  }, [enabled, armedId]);

  useEffect(() => {
    if (!armedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setArmedId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [armedId]);

  useEffect(() => clearTimer, [clearTimer]);

  const arm = useCallback((id: string) => {
    triggeredRef.current = true;
    setArmedId(id);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(25);
    }
  }, []);

  const bind = useCallback(
    (id?: string | null) => {
      if (!enabled || !id) return {};
      return {
        onPointerDown: (e: React.PointerEvent) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          triggeredRef.current = false;
          startRef.current = { x: e.clientX, y: e.clientY };
          clearTimer();
          timerRef.current = window.setTimeout(() => {
            timerRef.current = null;
            arm(id);
          }, LONG_PRESS_MS);
        },
        onPointerMove: (e: React.PointerEvent) => {
          if (!startRef.current || timerRef.current === null) return;
          const dx = Math.abs(e.clientX - startRef.current.x);
          const dy = Math.abs(e.clientY - startRef.current.y);
          if (dx > MOVE_CANCEL_PX || dy > MOVE_CANCEL_PX) clearTimer();
        },
        onPointerUp: clearTimer,
        onPointerLeave: clearTimer,
        onPointerCancel: clearTimer,
        onContextMenu: (e: React.MouseEvent) => {
          e.preventDefault();
          clearTimer();
          arm(id);
        },
      };
    },
    [enabled, clearTimer, arm],
  );

  /** Returns true (and resets) if the click immediately followed a long-press. */
  const consumeLongPress = useCallback(() => {
    if (triggeredRef.current) {
      triggeredRef.current = false;
      return true;
    }
    return false;
  }, []);

  return { armedId, setArmedId, bind, consumeLongPress };
}

export interface DeleteEntryModalProps {
  entry: {
    id: string;
    type: 'CREDIT' | 'DEBIT';
    amount: number;
    date?: string;
    customerName?: string;
  } | null;
  customerName?: string;
  isDeleting: boolean;
  error?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Confirmation dialog for deleting a single ledger entry (reuses shared DangerConfirmModal).
 */
export const DeleteEntryModal: React.FC<DeleteEntryModalProps> = ({
  entry,
  customerName,
  isDeleting,
  error,
  onCancel,
  onConfirm,
}) => {
  const label = customerName || entry?.customerName || 'this customer';

  return (
    <DangerConfirmModal
      isOpen={Boolean(entry)}
      eyebrow="Permanent Action"
      title="Delete this entry?"
      description={
        entry ? (
          <>
            Remove{' '}
            <strong style={{ color: '#FFFFFF' }}>
              {entry.type === 'CREDIT' ? '+' : '−'} {formatCurrency(entry.amount)}
            </strong>{' '}
            ({entry.type === 'CREDIT' ? 'Credit' : 'Debit'}) for{' '}
            <strong style={{ color: '#FFFFFF' }}>{label}</strong>
            {entry.date ? ` on ${formatDate(entry.date)}` : ''}. Customer balance will be
            recalculated automatically.
          </>
        ) : null
      }
      confirmLabel="Delete"
      loadingLabel="Deleting..."
      isLoading={isDeleting}
      error={error}
      icon={Trash2}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
};
