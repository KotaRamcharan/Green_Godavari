import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  TrendingUp, TrendingDown, Plus, X, Loader2,
  Hotel, ShoppingBag, ChevronRight, Calendar, Search, User2,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { ledgerApi } from '@/lib/api';

// ── Types ─────────────────────────────────────────────────────
type Folder = 'HOTELS' | 'SHOP';

const FOLDERS: { key: Folder; label: string; icon: any; color: string; bg: string }[] = [
  { key: 'HOTELS', label: 'Hotels', icon: Hotel,       color: '#818cf8', bg: 'rgba(99,102,241,0.08)'  },
  { key: 'SHOP',   label: 'Shop',   icon: ShoppingBag, color: '#34d399', bg: 'rgba(16,185,129,0.08)' },
];

// ── New Entry Modal ────────────────────────────────────────────
function EntryModal({
  folder, onClose, onSubmit, loading,
}: { folder: Folder; onClose: () => void; onSubmit: (d: any) => void; loading: boolean }) {
  const { register, handleSubmit, watch, formState: { errors } } = useForm<any>({
    defaultValues: {
      type: 'CREDIT',
      date: new Date().toISOString().split('T')[0],
      amount: '',
      customerName: '',
    },
  });

  const type = watch('type');
  const folderInfo = FOLDERS.find((f) => f.key === folder)!;

  const submit = (data: any) =>
    onSubmit({ ...data, amount: parseFloat(data.amount), category: folder });

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 200,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '1rem', backdropFilter: 'blur(4px)',
        }}
      >
        <motion.div
          initial={{ scale: 0.96, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            width: '100%', maxWidth: 420,
            background: 'var(--bg-raised)', border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-xl)', overflow: 'hidden', boxShadow: 'var(--shadow-xl)',
          }}
        >
          {/* Header */}
          <div style={{
            padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border)',
            display: 'flex', alignItems: 'center', gap: '0.75rem',
          }}>
            <div style={{
              width: 36, height: 36, borderRadius: 9, background: folderInfo.bg,
              border: `1px solid ${folderInfo.color}30`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <folderInfo.icon size={17} style={{ color: folderInfo.color }} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>New Entry — {folderInfo.label}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Add a credit or debit with customer name</div>
            </div>
            <button onClick={onClose} className="btn btn-ghost btn-icon btn-sm" style={{ marginLeft: 'auto' }}>
              <X size={15} />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit(submit)} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

            {/* Credit / Debit toggle */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              {(['CREDIT', 'DEBIT'] as const).map((t) => (
                <label key={t} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                  padding: '0.875rem', borderRadius: 10, cursor: 'pointer',
                  border: `1px solid ${type === t
                    ? (t === 'CREDIT' ? 'rgba(74,222,128,0.5)' : 'rgba(252,165,165,0.5)')
                    : 'var(--border)'}`,
                  background: type === t
                    ? (t === 'CREDIT' ? 'rgba(74,222,128,0.08)' : 'rgba(252,165,165,0.08)')
                    : 'var(--bg-overlay)',
                  color: type === t
                    ? (t === 'CREDIT' ? '#4ADE80' : '#FCA5A5')
                    : 'var(--text-muted)',
                  fontWeight: 700, fontSize: '0.9rem', transition: 'all 0.15s',
                }}>
                  <input type="radio" {...register('type')} value={t} style={{ display: 'none' }} />
                  {t === 'CREDIT' ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
                  {t}
                </label>
              ))}
            </div>

            {/* Customer Name */}
            <div className="form-group">
              <label className="input-label">
                <User2 size={11} style={{ display: 'inline', marginRight: 4 }} />
                Customer Name <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span>
              </label>
              <input
                {...register('customerName')}
                className="input"
                placeholder="e.g. Ravi Hotel, Sharma Traders..."
                autoFocus
              />
            </div>

            {/* Amount */}
            <div className="form-group">
              <label className="input-label">Amount (₹)</label>
              <div style={{ position: 'relative' }}>
                <span style={{
                  position: 'absolute', left: '0.75rem', top: '50%',
                  transform: 'translateY(-50%)', color: 'var(--text-muted)', fontWeight: 600,
                }}>₹</span>
                <input
                  {...register('amount', { required: true, min: 0.01 })}
                  className="input" type="number" step="0.01" placeholder="0"
                  style={{ paddingLeft: '1.75rem', fontSize: '1.1rem', fontWeight: 700 }}
                />
              </div>
              {errors.amount && <span className="input-error">Enter a valid amount</span>}
            </div>

            {/* Date */}
            <div className="form-group">
              <label className="input-label">
                <Calendar size={11} style={{ display: 'inline', marginRight: 4 }} />
                Date
              </label>
              <input {...register('date', { required: true })} className="input" type="date" />
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: '0.625rem', marginTop: '0.25rem' }}>
              <button type="button" className="btn btn-ghost" onClick={onClose} style={{ flex: 1 }} disabled={loading}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary-owner"
                style={{ flex: 2, justifyContent: 'center' }}
                disabled={loading}
              >
                {loading
                  ? <><Loader2 size={15} className="animate-spin" /> Saving...</>
                  : <><Plus size={15} /> Save Entry</>
                }
              </button>
            </div>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

// ── Main Page ─────────────────────────────────────────────────
export default function LedgerPage() {
  const qc = useQueryClient();
  const [activeFolder, setActiveFolder] = useState<Folder>('HOTELS');
  const [modal, setModal] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'CREDIT' | 'DEBIT'>('ALL');
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['ledger', activeFolder, typeFilter],
    queryFn: () =>
      ledgerApi.list({
        category: activeFolder,
        type: typeFilter === 'ALL' ? undefined : typeFilter,
        limit: 200,
      }).then((r) => r.data),
  });

  const createMutation = useMutation({
    mutationFn: (d: any) => ledgerApi.create(d),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ledger'] });
      setModal(false);
    },
  });

  const allEntries: any[] = data?.data || [];

  // Filter by customer name search
  const entries = allEntries.filter((e) =>
    !search.trim() ||
    (e.customerName || e.description || '').toLowerCase().includes(search.toLowerCase())
  );

  const totalCredit = entries.filter((e) => e.type === 'CREDIT').reduce((s, e) => s + e.amount, 0);
  const totalDebit  = entries.filter((e) => e.type === 'DEBIT').reduce((s, e) => s + e.amount, 0);
  const netBalance  = totalCredit - totalDebit;

  const folderInfo = FOLDERS.find((f) => f.key === activeFolder)!;

  // Compute running balance in chronological order
  const entriesWithBalance = [...entries].reverse().reduce<any[]>((acc, entry) => {
    const prev = acc.length > 0 ? acc[acc.length - 1].runningBalance : 0;
    const rb = entry.type === 'CREDIT' ? prev + entry.amount : prev - entry.amount;
    acc.push({ ...entry, runningBalance: rb });
    return acc;
  }, []).reverse();

  // Unique customer names for autocomplete hint
  const uniqueCustomers = [...new Set(allEntries.map((e) => e.customerName).filter(Boolean))];

  const fmt = (n: number) =>
    `₹${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

  return (
    <div style={{ display: 'flex', minHeight: 'calc(100vh - 54px)' }}>

      {/* ── Sidebar folders ──────────────────────────── */}
      <div style={{
        width: 220, flexShrink: 0,
        borderRight: '1px solid var(--border)',
        padding: '1.5rem 0.75rem',
        display: 'flex', flexDirection: 'column', gap: '0.25rem',
      }}>
        <div style={{
          fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase',
          letterSpacing: '0.1em', color: 'var(--text-disabled)',
          padding: '0 0.5rem 0.75rem',
        }}>
          Categories
        </div>

        {FOLDERS.map(({ key, label, icon: Icon, color, bg }) => {
          const isActive = activeFolder === key;
          return (
            <button
              key={key}
              onClick={() => { setActiveFolder(key); setTypeFilter('ALL'); setSearch(''); }}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.625rem',
                padding: '0.625rem 0.75rem', borderRadius: 8,
                background: isActive ? bg : 'transparent',
                border: `1px solid ${isActive ? color + '35' : 'transparent'}`,
                color: isActive ? color : 'var(--text-muted)',
                fontWeight: isActive ? 700 : 500,
                fontSize: '0.875rem', cursor: 'pointer',
                transition: 'all 0.15s', width: '100%', textAlign: 'left',
              }}
            >
              <Icon size={16} style={{ flexShrink: 0 }} />
              <span style={{ flex: 1 }}>{label}</span>
              {isActive && <ChevronRight size={14} style={{ opacity: 0.5 }} />}
            </button>
          );
        })}

        {/* Unique customers in this folder */}
        {uniqueCustomers.length > 0 && (
          <div style={{ marginTop: '1.25rem', borderTop: '1px solid var(--border)', paddingTop: '1rem' }}>
            <div style={{
              fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase',
              letterSpacing: '0.08em', color: 'var(--text-disabled)',
              padding: '0 0.5rem 0.5rem',
            }}>
              Customers
            </div>
            {uniqueCustomers.map((name: string) => (
              <button
                key={name}
                onClick={() => setSearch(name)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.5rem',
                  padding: '0.4rem 0.625rem', borderRadius: 6,
                  background: search === name ? 'var(--accent-subtle)' : 'transparent',
                  border: `1px solid ${search === name ? 'var(--accent-glow)' : 'transparent'}`,
                  color: search === name ? 'var(--accent-light)' : 'var(--text-muted)',
                  fontSize: '0.8rem', cursor: 'pointer',
                  transition: 'all 0.12s', width: '100%', textAlign: 'left',
                  fontWeight: search === name ? 600 : 400,
                }}
              >
                <div style={{
                  width: 22, height: 22, borderRadius: '50%',
                  background: 'var(--accent)', flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '0.58rem', fontWeight: 700, color: '#fff',
                }}>
                  {name[0].toUpperCase()}
                </div>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
              </button>
            ))}
            {search && (
              <button
                onClick={() => setSearch('')}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.375rem',
                  padding: '0.3rem 0.625rem', marginTop: '0.25rem',
                  fontSize: '0.72rem', color: 'var(--text-disabled)',
                  background: 'transparent', border: 'none', cursor: 'pointer',
                }}
              >
                <X size={11} /> Clear filter
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── Main content ─────────────────────────────── */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>

        {/* Page header */}
        <div style={{ padding: '1.5rem 2rem 0', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{
                width: 38, height: 38, borderRadius: 10,
                background: folderInfo.bg, border: `1px solid ${folderInfo.color}30`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <folderInfo.icon size={18} style={{ color: folderInfo.color }} />
              </div>
              <div>
                <h1 style={{ fontSize: '1.25rem' }}>{folderInfo.label} Khata</h1>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
                  {allEntries.length} entries · {uniqueCustomers.length} customers
                </p>
              </div>
            </div>
            <button className="btn btn-primary-owner" onClick={() => setModal(true)}>
              <Plus size={16} /> New Entry
            </button>
          </div>
        </div>

        <div style={{ padding: '0 2rem 2rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

          {/* Summary cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
            {[
              { label: 'Total Credit', value: totalCredit, color: '#4ADE80',  icon: TrendingUp },
              { label: 'Total Debit',  value: totalDebit,  color: '#FCA5A5',  icon: TrendingDown },
              { label: 'Net Balance',  value: netBalance,  color: netBalance >= 0 ? '#4ADE80' : '#FCA5A5', icon: netBalance >= 0 ? TrendingUp : TrendingDown },
            ].map(({ label, value, color, icon: Icon }) => (
              <motion.div
                key={label} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                className="glass" style={{ padding: '1rem 1.25rem', borderColor: `${color}20` }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.3rem' }}>{label}</div>
                    <div style={{ fontSize: '1.375rem', fontWeight: 800, fontFamily: 'Plus Jakarta Sans', color }}>
                      {value < 0 ? '−' : ''}{fmt(value)}
                    </div>
                  </div>
                  <Icon size={20} style={{ color, opacity: 0.6 }} />
                </div>
              </motion.div>
            ))}
          </div>

          {/* Search + Filter bar */}
          <div style={{ display: 'flex', gap: '0.625rem', alignItems: 'center', flexWrap: 'wrap' }}>
            {/* Search box */}
            <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
              <Search size={14} style={{
                position: 'absolute', left: '0.75rem', top: '50%',
                transform: 'translateY(-50%)', color: 'var(--text-muted)',
              }} />
              <input
                className="input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by customer name..."
                style={{ paddingLeft: '2.25rem', paddingRight: search ? '2rem' : undefined }}
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  style={{
                    position: 'absolute', right: '0.625rem', top: '50%',
                    transform: 'translateY(-50%)', background: 'none', border: 'none',
                    cursor: 'pointer', color: 'var(--text-muted)', display: 'flex',
                  }}
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Type filter */}
            <div style={{ display: 'flex', gap: '0.375rem' }}>
              {(['ALL', 'CREDIT', 'DEBIT'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTypeFilter(t)}
                  className={`btn btn-sm ${typeFilter === t ? 'btn-primary-owner' : 'btn-ghost'}`}
                  style={
                    typeFilter === t && t === 'CREDIT' ? { background: 'rgba(74,222,128,0.1)', color: '#4ADE80', border: '1px solid rgba(74,222,128,0.3)' } :
                    typeFilter === t && t === 'DEBIT'  ? { background: 'rgba(252,165,165,0.1)', color: '#FCA5A5', border: '1px solid rgba(252,165,165,0.3)' } : {}
                  }
                >
                  {t === 'CREDIT' ? <TrendingUp size={12} /> : t === 'DEBIT' ? <TrendingDown size={12} /> : null}
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Active search indicator */}
          {search && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: 'var(--accent-light)' }}>
              <Search size={13} />
              Showing entries for <strong>"{search}"</strong>
              <span style={{ color: 'var(--text-muted)' }}>— {entries.length} result{entries.length !== 1 ? 's' : ''}</span>
              <button onClick={() => setSearch('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', marginLeft: '0.25rem' }}>
                <X size={12} />
              </button>
            </div>
          )}

          {/* Ledger table */}
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Customer</th>
                  <th style={{ textAlign: 'right' }}>Credit (₹)</th>
                  <th style={{ textAlign: 'right' }}>Debit (₹)</th>
                  <th style={{ textAlign: 'right' }}>Balance (₹)</th>
                </tr>
              </thead>
              <tbody>
                {isLoading
                  ? Array.from({ length: 6 }).map((_, i) => (
                      <tr key={i}>
                        <td colSpan={5}><div className="skeleton" style={{ height: 14, borderRadius: 4 }} /></td>
                      </tr>
                    ))
                  : entriesWithBalance.length === 0
                    ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-disabled)' }}>
                          <div style={{ marginBottom: '0.5rem', fontSize: '1.5rem' }}>📒</div>
                          {search
                            ? <>No entries found for <strong>"{search}"</strong></>
                            : <>No entries yet · click <strong>New Entry</strong> to start</>
                          }
                        </td>
                      </tr>
                    )
                    : entriesWithBalance.map((e: any, idx: number) => (
                        <motion.tr
                          key={e.id}
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: idx * 0.025 }}
                        >
                          {/* Date */}
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>
                              {new Date(e.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                            </div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
                              {new Date(e.date).toLocaleDateString('en-IN', { weekday: 'short' })}
                            </div>
                          </td>

                          {/* Customer name */}
                          <td>
                            {e.customerName ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <div style={{
                                  width: 28, height: 28, borderRadius: '50%',
                                  background: 'var(--accent)', flexShrink: 0,
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  fontSize: '0.62rem', fontWeight: 700, color: '#fff',
                                }}>
                                  {e.customerName[0].toUpperCase()}
                                </div>
                                <span
                                  onClick={() => setSearch(e.customerName)}
                                  style={{ fontWeight: 500, fontSize: '0.875rem', cursor: 'pointer' }}
                                  title={`Filter by ${e.customerName}`}
                                >
                                  {e.customerName}
                                </span>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-disabled)', fontSize: '0.8rem' }}>—</span>
                            )}
                          </td>

                          {/* Credit */}
                          <td style={{ textAlign: 'right' }}>
                            {e.type === 'CREDIT' ? (
                              <span style={{ color: '#4ADE80', fontWeight: 700, fontFamily: 'Plus Jakarta Sans', fontSize: '0.95rem' }}>
                                + {fmt(e.amount)}
                              </span>
                            ) : <span style={{ color: 'var(--text-disabled)' }}>—</span>}
                          </td>

                          {/* Debit */}
                          <td style={{ textAlign: 'right' }}>
                            {e.type === 'DEBIT' ? (
                              <span style={{ color: '#FCA5A5', fontWeight: 700, fontFamily: 'Plus Jakarta Sans', fontSize: '0.95rem' }}>
                                − {fmt(e.amount)}
                              </span>
                            ) : <span style={{ color: 'var(--text-disabled)' }}>—</span>}
                          </td>

                          {/* Running balance */}
                          <td style={{ textAlign: 'right' }}>
                            <span style={{
                              fontWeight: 800, fontFamily: 'Plus Jakarta Sans', fontSize: '0.95rem',
                              color: (e.runningBalance ?? 0) >= 0 ? '#4ADE80' : '#FCA5A5',
                            }}>
                              {(e.runningBalance ?? 0) < 0 ? '−' : ''}{fmt(e.runningBalance ?? 0)}
                            </span>
                          </td>
                        </motion.tr>
                      ))
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Entry Modal */}
      {modal && (
        <EntryModal
          folder={activeFolder}
          onClose={() => setModal(false)}
          onSubmit={createMutation.mutate}
          loading={createMutation.isPending}
        />
      )}
    </div>
  );
}
