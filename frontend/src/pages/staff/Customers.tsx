import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Search, X, Loader2, Phone, Building2, TrendingUp, TrendingDown,
  IndianRupee, Calendar, User2,
} from 'lucide-react';
import { ledgerApi } from '@/lib/api';

// ── New Entry Modal ────────────────────────────────────────────
function EntryModal({ customer, onClose, onSuccess }: { customer?: string; onClose: () => void; onSuccess: () => void }) {
  const [type, setType] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [customerName, setCustomerName] = useState(customer || '');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () => ledgerApi.create({ type, customerName: customerName.trim(), amount: parseFloat(amount), date, category: 'SHOP' }),
    onSuccess: () => { onSuccess(); onClose(); },
    onError: (e: any) => setError(e.response?.data?.error || 'Failed to save'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!amount || parseFloat(amount) <= 0) return setError('Enter a valid amount');
    mutation.mutate();
  };

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 300, backdropFilter: 'blur(4px)' }} />
      <motion.div
        initial={{ scale: 0.96, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
          zIndex: 301, width: '100%', maxWidth: 420,
          background: 'var(--bg-raised)', border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-xl, 16px)', overflow: 'hidden', boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
        }}
      >
        <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
            {customer ? `New Entry — ${customer}` : 'New Khata Entry'}
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={16} /></button>
        </div>
        <form onSubmit={handleSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Credit / Debit */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
            {(['CREDIT', 'DEBIT'] as const).map((t) => (
              <button key={t} type="button" onClick={() => setType(t)} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                padding: '0.875rem', borderRadius: 10, cursor: 'pointer', fontWeight: 700, fontSize: '0.9rem',
                border: `1px solid ${type === t ? (t === 'CREDIT' ? 'rgba(74,222,128,0.5)' : 'rgba(252,165,165,0.5)') : 'var(--border, rgba(255,255,255,0.1))'}`,
                background: type === t ? (t === 'CREDIT' ? 'rgba(74,222,128,0.08)' : 'rgba(252,165,165,0.08)') : 'var(--bg-overlay, rgba(255,255,255,0.04))',
                color: type === t ? (t === 'CREDIT' ? '#4ADE80' : '#FCA5A5') : 'var(--text-muted, rgba(255,255,255,0.4))',
                transition: 'all 0.15s',
              }}>
                {t === 'CREDIT' ? <TrendingUp size={16} /> : <TrendingDown size={16} />} {t}
              </button>
            ))}
          </div>
          {/* Customer Name */}
          {!customer && (
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.35rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Customer Name</label>
              <input value={customerName} onChange={(e) => setCustomerName(e.target.value)}
                className="input" placeholder="e.g. Ravi Hotel, Sharma Ji..." autoFocus />
            </div>
          )}
          {/* Amount */}
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.35rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Amount (₹)</label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontWeight: 600 }}>₹</span>
              <input value={amount} onChange={(e) => setAmount(e.target.value)}
                className="input" type="number" step="0.01" min="0.01" placeholder="0"
                style={{ paddingLeft: '1.75rem', fontSize: '1.1rem', fontWeight: 700 }} autoFocus={!!customer} />
            </div>
          </div>
          {/* Date */}
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.35rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Date</label>
            <input value={date} onChange={(e) => setDate(e.target.value)} className="input" type="date" />
          </div>
          {error && <div style={{ padding: '0.5rem 0.75rem', borderRadius: 8, background: 'rgba(252,165,165,0.1)', color: '#FCA5A5', fontSize: '0.82rem', border: '1px solid rgba(252,165,165,0.2)' }}>{error}</div>}
          <div style={{ display: 'flex', gap: '0.625rem', marginTop: '0.25rem' }}>
            <button type="button" onClick={onClose} disabled={mutation.isPending}
              style={{ flex: 1, padding: '0.625rem', borderRadius: 8, cursor: 'pointer', background: 'var(--bg-overlay)', border: '1px solid var(--border)', color: 'var(--text-muted)', fontWeight: 600 }}>Cancel</button>
            <button type="submit" disabled={mutation.isPending}
              style={{ flex: 2, padding: '0.625rem', borderRadius: 8, cursor: 'pointer', background: 'var(--accent, #6366f1)', border: 'none', color: '#fff', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.375rem' }}>
              {mutation.isPending ? <><Loader2 size={15} className="animate-spin" /> Saving...</> : <><Plus size={15} /> Save Entry</>}
            </button>
          </div>
        </form>
      </motion.div>
    </>
  );
}

// ── Customer Detail Drawer ─────────────────────────────────────
function CustomerDrawer({ name, entries, onClose, onAddEntry }: { name: string; entries: any[]; onClose: () => void; onAddEntry: () => void }) {
  const totalCredit = entries.filter((e) => e.type === 'CREDIT').reduce((s, e) => s + e.amount, 0);
  const totalDebit  = entries.filter((e) => e.type === 'DEBIT').reduce((s, e) => s + e.amount, 0);
  const balance     = totalCredit - totalDebit;
  const fmt = (n: number) => `₹${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

  // Running balance
  const sorted = [...entries].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  let rb = 0;
  const withBal = sorted.map((e) => {
    rb += e.type === 'CREDIT' ? e.amount : -e.amount;
    return { ...e, rb };
  }).reverse();

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 300, backdropFilter: 'blur(4px)' }} />
      <motion.div
        initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 280 }}
        style={{
          position: 'fixed', top: 0, right: 0, bottom: 0, width: 460, zIndex: 301, overflowY: 'auto',
          background: 'var(--bg-raised)', borderLeft: '1px solid var(--border-strong)', boxShadow: '-16px 0 48px rgba(0,0,0,0.35)',
        }}
      >
        {/* Header */}
        <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, background: 'var(--bg-raised)', zIndex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
            <div style={{ width: 48, height: 48, borderRadius: 14, background: 'var(--accent, #6366f1)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '1.1rem', color: '#fff' }}>
              {name[0].toUpperCase()}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>{name}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{entries.length} entries</div>
            </div>
            <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={18} /></button>
          </div>

          {/* Summary */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem', marginTop: '1rem' }}>
            <div style={{ padding: '0.625rem', borderRadius: 8, background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.2)', textAlign: 'center' }}>
              <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#4ADE80', fontFamily: 'Plus Jakarta Sans' }}>+{fmt(totalCredit)}</div>
              <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>CREDIT</div>
            </div>
            <div style={{ padding: '0.625rem', borderRadius: 8, background: 'rgba(252,165,165,0.08)', border: '1px solid rgba(252,165,165,0.2)', textAlign: 'center' }}>
              <div style={{ fontSize: '1.125rem', fontWeight: 800, color: '#FCA5A5', fontFamily: 'Plus Jakarta Sans' }}>−{fmt(totalDebit)}</div>
              <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>DEBIT</div>
            </div>
            <div style={{ padding: '0.625rem', borderRadius: 8, background: balance >= 0 ? 'rgba(74,222,128,0.08)' : 'rgba(252,165,165,0.08)', border: `1px solid ${balance >= 0 ? 'rgba(74,222,128,0.2)' : 'rgba(252,165,165,0.2)'}`, textAlign: 'center' }}>
              <div style={{ fontSize: '1.125rem', fontWeight: 800, color: balance >= 0 ? '#4ADE80' : '#FCA5A5', fontFamily: 'Plus Jakarta Sans' }}>
                {balance < 0 ? '−' : ''}{fmt(balance)}
              </div>
              <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>BALANCE</div>
            </div>
          </div>

          <button onClick={onAddEntry}
            style={{ marginTop: '0.875rem', width: '100%', padding: '0.625rem', borderRadius: 8, cursor: 'pointer', background: 'var(--accent, #6366f1)', border: 'none', color: '#fff', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.375rem', fontSize: '0.85rem' }}>
            <Plus size={15} /> Add Entry for {name}
          </button>
        </div>

        {/* Entry list */}
        <div style={{ padding: '0.75rem 1.25rem' }}>
          {withBal.map((e: any, i: number) => (
            <div key={e.id || i} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.625rem 0', borderBottom: '1px solid var(--border)' }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: e.type === 'CREDIT' ? '#4ADE80' : '#FCA5A5', flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 500 }}>
                  {new Date(e.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', weekday: 'short' })}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 700, fontSize: '0.9rem', color: e.type === 'CREDIT' ? '#4ADE80' : '#FCA5A5', fontFamily: 'Plus Jakarta Sans' }}>
                  {e.type === 'CREDIT' ? '+' : '−'} {fmt(e.amount)}
                </div>
                <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                  bal: {e.rb < 0 ? '−' : ''}{fmt(e.rb)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </motion.div>
    </>
  );
}

// ── Main Customers Page ────────────────────────────────────────
export default function StaffCustomersPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [showEntry, setShowEntry] = useState(false);
  const [entryFor, setEntryFor] = useState<string | undefined>(undefined);
  const [selectedCustomer, setSelectedCustomer] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['ledger', 'staff-entries'],
    queryFn: () => ledgerApi.list({ limit: 500 }).then((r) => r.data),
  });

  const allEntries: any[] = data?.data || [];

  // Group by customer
  const customerMap: Record<string, { credit: number; debit: number; entries: any[] }> = {};
  allEntries.forEach((e: any) => {
    const name = e.customerName || 'General';
    if (!customerMap[name]) customerMap[name] = { credit: 0, debit: 0, entries: [] };
    if (e.type === 'CREDIT') customerMap[name].credit += e.amount;
    else customerMap[name].debit += e.amount;
    customerMap[name].entries.push(e);
  });

  const totalCredit = allEntries.filter((e) => e.type === 'CREDIT').reduce((s, e) => s + e.amount, 0);
  const totalDebit  = allEntries.filter((e) => e.type === 'DEBIT').reduce((s, e) => s + e.amount, 0);
  const netBalance  = totalCredit - totalDebit;

  const filtered = Object.entries(customerMap).filter(([name]) =>
    !search.trim() || name.toLowerCase().includes(search.toLowerCase())
  );

  const fmt = (n: number) => `₹${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Building2 size={24} style={{ color: 'var(--accent-light, #818cf8)' }} /> Customers
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
              {Object.keys(customerMap).length} customers · credit & debit tracking
            </p>
          </div>
          <button onClick={() => { setEntryFor(undefined); setShowEntry(true); }}
            style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', padding: '0.625rem 1.125rem', borderRadius: 10, cursor: 'pointer', background: 'var(--accent, #6366f1)', border: 'none', color: '#fff', fontWeight: 700, fontSize: '0.875rem' }}>
            <Plus size={16} /> New Entry
          </button>
        </div>
      </div>

      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.125rem' }}>

        {/* Summary */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
          {[
            { label: 'Total Credit', value: totalCredit, color: '#4ADE80', icon: TrendingUp },
            { label: 'Total Debit',  value: totalDebit,  color: '#FCA5A5', icon: TrendingDown },
            { label: 'Net Balance',  value: netBalance,  color: netBalance >= 0 ? '#4ADE80' : '#FCA5A5', icon: netBalance >= 0 ? TrendingUp : TrendingDown },
          ].map(({ label, value, color, icon: Icon }) => (
            <motion.div key={label} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              className="glass" style={{ padding: '1rem 1.25rem', borderColor: `${color}20` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.25rem' }}>{label}</div>
                  <div style={{ fontSize: '1.375rem', fontWeight: 800, fontFamily: 'Plus Jakarta Sans', color }}>{value < 0 ? '−' : ''}{fmt(value)}</div>
                </div>
                <Icon size={20} style={{ color, opacity: 0.5 }} />
              </div>
            </motion.div>
          ))}
        </div>

        {/* Search */}
        <div style={{ position: 'relative', maxWidth: 380 }}>
          <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input className="input" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer..." style={{ paddingLeft: '2.25rem' }} />
          {search && (
            <button onClick={() => setSearch('')} style={{ position: 'absolute', right: '0.625rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
              <X size={13} />
            </button>
          )}
        </div>

        {/* Customer grid */}
        {isLoading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.75rem' }}>
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 110, borderRadius: 12 }} />)}
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-disabled)' }}>
            <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📒</div>
            {search ? `No customer matching "${search}"` : 'No entries yet — click New Entry to start'}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.75rem' }}>
            {filtered.map(([name, data]) => {
              const balance = data.credit - data.debit;
              return (
                <motion.div key={name}
                  whileHover={{ scale: 1.02, y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setSelectedCustomer(name)}
                  className="glass"
                  style={{ padding: '1.125rem', cursor: 'pointer' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
                    <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--accent, #6366f1)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '1rem', color: '#fff' }}>
                      {name[0].toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{data.entries.length} entries</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 800, fontSize: '1.05rem', color: balance >= 0 ? '#4ADE80' : '#FCA5A5', fontFamily: 'Plus Jakarta Sans' }}>
                        {balance < 0 ? '−' : ''}{fmt(balance)}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.875rem', fontSize: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <TrendingUp size={12} style={{ color: '#4ADE80' }} />
                      <span style={{ color: '#4ADE80', fontWeight: 600 }}>+{fmt(data.credit)}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <TrendingDown size={12} style={{ color: '#FCA5A5' }} />
                      <span style={{ color: '#FCA5A5', fontWeight: 600 }}>−{fmt(data.debit)}</span>
                    </div>
                  </div>

                  {(data.credit + data.debit > 0) && (
                    <div style={{ display: 'flex', height: 3, borderRadius: 99, overflow: 'hidden', marginTop: '0.625rem', gap: 1 }}>
                      <div style={{ flex: data.credit, background: '#4ADE80', borderRadius: 99, minWidth: data.credit > 0 ? 4 : 0 }} />
                      <div style={{ flex: data.debit, background: '#FCA5A5', borderRadius: 99, minWidth: data.debit > 0 ? 4 : 0 }} />
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Customer detail drawer */}
      <AnimatePresence>
        {selectedCustomer && customerMap[selectedCustomer] && (
          <CustomerDrawer
            name={selectedCustomer}
            entries={customerMap[selectedCustomer].entries}
            onClose={() => setSelectedCustomer(null)}
            onAddEntry={() => { setEntryFor(selectedCustomer); setShowEntry(true); setSelectedCustomer(null); }}
          />
        )}
      </AnimatePresence>

      {/* Entry modal */}
      <AnimatePresence>
        {showEntry && (
          <EntryModal
            customer={entryFor}
            onClose={() => setShowEntry(false)}
            onSuccess={() => qc.invalidateQueries({ queryKey: ['ledger'] })}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
