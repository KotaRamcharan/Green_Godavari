import React, { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';
import { downloadReport, type Period } from '@/lib/report';

const PERIODS: ReadonlyArray<[Period, string]> = [
  ['month', 'This month'],
  ['last', 'Last month'],
  ['all', 'All time'],
];

export default function PdfReport({
  customerId,
  rightSlot,
}: {
  customerId?: string;
  rightSlot?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<Period | null>(null);
  const [error, setError] = useState('');

  const generate = async (period: Period) => {
    if (!customerId) return;
    setBusy(period);
    setError('');
    try {
      await downloadReport(customerId, period);
      setOpen(false);
    } catch {
      setError('Couldn’t generate PDF. Try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: customerId ? 'space-between' : 'flex-end', gap: '0.5rem', flexWrap: 'wrap' }}>
        {customerId && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            aria-expanded={open}
            onClick={() => { setOpen((v) => !v); setError(''); }}
            style={{ gap: '0.35rem', borderRadius: 99, fontWeight: 600, fontSize: '0.8rem', minHeight: 38, padding: '0 0.9rem' }}
          >
            <FileDown size={14} /> PDF
          </button>
        )}

        {rightSlot}
      </div>

      {customerId && open && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          {PERIODS.map(([period, label]) => (
            <button
              key={period}
              type="button"
              disabled={busy !== null}
              onClick={() => generate(period)}
              className="btn btn-ghost btn-sm"
              style={{
                borderRadius: 99,
                fontSize: '0.75rem',
                fontWeight: 600,
                border: '1px solid var(--border)',
                background: 'var(--bg-base)',
                gap: '0.3rem',
              }}
            >
              {busy === period ? <Loader2 size={12} className="animate-spin" /> : null}
              {label}
            </button>
          ))}
        </div>
      )}

      {error && (
        <small role="status" style={{ fontSize: '0.72rem', color: 'var(--error)' }}>
          {error}
        </small>
      )}
    </div>
  );
}
