import { useEffect } from 'react';

let lockCount = 0;
let prevBodyOverflow = '';

/**
 * Reference-counted body scroll lock for modals, drawers, and bottom sheets.
 * Safe with nested overlays — only restores body scroll when the last overlay closes.
 */
export function useScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    if (lockCount === 0) {
      prevBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    lockCount += 1;

    return () => {
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) {
        document.body.style.overflow = prevBodyOverflow;
      }
    };
  }, [locked]);
}
