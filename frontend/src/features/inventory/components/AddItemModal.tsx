import Choice from '@/components/ui/Choice';
import React from 'react';
import { useForm } from 'react-hook-form';
import { Loader2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';

export interface AddItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: any) => void;
  loading?: boolean;
  error?: string;
}

export const AddItemModal: React.FC<AddItemModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  loading = false,
  error = '',
}) => {
  const { register, handleSubmit, reset } = useForm<any>();

  React.useEffect(() => {
    if (isOpen) {
      reset({ name: '', category: '', unit: 'pcs', quantity: 0, lowStockThreshold: 10 });
    }
  }, [isOpen, reset]);

  const handleClose = () => {
    reset();
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Add Inventory Item"
      description="Enter item name, category, and stock details"
      maxWidth="580px"
    >
      <form
        onSubmit={handleSubmit((d) => onSubmit(d))}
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
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          <div className="form-group" style={{ gridColumn: 'span 2' }}>
            <label className="input-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Item Name *
            </label>
            <input
              {...register('name', { required: true })}
              className="input"
              placeholder="e.g. Sona Masoori Rice 25kg, Sunflower Oil 1L"
              required
              style={{ width: '100%', marginTop: '0.25rem' }}
            />
          </div>

          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Category
            </label>
            <input
              {...register('category')}
              className="input"
              placeholder="Grains, Dairy, Oils, etc."
              style={{ width: '100%', marginTop: '0.25rem' }}
            />
          </div>

          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Unit
            </label>
            <Choice
              {...register('unit')}
              className="input"
              style={{ width: '100%', marginTop: '0.25rem' }}
            >
              {['pcs', 'kg', 'l', 'box', 'pack', 'roll', 'bag'].map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </Choice>
          </div>

          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Opening Stock
            </label>
            <input
              {...register('quantity')}
              className="input"
              type="number"
              min="0"
              defaultValue={0}
              style={{ width: '100%', marginTop: '0.25rem' }}
            />
          </div>

          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Low Stock Alert Threshold
            </label>
            <input
              {...register('lowStockThreshold')}
              className="input"
              type="number"
              min="0"
              defaultValue={10}
              style={{ width: '100%', marginTop: '0.25rem' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
          <button type="button" className="btn btn-outline" onClick={handleClose} disabled={loading}>
            Cancel
          </button>
          <button type="submit" disabled={loading} className="btn btn-primary-owner" style={{ minWidth: '130px' }}>
            {loading ? <Loader2 size={16} className="animate-spin" /> : 'Add Item'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
