import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, TrendingUp, TrendingDown, Search, Bell, Download, X, Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { ledgerApi, customersApi } from '@/lib/api';

const TYPE_COLOR: Record<string, string> = { CREDIT: '#4ADE80', DEBIT: '#FCA5A5' };

function LedgerModal({ open, onClose, onSubmit, loading }: any) {
  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm<any>({ defaultValues: { type: 'CREDIT', category: 'SALES', gstRate: 18 } });
  const { data: customers } = useQuery({ queryKey: ['customers'], queryFn: () => customersApi.list().then((r) => r.data) });

  const submit = (data: any) => onSubmit({ ...data, amount: parseFloat(data.amount), gstRate: parseFloat(data.gstRate) });

  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <motion.div initial={{ scale: 0.95, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }}
            className="glass-owner" style={{ width: '100%', maxWidth: 500, padding: '1.75rem', borderRadius: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h3>New Entry</h3>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => { onClose(); reset(); }}><X size={16} /></button>
            </div>
            <form onSubmit={handleSubmit(submit)} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Type */}
              <div className="form-group">
                <label className="input-label">Entry Type</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  {['CREDIT', 'DEBIT'].map((t) => (
                    <label key={t} style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.375rem',
                      padding: '0.625rem', borderRadius: 8, cursor: 'pointer',
                      border: `1px solid ${watch('type') === t ? (t === 'CREDIT' ? 'rgba(74,222,128,0.5)' : 'rgba(252,165,165,0.5)') : 'rgba(255,255,255,0.1)'}`,
                      background: watch('type') === t ? (t === 'CREDIT' ? 'rgba(74,222,128,0.1)' : 'rgba(252,165,165,0.1)') : 'rgba(255,255,255,0.04)',
                      color: watch('type') === t ? TYPE_COLOR[t] : 'rgba(255,255,255,0.5)',
                      fontWeight: 600, fontSize: '0.875rem', transition: 'all 0.2s',
                    }}>
                      <input type="radio" {...register('type')} value={t} style={{ display: 'none' }} />
                      {t === 'CREDIT' ? <TrendingUp size={15} /> : <TrendingDown size={15} />} {t}
                    </label>
                  ))}
                </div>
              </div>

              {/* Customer */}
              <div className="form-group">
                <label className="input-label">Customer / Supplier</label>
                <select {...register('customerId')} className="input" style={{ cursor: 'pointer' }}>
                  <option value="">None (General entry)</option>
                  {customers?.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>

              {/* Amount + GST */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="input-label">Amount (₹)</label>
                  <input {...register('amount', { required: true, min: 0.01 })} className="input" type="number" step="0.01" placeholder="0.00" />
                  {errors.amount && <span className="input-error">Required</span>}
                </div>
                <div className="form-group">
                  <label className="input-label">GST %</label>
                  <select {...register('gstRate')} className="input">
                    {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r}%</option>)}
                  </select>
                </div>
              </div>

              {/* Category + Date */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label className="input-label">Category</label>
                  <select {...register('category')} className="input">
                    {['SALES', 'PURCHASE', 'EXPENSE', 'PAYMENT', 'RECEIPT', 'SALARY', 'ADVANCE', 'OTHER'].map((c) => <option key={c}>{c}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="input-label">Date</label>
                  <input {...register('date')} className="input" type="date" defaultValue={new Date().toISOString().split('T')[0]} />
                </div>
              </div>

              <div className="form-group">
                <label className="input-label">Description</label>
                <input {...register('description')} className="input" placeholder="Add a note..." />
              </div>

              <div className="form-group">
                <label className="input-label">Reference No.</label>
                <input {...register('reference')} className="input" placeholder="Invoice / Bill No." />
              </div>

              <button type="submit" disabled={loading} className="btn btn-primary-owner btn-lg" style={{ justifyContent: 'center', marginTop: '0.25rem' }}>
                {loading ? <><Loader2 size={16} className="animate-spin" /> Saving...</> : 'Save Entry'}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function LedgerPage() {
  const qc = useQueryClient();
  const [modal, setModal] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['ledger', page, typeFilter],
    queryFn: () => ledgerApi.list({ page, limit: 30, type: typeFilter === 'ALL' ? undefined : typeFilter }).then((r) => r.data),
  });

  const createMutation = useMutation({
    mutationFn: (d: any) => ledgerApi.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['ledger'] }); setModal(false); },
  });

  const entries = (data?.data || []).filter((e: any) =>
    !search || e.description?.toLowerCase().includes(search.toLowerCase()) || e.reference?.toLowerCase().includes(search.toLowerCase())
  );

  const totalCredit = data?.data?.filter((e: any) => e.type === 'CREDIT').reduce((s: number, e: any) => s + e.amount, 0) || 0;
  const totalDebit  = data?.data?.filter((e: any) => e.type === 'DEBIT').reduce((s: number, e: any) => s + e.amount, 0) || 0;

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1>📒 Khata Ledger</h1>
            <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>
              Digital ledger · Auto running balance · GST tracked
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.625rem' }}>
            <button className="btn btn-ghost btn-sm"><Bell size={15} /> Reminders</button>
            <button className="btn btn-ghost btn-sm"><Download size={15} /> Export</button>
            <button className="btn btn-primary-owner" onClick={() => setModal(true)}><Plus size={16} /> Add Entry</button>
          </div>
        </div>
      </div>

      <div className="page-body">
        {/* Summary cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.875rem', marginBottom: '1.25rem' }}>
          {[
            { label: 'Total Credit', value: totalCredit, color: '#4ADE80', icon: TrendingUp },
            { label: 'Total Debit', value: totalDebit, color: '#FCA5A5', icon: TrendingDown },
            { label: 'Net Balance', value: totalCredit - totalDebit, color: totalCredit >= totalDebit ? '#4ADE80' : '#FCA5A5', icon: totalCredit >= totalDebit ? TrendingUp : TrendingDown },
          ].map(({ label, value, color, icon: Icon }) => (
            <motion.div key={label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className="glass-owner" style={{ padding: '1rem 1.25rem', borderColor: `${color}25` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', opacity: 0.5, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.25rem' }}>{label}</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, fontFamily: 'Outfit', color }}>
                    ₹{Math.abs(value).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>
                <Icon size={22} color={color} style={{ opacity: 0.7 }} />
              </div>
            </motion.div>
          ))}
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
            <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
            <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search entries..." style={{ paddingLeft: '2.25rem' }} />
          </div>
          <div style={{ display: 'flex', gap: '0.375rem' }}>
            {['ALL', 'CREDIT', 'DEBIT'].map((t) => (
              <button key={t} onClick={() => { setTypeFilter(t); setPage(1); }}
                className={`btn btn-sm ${typeFilter === t ? 'btn-primary-owner' : 'btn-ghost'}`}
                style={typeFilter === t && t === 'CREDIT' ? { background: 'rgba(74,222,128,0.15)', color: '#4ADE80', border: '1px solid rgba(74,222,128,0.3)' } :
                  typeFilter === t && t === 'DEBIT' ? { background: 'rgba(252,165,165,0.15)', color: '#FCA5A5', border: '1px solid rgba(252,165,165,0.3)' } : {}}>
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Category</th>
                <th>Customer</th>
                <th>Ref</th>
                <th style={{ textAlign: 'right' }}>Credit (₹)</th>
                <th style={{ textAlign: 'right' }}>Debit (₹)</th>
                <th style={{ textAlign: 'right' }}>Balance (₹)</th>
                <th>GST%</th>
              </tr>
            </thead>
            <tbody>
              {isLoading
                ? Array.from({ length: 8 }).map((_, i) => (
                    <tr key={i}><td colSpan={9}><div className="skeleton" style={{ height: 14, borderRadius: 4 }} /></td></tr>
                  ))
                : entries.length === 0
                  ? <tr><td colSpan={9} style={{ textAlign: 'center', padding: '3rem', opacity: 0.4 }}>No entries found</td></tr>
                  : entries.map((e: any) => (
                      <tr key={e.id}>
                        <td style={{ whiteSpace: 'nowrap', opacity: 0.7, fontSize: '0.8rem' }}>
                          {new Date(e.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </td>
                        <td style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {e.description || '—'}
                        </td>
                        <td><span className="badge badge-blue">{e.category}</span></td>
                        <td style={{ fontSize: '0.8rem', opacity: 0.7 }}>{e.customer?.name || '—'}</td>
                        <td style={{ fontSize: '0.78rem', opacity: 0.5 }}>{e.reference || '—'}</td>
                        <td style={{ textAlign: 'right', color: '#4ADE80', fontWeight: 600 }}>
                          {e.type === 'CREDIT' ? `₹${e.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                        </td>
                        <td style={{ textAlign: 'right', color: '#FCA5A5', fontWeight: 600 }}>
                          {e.type === 'DEBIT' ? `₹${e.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                        </td>
                        <td style={{ textAlign: 'right', fontFamily: 'Outfit', fontWeight: 700,
                          color: (e.runningBalance ?? 0) >= 0 ? '#4ADE80' : '#FCA5A5' }}>
                          ₹{(e.runningBalance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ opacity: 0.6, fontSize: '0.8rem' }}>{e.gstRate ?? 0}%</td>
                      </tr>
                    ))
              }
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {data?.meta && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.875rem', fontSize: '0.8rem', opacity: 0.6 }}>
            <span>{data.meta.total} entries</span>
            <div style={{ display: 'flex', gap: '0.375rem' }}>
              <button className="btn btn-ghost btn-sm" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>← Prev</button>
              <span style={{ padding: '0.375rem 0.625rem' }}>Page {page} / {data.meta.totalPages}</span>
              <button className="btn btn-ghost btn-sm" disabled={page >= data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>Next →</button>
            </div>
          </div>
        )}
      </div>

      <LedgerModal open={modal} onClose={() => setModal(false)} onSubmit={createMutation.mutate} loading={createMutation.isPending} />
    </div>
  );
}
