import Choice from '@/components/ui/Choice';
import React from 'react';
import { useForm } from 'react-hook-form';
import { Loader2, PackagePlus, PackageMinus, RotateCcw } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';

export interface StockModalProps {
  item: any;
  isOpen?: boolean;
  onClose: () => void;
  onUpdate: (id: string, data: any) => void;
  loading?: boolean;
  error?: string;
}

export const StockModal: React.FC<StockModalProps> = ({
  item,
  isOpen = true,
  onClose,
  onUpdate,
  loading = false,
  error = '',
}) => {
  const { register, handleSubmit, reset, watch } = useForm<any>({
    defaultValues: { type: 'IN', quantity: 1, reason: 'PURCHASE' },
  });
  const type = watch('type');

  if (!item) return null;

  const handleClose = () => {
    reset();
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Update Stock"
      description={
        <span>
          {item.name} · Current:{' '}
          <strong style={{ color: 'var(--accent)' }}>
            {item.quantity} {item.unit}
          </strong>
        </span>
      }
      maxWidth="420px"
      className="gg-stock-modal"
    >
      <form
        onSubmit={handleSubmit((d) => onUpdate(item.id, d))}
        style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
      >
        {error && (
          <div style={{
            padding: '0.5rem 0.75rem', borderRadius: 8,
            background: 'var(--error-bg)', border: '1px solid var(--error-border)',
            color: 'var(--error)', fontSize: '0.8rem',
          }}>
            {error}
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.45rem' }}>
          {[
            { key: 'IN', label: 'In', icon: PackagePlus, color: 'var(--success)', bg: 'var(--success-bg)' },
            { key: 'OUT', label: 'Out', icon: PackageMinus, color: 'var(--error)', bg: 'var(--error-bg)' },
            { key: 'ADJUST', label: 'Set', icon: RotateCcw, color: 'var(--accent)', bg: 'var(--accent-subtle)' },
          ].map(({ key, label, icon: Icon, color, bg }) => (
            <label
              key={key}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.35rem',
                height: 38,
                padding: '0 0.5rem',
                borderRadius: 10,
                cursor: 'pointer',
                border: `1.5px solid ${type === key ? color : 'var(--border)'}`,
                background: type === key ? bg : 'transparent',
                color: type === key ? color : 'var(--text-secondary)',
                fontSize: '0.82rem',
                fontWeight: 700,
                transition: 'all 0.15s ease',
              }}
            >
              <input type="radio" {...register('type')} value={key} style={{ display: 'none' }} />
              <Icon size={15} />
              {label}
            </label>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(95px, 0.85fr) 1.35fr', gap: '0.6rem' }}>
          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Quantity *
            </label>
            <input
              {...register('quantity', { required: true, min: type === 'ADJUST' ? 0 : 0.01 })}
              className="input"
              type="number"
              step="any"
              min={type === 'ADJUST' ? 0 : '0.01'}
              required
              style={{ width: '100%', height: 38, marginTop: '0.2rem' }}
            />
          </div>

          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Ref / Bill No.
            </label>
            <input
              {...register('reference')}
              className="input"
              placeholder="Bill #8492"
              style={{ width: '100%', height: 38, marginTop: '0.2rem' }}
            />
          </div>
        </div>

        <div className="form-group">
          <label className="input-label" style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Reason
          </label>
          <Choice {...register('reason')} className="input" style={{ width: '100%', marginTop: '0.2rem' }}>
            {['PURCHASE', 'SALE', 'RETURN', 'DAMAGE', 'CORRECTION', 'TRANSFER', 'OTHER'].map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Choice>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
          <button type="button" className="btn btn-outline" onClick={handleClose} disabled={loading} style={{ flex: 1, justifyContent: 'center' }}>
            Cancel
          </button>
          <button type="submit" disabled={loading} className="btn btn-primary-owner" style={{ flex: 1.5, justifyContent: 'center' }}>
            {loading ? <Loader2 size={16} className="animate-spin" /> : 'Update Stock'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
