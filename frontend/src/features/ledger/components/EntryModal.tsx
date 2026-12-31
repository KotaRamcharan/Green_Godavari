import React, { useState, useMemo, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus, Trash2, Calculator } from 'lucide-react';
import { Modal } from '@/components';
import { ledgerApi } from '@/lib';
import { LedgerType, LedgerCategory, LedgerItemPiece } from '@/types';

export interface EntryModalProps {
  isOpen?: boolean;
  onClose: () => void;
  customerId?: string;
  customer?: string;
  customerVillage?: string;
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

const DEFAULT_NAMES = ['Puri', 'Parota', 'Chapathi'];

const createDefaultItems = (): ItemRowState[] => [
  { id: 'item-1', name: 'Puri', pieces: '', rate: '' },
  { id: 'item-2', name: 'Parota', pieces: '', rate: '' },
  { id: 'item-3', name: 'Chapathi', pieces: '', rate: '' },
];

export const EntryModal: React.FC<EntryModalProps> = ({
  isOpen = true,
  onClose,
  customerId,
  customer,
  customerVillage,
  defaultCustomer,
  defaultCategory = 'HOTELS',
  existingCustomers,
  onSuccess,
}) => {
  const lockedCustomerName = (customer || defaultCustomer || '').trim();
  const isPreselectedCustomer = Boolean(lockedCustomerName);

  const [entryMode, setEntryMode] = useState<EntryMode>('BOTH');
  const [category, setCategory] = useState<LedgerCategory>(defaultCategory);
  const [customerName, setCustomerName] = useState(lockedCustomerName);
  const [billAmount, setBillAmount] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [singleAmount, setSingleAmount] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [items, setItems] = useState<ItemRowState[]>(createDefaultItems);
  const [customNote, setCustomNote] = useState('');
  const [error, setError] = useState('');
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isOpen) return;
    const activeCust = (customer || defaultCustomer || '').trim();
    setCustomerName(activeCust);
    if (defaultCategory) setCategory(defaultCategory);
    setEntryMode('BOTH');
    setBillAmount('');
    setPaidAmount('');
    setSingleAmount('');
    setCustomNote('');
    setItems(createDefaultItems());
    setError('');
  }, [isOpen, customer, defaultCustomer, defaultCategory]);

  const totalPieces = useMemo(
    () => items.reduce((sum, it) => sum + (parseInt(it.pieces, 10) || 0), 0),
    [items]
  );

  const totalCalculatedFromRates = useMemo(
    () =>
      items.reduce((sum, it) => {
        const pcs = parseInt(it.pieces, 10) || 0;
        const r = parseFloat(it.rate) || 0;
        return sum + pcs * r;
      }, 0),
    [items]
  );

  useEffect(() => {
    if (totalCalculatedFromRates > 0 && entryMode === 'BOTH') {
      setBillAmount(String(totalCalculatedFromRates));
    }
  }, [totalCalculatedFromRates, entryMode]);

  const updateItemPieces = (id: string, pcs: string) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, pieces: pcs } : it)));

  const addPiecesQuick = (id: string, count: number) =>
    setItems((prev) =>
      prev.map((it) =>
        it.id === id ? { ...it, pieces: String((parseInt(it.pieces, 10) || 0) + count) } : it
      )
    );

  const updateItemRate = (id: string, rate: string) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, rate } : it)));

  const updateItemName = (id: string, name: string) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, name } : it)));

  const removeItem = (id: string) =>
    setItems((prev) => prev.filter((it) => it.id !== id));

  const addCustomItem = () =>
    setItems((prev) => [...prev, { id: `custom-${Date.now()}`, name: '', pieces: '', rate: '' }]);

  const applyCalculatedAmount = () => {
    if (totalCalculatedFromRates <= 0) return;
    if (entryMode === 'BOTH') setBillAmount(String(totalCalculatedFromRates));
    else setSingleAmount(String(totalCalculatedFromRates));
  };

  const parsedBill = parseFloat(billAmount) || 0;
  const parsedPaid = parseFloat(paidAmount) || 0;
  const remainingDebt = parsedBill - parsedPaid;

  const mutation = useMutation({
    mutationFn: async () => {
      const targetCustomer = isPreselectedCustomer ? lockedCustomerName : customerName.trim();
      if (!targetCustomer) throw new Error('Please enter a customer name');

      const cleanItems: LedgerItemPiece[] = items
        .filter((it) => (parseInt(it.pieces, 10) || 0) > 0 && it.name.trim())
        .map((it) => {
          const pcs = parseInt(it.pieces, 10);
          const r = parseFloat(it.rate) || undefined;
          return { name: it.name.trim(), pieces: pcs, rate: r, total: r ? pcs * r : undefined };
        });

      const itemsSummary = cleanItems
        .map((it) => `${it.name}: ${it.pieces} pcs${it.rate ? ` (@ ₹${it.rate})` : ''}`)
        .join(' · ');

      if (entryMode === 'BOTH') {
        if (parsedBill <= 0 && parsedPaid <= 0) {
          throw new Error('Enter a bill or payment amount');
        }
        const promises = [];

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

          promises.push(
            ledgerApi.create({
              type: 'DEBIT' as LedgerType,
              ...(customerId ? { customerId } : { customerName: targetCustomer }),
              amount: parsedBill,
              date,
              category,
              note: debitNote,
              description: debitNote,
              items: cleanItems.length > 0 ? cleanItems : undefined,
              totalPieces: totalPieces > 0 ? totalPieces : undefined,
            })
          );
        }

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

          promises.push(
            ledgerApi.create({
              type: 'CREDIT' as LedgerType,
              ...(customerId ? { customerId } : { customerName: targetCustomer }),
              amount: parsedPaid,
              date,
              category,
              note: creditNote,
              description: creditNote,
            })
          );
        }

        return await Promise.all(promises);
      }

      const val = parseFloat(singleAmount);
      if (!singleAmount || isNaN(val) || val <= 0) {
        throw new Error('Enter a valid amount');
      }

      const finalNote = [itemsSummary, customNote.trim()].filter(Boolean).join(' | ');
      return await ledgerApi.create({
        type: entryMode as LedgerType,
        ...(customerId ? { customerId } : { customerName: targetCustomer }),
        amount: val,
        date,
        category,
        note: finalNote,
        description: finalNote,
        items: cleanItems.length > 0 ? cleanItems : undefined,
        totalPieces: totalPieces > 0 ? totalPieces : undefined,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ledger'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onSuccess?.();
      onClose();
    },
    onError: (e: any) => {
      setError(e.response?.data?.error || e.message || 'Failed to save entry');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const targetCustomer = isPreselectedCustomer ? lockedCustomerName : customerName.trim();
    if (!targetCustomer) return setError('Please enter a customer name');
    if (entryMode === 'BOTH') {
      if (parsedBill <= 0 && parsedPaid <= 0) return setError('Enter a bill or payment amount');
    } else {
      const val = parseFloat(singleAmount);
      if (!singleAmount || isNaN(val) || val <= 0) return setError('Enter a valid amount');
    }
    mutation.mutate();
  };

  const saveLabel =
    entryMode === 'BOTH'
      ? parsedBill > 0 && parsedPaid === 0
        ? `Save Due (₹${parsedBill})`
        : parsedBill === 0 && parsedPaid > 0
          ? `Save Paid (₹${parsedPaid})`
          : 'Save Entry'
      : entryMode === 'CREDIT'
        ? `Save Paid${singleAmount ? ` (₹${singleAmount})` : ''}`
        : `Save Due${singleAmount ? ` (₹${singleAmount})` : ''}`;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="New Entry"
      description={
        isPreselectedCustomer ? (
          <span>
            <strong style={{ color: 'var(--text-primary)' }}>{lockedCustomerName}</strong>
            {customerVillage ? ` · ${customerVillage}` : ''}
            {' · '}
            {category === 'SHOP' ? 'Shop' : 'Hotel'}
          </span>
        ) : undefined
      }
      maxWidth="420px"
      className="gg-entry-modal"
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        {error && (
          <div
            style={{
              padding: '0.45rem 0.65rem',
              borderRadius: 8,
              background: 'var(--error-bg)',
              border: '1px solid var(--error-border)',
              color: 'var(--error)',
              fontSize: '0.78rem',
            }}
          >
            {error}
          </div>
        )}

        {/* Single-row Mode Tabs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.35rem' }}>
          {([
            { key: 'BOTH' as EntryMode, label: 'Both', color: 'var(--accent)', bg: 'var(--accent-subtle)' },
            { key: 'CREDIT' as EntryMode, label: '+ Paid', color: 'var(--success)', bg: 'var(--success-bg)' },
            { key: 'DEBIT' as EntryMode, label: '− Due', color: 'var(--error)', bg: 'var(--error-bg)' },
          ]).map((tab) => {
            const active = entryMode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={active}
                onClick={() => setEntryMode(tab.key)}
                style={{
                  height: 34,
                  padding: '0 0.4rem',
                  borderRadius: 9,
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                  border: `1.5px solid ${active ? tab.color : 'var(--border)'}`,
                  background: active ? tab.bg : 'var(--bg-raised)',
                  color: active ? tab.color : 'var(--text-secondary)',
                  transition: 'all 0.12s ease',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Customer picker (only when not preselected) */}
        {!isPreselectedCustomer && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
              {([
                { key: 'HOTELS' as LedgerCategory, label: 'Hotel', color: 'var(--accent)', bg: 'var(--accent-subtle)' },
                { key: 'SHOP' as LedgerCategory, label: 'Shop', color: 'var(--gold-dark)', bg: 'var(--gold-subtle)' },
              ]).map((c) => {
                const active = category === c.key;
                return (
                  <button
                    key={c.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategory(c.key)}
                    style={{
                      height: 32,
                      borderRadius: 8,
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: `1.5px solid ${active ? c.color : 'var(--border)'}`,
                      background: active ? c.bg : 'var(--bg-raised)',
                      color: active ? c.color : 'var(--text-secondary)',
                    }}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              className="input"
              list="ledger-customer-suggestions"
              placeholder="Customer name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              required
              style={{ width: '100%', height: 36 }}
            />
            {existingCustomers && existingCustomers.length > 0 && (
              <datalist id="ledger-customer-suggestions">
                {existingCustomers.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            )}
          </div>
        )}

        {/* Compact Hairline Items List */}
        {entryMode !== 'CREDIT' && (
          <div
            style={{
              border: '1px solid var(--border)',
              borderRadius: 12,
              background: 'var(--bg-raised)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.4rem',
                padding: '0.42rem 0.65rem',
                background: 'var(--bg-overlay)',
                borderBottom: '1px solid var(--border)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-primary)' }}>Items</span>
                {totalPieces > 0 && (
                  <span
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      padding: '1px 6px',
                      borderRadius: 99,
                      background: 'var(--accent-subtle)',
                      color: 'var(--accent-dark)',
                    }}
                  >
                    {totalPieces} pcs
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                {totalCalculatedFromRates > 0 && (
                  <button
                    type="button"
                    onClick={applyCalculatedAmount}
                    style={{
                      background: 'var(--accent-subtle)',
                      border: '1px solid var(--accent-glow)',
                      color: 'var(--accent-dark)',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      borderRadius: 99,
                      padding: '1px 7px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      cursor: 'pointer',
                    }}
                  >
                    <Calculator size={10} /> ₹{totalCalculatedFromRates.toLocaleString('en-IN')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={addCustomItem}
                  style={{
                    background: 'transparent',
                    border: 0,
                    color: 'var(--accent)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 2,
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  <Plus size={12} /> Add
                </button>
              </div>
            </div>

            {items.map((it, idx) => {
              const pcsNum = parseInt(it.pieces, 10) || 0;
              const rateNum = parseFloat(it.rate) || 0;
              const subtotal = pcsNum * rateNum;
              const isDefault = DEFAULT_NAMES.includes(it.name);

              return (
                <div
                  key={it.id}
                  style={{
                    padding: '0.42rem 0.6rem',
                    borderTop: idx === 0 ? 0 : '1px solid var(--border)',
                    background: pcsNum > 0 ? 'rgba(73, 117, 29, 0.04)' : 'transparent',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.25rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 4 }}>
                      {isDefault ? (
                        <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                          {it.name}
                        </span>
                      ) : (
                        <input
                          type="text"
                          placeholder="Item name"
                          value={it.name}
                          onChange={(e) => updateItemName(it.id, e.target.value)}
                          className="input gg-item-input"
                          style={{ width: '100%', padding: '0 0.45rem' }}
                        />
                      )}
                      {subtotal > 0 && (
                        <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                          ₹{subtotal.toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>

                    <div style={{ position: 'relative', width: 68, flexShrink: 0 }}>
                      <input
                        type="number"
                        min="0"
                        placeholder="0"
                        value={it.pieces}
                        onChange={(e) => updateItemPieces(it.id, e.target.value)}
                        className="input gg-item-input"
                        style={{
                          width: '100%',
                          textAlign: 'center',
                          fontWeight: 700,
                          paddingLeft: '0.2rem',
                          paddingRight: '1.35rem',
                          borderColor: pcsNum > 0 ? 'var(--accent)' : undefined,
                        }}
                      />
                      <span style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', fontSize: '0.62rem', fontWeight: 600, color: 'var(--text-muted)', pointerEvents: 'none' }}>
                        pcs
                      </span>
                    </div>

                    <div style={{ position: 'relative', width: 62, flexShrink: 0 }}>
                      <span style={{ position: 'absolute', left: 6, top: '50%', transform: 'translateY(-50%)', fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', pointerEvents: 'none' }}>
                        ₹
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Rate"
                        value={it.rate}
                        onChange={(e) => updateItemRate(it.id, e.target.value)}
                        className="input gg-item-input"
                        style={{ width: '100%', textAlign: 'center', fontWeight: 600, paddingLeft: '0.95rem', paddingRight: '0.2rem' }}
                      />
                    </div>

                    {!isDefault && (
                      <button
                        type="button"
                        onClick={() => removeItem(it.id)}
                        aria-label="Remove item"
                        style={{ background: 'none', border: 0, color: 'var(--error)', cursor: 'pointer', padding: 2, display: 'grid', flexShrink: 0 }}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    {[25, 50, 100].map((step) => (
                      <button
                        key={step}
                        type="button"
                        onClick={() => addPiecesQuick(it.id, step)}
                        style={{
                          height: 20,
                          fontSize: '0.64rem',
                          fontWeight: 700,
                          padding: '0 6px',
                          borderRadius: 99,
                          border: '1px solid var(--border)',
                          background: 'var(--bg-overlay)',
                          color: 'var(--text-secondary)',
                          cursor: 'pointer',
                        }}
                      >
                        +{step}
                      </button>
                    ))}
                    {pcsNum > 0 && (
                      <button
                        type="button"
                        onClick={() => updateItemPieces(it.id, '')}
                        style={{ fontSize: '0.64rem', fontWeight: 700, padding: '0 5px', border: 0, background: 'transparent', color: 'var(--error)', cursor: 'pointer' }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Amounts */}
        {entryMode === 'BOTH' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.5rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: 'var(--error)', marginBottom: 3 }}>
                  Bill (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0"
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  className="input"
                  style={{ height: 36, fontWeight: 800, color: 'var(--error)', borderColor: parsedBill > 0 ? 'var(--error-border)' : undefined }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: 'var(--success)', marginBottom: 3 }}>
                  Paid (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  className="input"
                  style={{ height: 36, fontWeight: 800, color: 'var(--success)', borderColor: parsedPaid > 0 ? 'var(--success-border)' : undefined }}
                />
              </div>
            </div>

            {(parsedBill > 0 || parsedPaid > 0) && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.3rem', flexWrap: 'wrap' }}>
                {parsedBill > 0 ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <button
                      type="button"
                      onClick={() => setPaidAmount(String(parsedBill))}
                      style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 7px', borderRadius: 99, border: '1px solid var(--success-border)', background: 'var(--success-bg)', color: 'var(--success)', cursor: 'pointer' }}
                    >
                      Full
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaidAmount(String(Math.round(parsedBill / 2)))}
                      style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 7px', borderRadius: 99, border: '1px solid var(--border)', background: 'var(--bg-overlay)', color: 'var(--text-secondary)', cursor: 'pointer' }}
                    >
                      Half
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaidAmount('0')}
                      style={{ fontSize: '0.66rem', fontWeight: 700, padding: '2px 7px', borderRadius: 99, border: '1px solid var(--error-border)', background: 'var(--error-bg)', color: 'var(--error)', cursor: 'pointer' }}
                    >
                      Zero
                    </button>
                  </div>
                ) : <div />}

                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 99,
                    background: remainingDebt > 0 ? 'var(--error-bg)' : 'var(--success-bg)',
                    color: remainingDebt > 0 ? 'var(--error)' : 'var(--success)',
                  }}
                >
                  {remainingDebt > 0
                    ? `Due ₹${remainingDebt.toLocaleString('en-IN')}`
                    : remainingDebt === 0
                      ? 'Paid in full'
                      : `Adv +₹${Math.abs(remainingDebt).toLocaleString('en-IN')}`}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: entryMode === 'CREDIT' ? 'var(--success)' : 'var(--error)', marginBottom: 3 }}>
              {entryMode === 'CREDIT' ? 'Amount Paid (₹)' : 'Due Amount (₹)'}
            </label>
            <input
              type="number"
              className="input"
              placeholder="0"
              min="1"
              step="any"
              value={singleAmount}
              onChange={(e) => setSingleAmount(e.target.value)}
              required
              style={{
                width: '100%',
                height: 38,
                fontWeight: 800,
                color: entryMode === 'CREDIT' ? 'var(--success)' : 'var(--error)',
              }}
            />
          </div>
        )}

        {/* Full-width Date & Note (never clips DD-MM-YYYY) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3 }}>
              Date
            </label>
            <input
              type="date"
              className="input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              style={{ width: '100%', height: 36 }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 3 }}>
              Note
            </label>
            <input
              type="text"
              className="input"
              placeholder="Optional note..."
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              style={{ width: '100%', height: 36 }}
            />
          </div>
        </div>

        {/* Balanced Footer Actions */}
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.15rem' }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={onClose}
            disabled={mutation.isPending}
            style={{ flex: 1, justifyContent: 'center' }}
          >
            Cancel
          </button>
          <button
            type="submit"
            className={`btn ${entryMode === 'BOTH' ? 'btn-primary-owner' : entryMode === 'CREDIT' ? 'btn-success' : 'btn-danger'}`}
            disabled={mutation.isPending}
            style={{ flex: 1.5, justifyContent: 'center', fontWeight: 700 }}
          >
            {mutation.isPending ? <Loader2 size={15} className="animate-spin" /> : saveLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
};
