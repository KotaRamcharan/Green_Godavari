import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X, UserPlus, Hotel, ShoppingBag, Loader2, MapPin, Phone } from 'lucide-react';
import { ledgerApi, useScrollLock } from '@/lib';
import { LedgerCategory } from '@/types';

export interface NewCustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultCategory?: LedgerCategory;
  allowedCategories?: LedgerCategory[];
  routeSuggestions?: string[];
  onSuccess?: (customerName: string, customerId?: string) => void;
}

export const NewCustomerModal: React.FC<NewCustomerModalProps> = ({
  isOpen,
  onClose,
  defaultCategory = 'HOTELS',
  allowedCategories = ['HOTELS', 'SHOP'],
  routeSuggestions = [],
  onSuccess,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [village, setVillage] = useState('');
  const [category, setCategory] = useState<LedgerCategory>(defaultCategory);
  const [initialBalance, setInitialBalance] = useState('');
  const [balanceType, setBalanceType] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  useScrollLock(isOpen);

  // Reset when opened
  React.useEffect(() => {
    if (isOpen) {
      setName('');
      setPhone('');
      setVillage('');
      setCategory(defaultCategory);
      setInitialBalance('');
      setBalanceType('CREDIT');
      setNote('');
      setError('');
    }
  }, [isOpen, defaultCategory]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a customer or business name');
      return;
    }

    setLoading(true);
    try {
      const parsedAmount = parseFloat(initialBalance) || 0;

      // 1. Create Customer in database (allowed if same name in a different village/route)
      const createdRes = await ledgerApi.createCustomer({
        name: trimmed,
        phone: phone.trim() || undefined,
        category,
        creditLimit: 0,
        village: village.trim(),
        address: village.trim(),
      });
      const createdCustomerId: string | undefined = createdRes?.data?.data?.id;

      // 2. If opening balance entered, attach it directly to the exact newly created customer ID
      if (parsedAmount > 0) {
        await ledgerApi.create({
          ...(createdCustomerId ? { customerId: createdCustomerId } : { customerName: trimmed, address: village.trim() }),
          category,
          amount: parsedAmount,
          type: balanceType,
          description: note.trim() || 'Opening balance',
          date: new Date().toISOString().split('T')[0],
        });
      }

      if (onSuccess) onSuccess(trimmed, createdCustomerId);
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Failed to create customer account');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
      />

      {/* Modal Card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ type: 'spring', damping: 26, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'relative',
          zIndex: 1,
          width: '100%',
          maxWidth: 440,
          maxHeight: 'calc(100vh - 2rem)',
          overflowY: 'auto',
          background: '#FFFFFF',
          borderRadius: 14,
          boxShadow: '0 20px 45px rgba(0,0,0,0.2)',
          border: '1px solid var(--border)',
        }}
      >
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: 'var(--accent-subtle)',
                color: 'var(--accent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <UserPlus size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Add New Customer
              </h3>
              <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Authorized for Staff and Owner
              </p>
            </div>
          </div>
          <button onClick={onClose} className="btn btn-ghost btn-sm btn-icon">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {error && (
            <div style={{ padding: '0.5rem 0.75rem', borderRadius: 6, background: 'var(--error-bg)', color: 'var(--error)', border: '1px solid var(--error-border)', fontSize: '0.8rem' }}>
              {error}
            </div>
          )}

          <div className="form-group">
            <label className="input-label">Customer / Business Name *</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Customer or business name"
              autoFocus
            />
          </div>

          <div className="form-group">
            <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Phone size={13} style={{ color: 'var(--accent)' }} /> Mobile Number
            </label>
            <input
              className="input"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 9848012345"
            />
          </div>

          <div className="form-group">
            <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <MapPin size={13} style={{ color: 'var(--accent)' }} /> Route / Village / Area
            </label>
            <input
              className="input"
              list="gg-route-suggestions"
              value={village}
              onChange={(e) => setVillage(e.target.value)}
              placeholder="e.g. Morampudi, Danavaipeta, Kakinada Road"
            />
            {routeSuggestions.length > 0 && (
              <datalist id="gg-route-suggestions">
                {routeSuggestions.map((r) => <option key={r} value={r} />)}
              </datalist>
            )}
          </div>

          <div className="form-group">
            <label className="input-label">Business Category</label>
            <div style={{ display: 'grid', gridTemplateColumns: allowedCategories.length > 1 ? '1fr 1fr' : '1fr', gap: '0.5rem' }}>
              {allowedCategories.includes('HOTELS') && (
                <button
                  type="button"
                  onClick={() => setCategory('HOTELS')}
                  style={{
                    padding: '0.625rem',
                    borderRadius: 8,
                    border: `1.5px solid ${category === 'HOTELS' ? 'var(--accent)' : 'var(--border)'}`,
                    background: category === 'HOTELS' ? 'var(--accent-subtle)' : 'transparent',
                    color: category === 'HOTELS' ? 'var(--accent)' : 'var(--text-secondary)',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.4rem',
                    cursor: 'pointer',
                  }}
                >
                  <Hotel size={16} /> Hotel
                </button>
              )}
              {allowedCategories.includes('SHOP') && (
                <button
                  type="button"
                  onClick={() => setCategory('SHOP')}
                  style={{
                    padding: '0.625rem',
                    borderRadius: 8,
                    border: `1.5px solid ${category === 'SHOP' ? 'var(--gold-dark)' : 'var(--border)'}`,
                    background: category === 'SHOP' ? 'var(--gold-subtle)' : 'transparent',
                    color: category === 'SHOP' ? 'var(--gold-dark)' : 'var(--text-secondary)',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.4rem',
                    cursor: 'pointer',
                  }}
                >
                  <ShoppingBag size={16} /> Shop
                </button>
              )}
            </div>
          </div>

          <div className="form-group">
            <label className="input-label">Opening Balance (Optional)</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <span style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontWeight: 600 }}>₹</span>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)}
                  placeholder="0.00"
                  style={{ paddingLeft: '1.75rem' }}
                />
              </div>
              <div style={{ display: 'flex', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--border)' }}>
                <button
                  type="button"
                  onClick={() => setBalanceType('CREDIT')}
                  style={{
                    padding: '0.5rem 0.75rem',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    background: balanceType === 'CREDIT' ? 'var(--success-bg)' : 'transparent',
                    color: balanceType === 'CREDIT' ? 'var(--success)' : 'var(--text-muted)',
                  }}
                >
                  Credit
                </button>
                <button
                  type="button"
                  onClick={() => setBalanceType('DEBIT')}
                  style={{
                    padding: '0.5rem 0.75rem',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    background: balanceType === 'DEBIT' ? 'var(--error-bg)' : 'transparent',
                    color: balanceType === 'DEBIT' ? 'var(--error)' : 'var(--text-muted)',
                  }}
                >
                  Debit
                </button>
              </div>
            </div>
          </div>

          <div className="form-group">
            <label className="input-label">Contact / Account Note (Optional)</label>
            <input
              className="input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Phone number, owner name, or billing terms"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary-owner"
            style={{ width: '100%', justifyContent: 'center', marginTop: '0.5rem' }}
          >
            {loading ? <><Loader2 size={16} className="animate-spin" /> Adding Customer...</> : <><UserPlus size={16} /> Add Customer</>}
          </button>
        </form>
      </motion.div>
    </div>
  );
};
