import React, { useState, useMemo, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Loader2, Plus, Building2, Package, Trash2, Calculator,
  Lock, Zap,
} from 'lucide-react';
import { Modal } from '@/components';
import { ledgerApi } from '@/lib';
import { LedgerType, LedgerCategory, LedgerItemPiece } from '@/types';
import { useNotificationStore } from '@/stores';

export interface EntryModalProps {
  isOpen?: boolean;
  onClose: () => void;
  customer?: string;
  defaultCustomer?: string;
  defaultCategory?: LedgerCategory;
  existingCustomers?: string[];
  onSuccess?: () => void;
}

export type EntryMode = 'BOTH' | 'CREDIT' | 'DEBIT';

interface ItemRowState {
  id: string;
  name: string;
  pieces: string;
  rate: string;
}

const DEFAULT_ITEMS: ItemRowState[] = [
  { id: 'item-1', name: 'Puri', pieces: '', rate: '' },
  { id: 'item-2', name: 'Parota', pieces: '', rate: '' },
  { id: 'item-3', name: 'Chapathi', pieces: '', rate: '' },
];

export const EntryModal: React.FC<EntryModalProps> = ({
  isOpen = true,
  onClose,
  customer,
  defaultCustomer,
  defaultCategory = 'HOTELS',
  existingCustomers,
  onSuccess,
}) => {
  const isPreselectedCustomer = Boolean((customer && customer.trim()) || (defaultCustomer && defaultCustomer.trim()));
  const lockedCustomerName = (customer || defaultCustomer || '').trim();

  // Mode: BOTH (Bill & Paid), CREDIT (Received Only), DEBIT (Dues Only)
  const [entryMode, setEntryMode] = useState<EntryMode>('BOTH');

  // Customer & Category
  const [category, setCategory] = useState<LedgerCategory>(defaultCategory);
  const [customerName, setCustomerName] = useState(lockedCustomerName);

  // For BOTH mode:
  const [billAmount, setBillAmount] = useState('');
  const [paidAmount, setPaidAmount] = useState('');

  // For single CREDIT or DEBIT mode:
  const [singleAmount, setSingleAmount] = useState('');

  // Common fields:
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [items, setItems] = useState<ItemRowState[]>(DEFAULT_ITEMS);
  const [customNote, setCustomNote] = useState('');
  const [error, setError] = useState('');
  const queryClient = useQueryClient();

  // Reset or sync when modal opens
  useEffect(() => {
    if (isOpen) {
      const activeCust = (customer || defaultCustomer || '').trim();
      if (activeCust) {
        setCustomerName(activeCust);
        if (defaultCategory) {
          setCategory(defaultCategory);
        }
      } else {
        setCustomerName('');
        if (defaultCategory) setCategory(defaultCategory);
      }

      setEntryMode('BOTH');
      setBillAmount('');
      setPaidAmount('');
      setSingleAmount('');
      setCustomNote('');
      setItems([
        { id: 'item-1', name: 'Puri', pieces: '', rate: '' },
        { id: 'item-2', name: 'Parota', pieces: '', rate: '' },
        { id: 'item-3', name: 'Chapathi', pieces: '', rate: '' },
      ]);
      setError('');
    }
  }, [isOpen, customer, defaultCustomer, defaultCategory]);

  // Compute total pieces across all items
  const totalPieces = useMemo(() => {
    return items.reduce((sum, it) => sum + (parseInt(it.pieces, 10) || 0), 0);
  }, [items]);

  // Compute calculated subtotal if rates are entered
  const totalCalculatedFromRates = useMemo(() => {
    return items.reduce((sum, it) => {
      const pcs = parseInt(it.pieces, 10) || 0;
      const r = parseFloat(it.rate) || 0;
      return sum + pcs * r;
    }, 0);
  }, [items]);

  // Auto-sync bill amount from items subtotal in BOTH mode
  useEffect(() => {
    if (totalCalculatedFromRates > 0) {
      setBillAmount(String(totalCalculatedFromRates));
    }
  }, [totalCalculatedFromRates]);

  const updateItemPieces = (id: string, pcs: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, pieces: pcs } : it)));
  };

  const addPiecesQuick = (id: string, count: number) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id === id) {
          const current = parseInt(it.pieces, 10) || 0;
          return { ...it, pieces: String(current + count) };
        }
        return it;
      })
    );
  };

  const updateItemRate = (id: string, rate: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, rate } : it)));
  };

  const updateItemName = (id: string, name: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, name } : it)));
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const addCustomItem = () => {
    setItems((prev) => [...prev, { id: 'custom-' + Date.now(), name: '', pieces: '', rate: '' }]);
  };

  const applyCalculatedAmount = () => {
    if (totalCalculatedFromRates > 0) {
      if (entryMode === 'BOTH') {
        setBillAmount(String(totalCalculatedFromRates));
      } else {
        setSingleAmount(String(totalCalculatedFromRates));
      }
    }
  };

  // Calculations for BOTH mode
  const parsedBill = parseFloat(billAmount) || 0;
  const parsedPaid = parseFloat(paidAmount) || 0;
  const remainingDebt = parsedBill - parsedPaid;

  const mutation = useMutation({
    mutationFn: async () => {
      const targetCustomer = isPreselectedCustomer ? lockedCustomerName : customerName.trim();
      if (!targetCustomer) {
        throw new Error('Please enter a customer or business name');
      }

      // Clean item pieces breakdown
      const cleanItems: LedgerItemPiece[] = items
        .filter((it) => (parseInt(it.pieces, 10) || 0) > 0 && it.name.trim())
        .map((it) => {
          const pcs = parseInt(it.pieces, 10);
          const r = parseFloat(it.rate) || undefined;
          return {
            name: it.name.trim(),
            pieces: pcs,
            rate: r,
            total: r ? pcs * r : undefined,
          };
        });

      // Build structured items summary string
      const itemsSummary = cleanItems
        .map((it) => `${it.name}: ${it.pieces} pcs${it.rate ? ` (@ ₹${it.rate})` : ''}`)
        .join(' · ');

      // ── Handle BOTH Mode (Goods Bill + Money Paid) ───────────
      if (entryMode === 'BOTH') {
        if (parsedBill <= 0 && parsedPaid <= 0) {
          throw new Error('Please enter a delivery bill amount or payment amount');
        }

        const promises = [];

        // 1. Create DEBIT entry for delivery/goods if bill > 0
        if (parsedBill > 0) {
          const debitNote = [
            itemsSummary,
            parsedPaid > 0
              ? `Total Bill: ₹${parsedBill} (Paid: ₹${parsedPaid}, Pending Debt: ₹${Math.max(0, remainingDebt)})`
              : '',
            customNote.trim(),
          ]
            .filter(Boolean)
            .join(' | ');

          const debitPayload = {
            type: 'DEBIT' as LedgerType,
            customerName: targetCustomer,
            amount: parsedBill,
            date,
            category,
            note: debitNote,
            description: debitNote,
            items: cleanItems.length > 0 ? cleanItems : undefined,
            totalPieces: totalPieces > 0 ? totalPieces : undefined,
          };

          promises.push(ledgerApi.create(debitPayload));
        }

        // 2. Create CREDIT entry for cash/payment received if paid > 0
        if (parsedPaid > 0) {
          const creditNote = [
            `Payment received on ${date}`,
            parsedBill > 0
              ? `For delivery bill of ₹${parsedBill} (Remaining debt: ₹${Math.max(0, remainingDebt)})`
              : '',
            customNote.trim(),
          ]
            .filter(Boolean)
            .join(' | ');

          const creditPayload = {
            type: 'CREDIT' as LedgerType,
            customerName: targetCustomer,
            amount: parsedPaid,
            date,
            category,
            note: creditNote,
            description: creditNote,
          };

          promises.push(ledgerApi.create(creditPayload));
        }

        return await Promise.all(promises);
      }

      // ── Handle Single Mode (CREDIT or DEBIT) ─────────────────
      const val = parseFloat(singleAmount);
      if (!singleAmount || isNaN(val) || val <= 0) {
        throw new Error('Please enter a valid amount');
      }

      const finalNote = [itemsSummary, customNote.trim()].filter(Boolean).join(' | ');

      const payload = {
        type: entryMode as LedgerType,
        customerName: targetCustomer,
        amount: val,
        date,
        category,
        note: finalNote,
        description: finalNote,
        items: cleanItems.length > 0 ? cleanItems : undefined,
        totalPieces: totalPieces > 0 ? totalPieces : undefined,
      };

      return await ledgerApi.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ledger'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      useNotificationStore.getState().triggerScreenPopup({
        title: 'Entry Saved',
        message: `Ledger entry successfully recorded in Cloud.`,
        type: 'success',
      });
      onSuccess?.();
      onClose();
    },
    onError: (e: any) => {
      setError(e.response?.data?.error || e.message || 'Failed to save entry. Please try again.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const targetCustomer = isPreselectedCustomer ? lockedCustomerName : customerName.trim();
    if (!targetCustomer) {
      return setError('Please enter a customer or business name');
    }

    if (entryMode === 'BOTH') {
      if (parsedBill <= 0 && parsedPaid <= 0) {
        return setError('Please enter a goods bill amount or money received');
      }
    } else {
      const val = parseFloat(singleAmount);
      if (!singleAmount || isNaN(val) || val <= 0) {
        return setError('Please enter a valid amount');
      }
    }

    mutation.mutate();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <div
            style={{
              width: '1.85rem',
              height: '1.85rem',
              borderRadius: '0.5rem',
              background: entryMode === 'BOTH'
                ? 'rgba(62, 120, 29, 0.12)'
                : entryMode === 'CREDIT'
                ? 'rgba(34, 197, 94, 0.12)'
                : 'rgba(239, 68, 68, 0.12)',
              color: entryMode === 'BOTH'
                ? '#3E781D'
                : entryMode === 'CREDIT'
                ? '#16a34a'
                : '#dc2626',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {entryMode === 'BOTH' ? <Zap size={15} /> : <Plus size={15} />}
          </div>
          <h3
            style={{
              fontSize: '0.98rem',
              fontWeight: 700,
              margin: 0,
              color: 'var(--text-primary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {isPreselectedCustomer ? `New Entry — ${lockedCustomerName}` : 'New Entry'}
          </h3>
        </div>
      }
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
        {error && (
          <div
            style={{
              padding: '0.5rem 0.75rem',
              borderRadius: '0.5rem',
              background: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              color: '#dc2626',
              fontSize: '0.8rem',
            }}
          >
            {error}
          </div>
        )}

        {/* ── Entry Type Switcher: Compact 3-Tab Segment ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '0.35rem' }}>
          <button
            type="button"
            onClick={() => setEntryMode('BOTH')}
            style={{
              padding: '0.45rem 0.25rem',
              borderRadius: 6,
              fontWeight: 700,
              fontSize: '0.75rem',
              cursor: 'pointer',
              textAlign: 'center',
              border: entryMode === 'BOTH' ? '2px solid #3E781D' : '1px solid var(--border)',
              background: entryMode === 'BOTH' ? 'rgba(62, 120, 29, 0.1)' : '#FFFFFF',
              color: entryMode === 'BOTH' ? '#3E781D' : 'var(--text-secondary)',
              transition: 'all 0.12s ease',
            }}
          >
            ⚡ Both (Bill & Paid)
          </button>

          <button
            type="button"
            onClick={() => setEntryMode('CREDIT')}
            style={{
              padding: '0.45rem 0.25rem',
              borderRadius: 6,
              fontWeight: 700,
              fontSize: '0.75rem',
              cursor: 'pointer',
              textAlign: 'center',
              border: entryMode === 'CREDIT' ? '2px solid #22c55e' : '1px solid var(--border)',
              background: entryMode === 'CREDIT' ? 'rgba(34, 197, 94, 0.08)' : '#FFFFFF',
              color: entryMode === 'CREDIT' ? '#16a34a' : 'var(--text-secondary)',
              transition: 'all 0.12s ease',
            }}
          >
            + Credit (Paid)
          </button>

          <button
            type="button"
            onClick={() => setEntryMode('DEBIT')}
            style={{
              padding: '0.45rem 0.25rem',
              borderRadius: 6,
              fontWeight: 700,
              fontSize: '0.75rem',
              cursor: 'pointer',
              textAlign: 'center',
              border: entryMode === 'DEBIT' ? '2px solid #ef4444' : '1px solid var(--border)',
              background: entryMode === 'DEBIT' ? 'rgba(239, 68, 68, 0.08)' : '#FFFFFF',
              color: entryMode === 'DEBIT' ? '#dc2626' : 'var(--text-secondary)',
              transition: 'all 0.12s ease',
            }}
          >
            − Debit (Due)
          </button>
        </div>

        {/* ── Customer Account: Sleek Single-Line Pill ── */}
        {isPreselectedCustomer ? (
          <div
            style={{
              padding: '0.4rem 0.65rem',
              borderRadius: 8,
              background: category === 'SHOP' ? 'rgba(217, 119, 6, 0.07)' : 'rgba(62, 120, 29, 0.07)',
              border: category === 'SHOP' ? '1px solid rgba(217, 119, 6, 0.2)' : '1px solid rgba(62, 120, 29, 0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0, flex: 1 }}>
              <div
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  background: category === 'SHOP'
                    ? 'linear-gradient(135deg, #D97706 0%, #B45309 100%)'
                    : 'linear-gradient(135deg, #3E781D 0%, #2A5413 100%)',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '0.78rem',
                  flexShrink: 0,
                }}
              >
                {lockedCustomerName.charAt(0).toUpperCase() || 'C'}
              </div>
              <span
                style={{
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {lockedCustomerName}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0 }}>
              <span
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  padding: '2px 6px',
                  borderRadius: 4,
                  background: category === 'SHOP' ? 'rgba(217, 119, 6, 0.15)' : 'rgba(62, 120, 29, 0.15)',
                  color: category === 'SHOP' ? '#B45309' : '#3E781D',
                }}
              >
                {category === 'SHOP' ? '🛍️ Shop' : '🏨 Hotel'}
              </span>
              <Lock size={11} style={{ color: 'var(--text-muted)' }} />
            </div>
          </div>
        ) : (
          <>
            {/* Category Selector (Generic) */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem' }}>
              <button
                type="button"
                onClick={() => setCategory('HOTELS')}
                style={{
                  padding: '0.45rem',
                  borderRadius: '0.4rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: category === 'HOTELS' ? '2px solid #3E781D' : '1px solid var(--border)',
                  background: category === 'HOTELS' ? 'rgba(62, 120, 29, 0.08)' : '#FFFFFF',
                  color: category === 'HOTELS' ? '#3E781D' : 'var(--text-secondary)',
                }}
              >
                🏨 Hotels
              </button>
              <button
                type="button"
                onClick={() => setCategory('SHOP')}
                style={{
                  padding: '0.45rem',
                  borderRadius: '0.4rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: category === 'SHOP' ? '2px solid #C47E08' : '1px solid var(--border)',
                  background: category === 'SHOP' ? 'rgba(232, 156, 21, 0.1)' : '#FFFFFF',
                  color: category === 'SHOP' ? '#C47E08' : 'var(--text-secondary)',
                }}
              >
                🛍️ Shops
              </button>
            </div>

            {/* Customer Name Input (Generic) */}
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                className="input"
                list="ledger-customer-suggestions"
                placeholder="Customer / Hotel / Shop Name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                required
                style={{ width: '100%', height: 34, paddingLeft: '2.2rem', fontSize: '0.825rem' }}
              />
              {existingCustomers && existingCustomers.length > 0 && (
                <datalist id="ledger-customer-suggestions">
                  {existingCustomers.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              )}
              <Building2
                size={14}
                style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }}
              />
            </div>
          </>
        )}

        {/* ── Items & Piece Count Breakdown (Compact & Space-Optimized) ── */}
        {entryMode !== 'CREDIT' && (
          <div
            style={{
              background: 'var(--bg-overlay, #F8FAF6)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              padding: '0.5rem 0.6rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.4rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Package size={14} style={{ color: '#3E781D' }} />
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Items Delivered (Puri, Parota, Chapathi)
                </span>
              </div>

              {totalPieces > 0 && (
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: 99,
                    background: 'rgba(62,120,29,0.12)',
                    color: '#3E781D',
                    border: '1px solid rgba(62,120,29,0.25)',
                  }}
                >
                  📦 {totalPieces} pcs
                </span>
              )}
            </div>

            {/* Compact Item Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              {items.map((it) => {
                const pcsNum = parseInt(it.pieces, 10) || 0;
                const rateNum = parseFloat(it.rate) || 0;
                const subtotal = pcsNum * rateNum;
                const isDefault = ['Puri', 'Parota', 'Chapathi'].includes(it.name);

                return (
                  <div
                    key={it.id}
                    style={{
                      background: '#FFFFFF',
                      border: pcsNum > 0 ? '1px solid rgba(62, 120, 29, 0.4)' : '1px solid var(--border)',
                      borderRadius: 6,
                      padding: '0.4rem 0.55rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.25rem',
                    }}
                  >
                    {/* Line 1: Emoji + Name, Pieces input, Rate input, Subtotal */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 70, flexShrink: 0 }}>
                        <span style={{ fontSize: '0.95rem', lineHeight: 1 }}>
                          {it.name === 'Puri' ? '🥟' : it.name === 'Parota' ? '🫓' : it.name === 'Chapathi' ? '🥞' : '📦'}
                        </span>
                        {isDefault ? (
                          <span
                            style={{
                              fontWeight: 700,
                              fontSize: '0.825rem',
                              color: 'var(--text-primary)',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {it.name}
                          </span>
                        ) : (
                          <input
                            type="text"
                            placeholder="Item"
                            value={it.name}
                            onChange={(e) => updateItemName(it.id, e.target.value)}
                            className="input"
                            style={{ height: 26, fontSize: '0.75rem', padding: '0 0.3rem', width: 75 }}
                          />
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0 }}>
                        {/* Pieces Input */}
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            type="number"
                            min="0"
                            placeholder="0"
                            value={it.pieces}
                            onChange={(e) => updateItemPieces(it.id, e.target.value)}
                            className="input"
                            style={{
                              width: '68px',
                              height: 28,
                              fontSize: '0.85rem',
                              fontWeight: 700,
                              textAlign: 'center',
                              paddingLeft: '0.2rem',
                              paddingRight: '1.4rem',
                              borderRadius: 5,
                              borderColor: pcsNum > 0 ? '#3E781D' : undefined,
                            }}
                          />
                          <span
                            style={{
                              position: 'absolute',
                              right: '0.35rem',
                              fontSize: '0.62rem',
                              fontWeight: 600,
                              color: 'var(--text-muted)',
                              pointerEvents: 'none',
                            }}
                          >
                            pcs
                          </span>
                        </div>

                        {/* Rate Input */}
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <span
                            style={{
                              position: 'absolute',
                              left: '0.3rem',
                              fontSize: '0.68rem',
                              fontWeight: 600,
                              color: 'var(--text-muted)',
                              pointerEvents: 'none',
                            }}
                          >
                            ₹
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="Rate"
                            value={it.rate}
                            onChange={(e) => updateItemRate(it.id, e.target.value)}
                            className="input"
                            style={{
                              width: '60px',
                              height: 28,
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              textAlign: 'center',
                              paddingLeft: '0.9rem',
                              paddingRight: '0.2rem',
                              borderRadius: 5,
                            }}
                          />
                        </div>

                        {subtotal > 0 && (
                          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#3E781D', whiteSpace: 'nowrap' }}>
                            =₹{subtotal.toLocaleString('en-IN')}
                          </span>
                        )}

                        {!isDefault && (
                          <button
                            type="button"
                            onClick={() => removeItem(it.id)}
                            style={{ background: 'none', border: 'none', color: '#DC2626', cursor: 'pointer', padding: '0 2px' }}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Line 2: Micro Quick Steppers (+25, +50, +100, Clear) */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      {[25, 50, 100].map((step) => (
                        <button
                          key={step}
                          type="button"
                          onClick={() => addPiecesQuick(it.id, step)}
                          style={{
                            fontSize: '0.65rem',
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: 4,
                            border: '1px solid var(--border)',
                            background: 'var(--bg-overlay, #F3F4F6)',
                            color: 'var(--text-secondary)',
                            cursor: 'pointer',
                            lineHeight: 1.35,
                          }}
                        >
                          +{step}
                        </button>
                      ))}
                      {pcsNum > 0 && (
                        <button
                          type="button"
                          onClick={() => updateItemPieces(it.id, '')}
                          style={{
                            fontSize: '0.62rem',
                            fontWeight: 600,
                            padding: '1px 5px',
                            border: 'none',
                            background: 'transparent',
                            color: '#DC2626',
                            cursor: 'pointer',
                          }}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom: Add Item & Auto-fill */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', marginTop: '0.1rem' }}>
              <button
                type="button"
                onClick={addCustomItem}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#3E781D',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                <Plus size={12} /> Add Item
              </button>

              {totalCalculatedFromRates > 0 && (
                <button
                  type="button"
                  onClick={applyCalculatedAmount}
                  style={{
                    background: 'rgba(62,120,29,0.1)',
                    border: '1px solid rgba(62,120,29,0.25)',
                    color: '#3E781D',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    borderRadius: 4,
                    padding: '2px 7px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    cursor: 'pointer',
                  }}
                >
                  <Calculator size={11} /> Auto-fill ₹{totalCalculatedFromRates.toLocaleString('en-IN')}
                </button>
              )}
            </div>
          </div>
        )}

        {/* ── Amounts Section (Compact & Dense) ── */}
        {entryMode === 'BOTH' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
              {/* Goods Total Bill (Debit) */}
              <div>
                <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#DC2626', marginBottom: '0.15rem' }}>
                  − Goods Bill (₹)
                </label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <span style={{ position: 'absolute', left: '0.55rem', fontSize: '0.85rem', fontWeight: 700, color: '#DC2626', pointerEvents: 'none' }}>
                    ₹
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={billAmount}
                    onChange={(e) => setBillAmount(e.target.value)}
                    className="input"
                    style={{
                      height: 34,
                      paddingLeft: '1.35rem',
                      fontSize: '0.95rem',
                      fontWeight: 800,
                      color: '#DC2626',
                      borderColor: parsedBill > 0 ? 'rgba(220, 38, 38, 0.4)' : undefined,
                    }}
                  />
                </div>
              </div>

              {/* Money Received (Credit) */}
              <div>
                <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#16A34A', marginBottom: '0.15rem' }}>
                  + Received (₹)
                </label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <span style={{ position: 'absolute', left: '0.55rem', fontSize: '0.85rem', fontWeight: 700, color: '#16A34A', pointerEvents: 'none' }}>
                    ₹
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    className="input"
                    style={{
                      height: 34,
                      paddingLeft: '1.35rem',
                      fontSize: '0.95rem',
                      fontWeight: 800,
                      color: '#16A34A',
                      borderColor: parsedPaid > 0 ? 'rgba(22, 163, 74, 0.4)' : undefined,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Quick Chips & Calculated Debt Pill (Single Line) */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.3rem', flexWrap: 'wrap' }}>
              {parsedBill > 0 ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                  <span style={{ fontSize: '0.64rem', fontWeight: 600, color: 'var(--text-muted)' }}>Pay:</span>
                  <button
                    type="button"
                    onClick={() => setPaidAmount(String(parsedBill))}
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      padding: '1px 5px',
                      borderRadius: 4,
                      border: '1px solid rgba(22, 163, 74, 0.3)',
                      background: 'rgba(22, 163, 74, 0.08)',
                      color: '#16A34A',
                      cursor: 'pointer',
                    }}
                  >
                    Full
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaidAmount(String(Math.round(parsedBill / 2)))}
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      padding: '1px 5px',
                      borderRadius: 4,
                      border: '1px solid var(--border)',
                      background: 'var(--bg-overlay)',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    Half
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaidAmount('0')}
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      padding: '1px 5px',
                      borderRadius: 4,
                      border: '1px solid rgba(220, 38, 38, 0.3)',
                      background: 'rgba(220, 38, 38, 0.08)',
                      color: '#DC2626',
                      cursor: 'pointer',
                    }}
                  >
                    Zero
                  </button>
                </div>
              ) : <div />}

              {(parsedBill > 0 || parsedPaid > 0) && (
                <div
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '2px 7px',
                    borderRadius: 5,
                    background: remainingDebt > 0 ? 'rgba(220, 38, 38, 0.08)' : 'rgba(22, 163, 74, 0.08)',
                    color: remainingDebt > 0 ? '#DC2626' : '#16A34A',
                    border: `1px solid ${remainingDebt > 0 ? 'rgba(220, 38, 38, 0.25)' : 'rgba(22, 163, 74, 0.25)'}`,
                  }}
                >
                  {remainingDebt > 0
                    ? `Due: ₹${remainingDebt.toLocaleString('en-IN')}`
                    : remainingDebt === 0
                    ? 'Fully Paid'
                    : `Adv: +₹${Math.abs(remainingDebt).toLocaleString('en-IN')}`}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Single Amount Input */
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.2rem' }}>
              <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                {entryMode === 'CREDIT' ? 'Payment Received (₹)' : 'Total Due Amount (₹)'}
              </label>
              {totalPieces > 0 && entryMode === 'DEBIT' && (
                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {totalPieces} pcs
                </span>
              )}
            </div>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <span
                style={{
                  position: 'absolute',
                  left: '0.75rem',
                  fontSize: '0.95rem',
                  fontWeight: 700,
                  color: entryMode === 'CREDIT' ? '#16A34A' : '#DC2626',
                  pointerEvents: 'none',
                }}
              >
                ₹
              </span>
              <input
                type="number"
                className="input"
                placeholder="0.00"
                min="1"
                step="any"
                value={singleAmount}
                onChange={(e) => setSingleAmount(e.target.value)}
                required
                style={{
                  width: '100%',
                  height: 38,
                  paddingLeft: '1.8rem',
                  fontSize: '1.05rem',
                  fontWeight: 800,
                  color: entryMode === 'CREDIT' ? '#16A34A' : '#DC2626',
                }}
              />
            </div>
          </div>
        )}

        {/* ── Compact 2-Column: Date & Remarks ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '125px 1fr', gap: '0.45rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.15rem' }}>
              Date
            </label>
            <input
              type="date"
              className="input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              style={{ width: '100%', height: 32, fontSize: '0.78rem', padding: '0 0.35rem' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.15rem' }}>
              Remarks (Optional)
            </label>
            <input
              type="text"
              className="input"
              placeholder="e.g. Morning cash"
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              style={{ width: '100%', height: 32, fontSize: '0.78rem', padding: '0 0.45rem' }}
            />
          </div>
        </div>

        {/* ── Action Buttons ── */}
        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '0.2rem' }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={onClose}
            disabled={mutation.isPending}
            style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem' }}
          >
            Cancel
          </button>
          <button
            type="submit"
            className={`btn ${
              entryMode === 'BOTH'
                ? 'btn-primary-owner'
                : entryMode === 'CREDIT'
                ? 'btn-success'
                : 'btn-danger'
            }`}
            disabled={mutation.isPending}
            style={{ minWidth: '135px', padding: '0.45rem 0.85rem', fontWeight: 700, fontSize: '0.8rem' }}
          >
            {mutation.isPending ? (
              <Loader2 size={14} className="animate-spin" />
            ) : entryMode === 'BOTH' ? (
              parsedBill > 0 && parsedPaid > 0
                ? `Save (₹${parsedPaid} Paid · ₹${Math.max(0, remainingDebt)} Due)`
                : parsedBill > 0 && parsedPaid === 0
                ? `Save Full Debt (−₹${parsedBill})`
                : parsedBill === 0 && parsedPaid > 0
                ? `Save Payment (+₹${parsedPaid})`
                : 'Save Bill & Payment'
            ) : entryMode === 'CREDIT' ? (
              `Save Credit (+₹${singleAmount || '0'})`
            ) : (
              `Save Debit (−₹${singleAmount || '0'})`
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};
