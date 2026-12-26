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
      maxWidth="440px"
    >
      <form
        onSubmit={handleSubmit((d) => onUpdate(item.id, d))}
        style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
      >
        {error && (
          <div style={{
            padding: '0.625rem 0.75rem', borderRadius: 8,
            background: 'var(--error-bg)', border: '1px solid var(--error-border)',
            color: 'var(--error)', fontSize: '0.82rem',
          }}>
            {error}
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
          {[
            { key: 'IN', label: '+ In', icon: PackagePlus, color: 'var(--success)' },
            { key: 'OUT', label: '- Out', icon: PackageMinus, color: 'var(--error)' },
            { key: 'ADJUST', label: '= Set', icon: RotateCcw, color: 'var(--accent)' },
          ].map(({ key, label, icon: Icon, color }) => (
            <label
              key={key}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.75rem 0.5rem',
                borderRadius: '0.5rem',
                cursor: 'pointer',
                border: `1px solid ${type === key ? color : 'var(--border)'}`,
                background: type === key ? `${color}14` : 'transparent',
                color: type === key ? color : 'var(--text-secondary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                transition: 'all 0.15s ease',
              }}
            >
              <input type="radio" {...register('type')} value={key} style={{ display: 'none' }} />
              <Icon size={18} />
              {label}
            </label>
          ))}
        </div>

        <div className="form-group">
          <label className="input-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Quantity *
          </label>
          <input
            {...register('quantity', { required: true, min: type === 'ADJUST' ? 0 : 0.01 })}
            className="input"
            type="number"
            step="any"
            min={type === 'ADJUST' ? 0 : '0.01'}
            required
            style={{ width: '100%', marginTop: '0.25rem' }}
          />
        </div>

        <div className="form-group">
          <label className="input-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Reason
          </label>
          <Choice {...register('reason')} className="input" style={{ width: '100%', marginTop: '0.25rem' }}>
            {['PURCHASE', 'SALE', 'RETURN', 'DAMAGE', 'CORRECTION', 'TRANSFER', 'OTHER'].map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Choice>
        </div>

        <div className="form-group">
          <label className="input-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Reference / Bill No.
          </label>
          <input
            {...register('reference')}
            className="input"
            placeholder="e.g. Bill #8492 or PO-102"
            style={{ width: '100%', marginTop: '0.25rem' }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
          <button type="button" className="btn btn-outline" onClick={handleClose} disabled={loading}>
            Cancel
          </button>
          <button type="submit" disabled={loading} className="btn btn-primary-owner" style={{ minWidth: '130px' }}>
            {loading ? <Loader2 size={16} className="animate-spin" /> : 'Update Stock'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
