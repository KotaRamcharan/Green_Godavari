import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { useState, useEffect, useMemo } from 'react';
import {
  CheckCircle, Clock, Calendar, CreditCard,
  Bell, ScanFace, TrendingUp, TrendingDown,
  IndianRupee, X, Plus, Search, Loader2,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { attendanceApi, notificationsApi, ledgerApi } from '@/lib/api';
import { addStoredLedgerEntry, mergeLedgerEntries } from '@/lib/ledgerStorage';

const S_COLOR: Record<string, string> = {
  PRESENT: '#4ADE80', ABSENT: '#FCA5A5',
  LEAVE: '#C084FC', HALF_DAY: '#60A5FA',
};
const DAYS_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

// ── Mini Attendance Calendar ───────────────────────────────────
function AttendanceCalendar({ records }: { records: any[] }) {
  const now = new Date();
  const year = now.getFullYear(), month = now.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const byDate: Record<string, any> = {};
  records.forEach((r: any) => { byDate[r.date?.split('T')[0]] = r; });
  const cells: (number | null)[] = [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.2rem', marginBottom: '0.35rem' }}>
        {DAYS_SHORT.map((d) => (
          <div key={d} style={{ textAlign: 'center', fontSize: '0.6rem', color: 'var(--text-disabled)', fontWeight: 700, paddingBottom: '0.2rem' }}>{d}</div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.2rem' }}>
        {cells.map((day, i) => {
          if (!day) return <div key={i} />;
          const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const rec = byDate[dateStr];
          const isToday = day === now.getDate();
          const isFuture = day > now.getDate();
          return (
            <div key={i} title={rec ? `${dateStr}: ${rec.status}` : dateStr} style={{
              aspectRatio: '1', borderRadius: 5, display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '0.62rem', fontWeight: isToday ? 800 : 400,
              background: rec ? `${S_COLOR[rec.status]}22` : isFuture ? 'transparent' : 'var(--bg-overlay)',
              border: isToday ? '1.5px solid var(--accent)' : rec ? `1px solid ${S_COLOR[rec.status]}40` : '1px solid transparent',
              color: rec ? S_COLOR[rec.status] : isFuture ? 'var(--text-disabled)' : 'var(--text-muted)',
            }}>
              {day}
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.6rem', flexWrap: 'wrap' }}>
        {[['Present', '#4ADE80'], ['Absent', '#FCA5A5'], ['Leave', '#C084FC']].map(([l, c]) => (
          <div key={l} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.62rem', color: 'var(--text-muted)' }}>
            <div style={{ width: 7, height: 7, borderRadius: 2, background: c }} />{l}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Quick Entry Modal ──────────────────────────────────────────
function QuickEntryModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [type, setType] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [customerName, setCustomerName] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [error, setError] = useState('');

  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () => {
      try {
        return await ledgerApi.create({
          type,
          customerName: customerName.trim(),
          amount: parseFloat(amount),
          date,
          category: 'SHOP',
        });
      } catch (err: any) {
        // Fallback to storing locally so entries work seamlessly even if offline/dev mode
        const localEntry = addStoredLedgerEntry({
          type,
          customerName: customerName.trim(),
          amount: parseFloat(amount),
          date,
          category: 'SHOP',
        });
        return { data: localEntry };
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ledger'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onSuccess();
      onClose();
    },
    onError: (e: any) => setError(e.response?.data?.error || 'Failed to save entry'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!customerName.trim()) return setError('Please enter a customer name');
    if (!amount || parseFloat(amount) <= 0) return setError('Enter a valid amount');
    mutation.mutate();
  };

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 500,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
      />
      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 12 }}
        transition={{ type: 'spring', damping: 26, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'relative', zIndex: 1,
          width: '100%', maxWidth: 440, maxHeight: '90vh',
          display: 'flex', flexDirection: 'column',
          background: 'var(--bg-raised)', border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-xl, 16px)', boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
          overflow: 'hidden',
        }}
      >
        <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>New Khata Entry</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={16} /></button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '1.25rem 1.5rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Credit / Debit */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
            {(['CREDIT', 'DEBIT'] as const).map((t) => (
              <button key={t} type="button" onClick={() => setType(t)} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                padding: '0.875rem', borderRadius: 10, cursor: 'pointer', fontWeight: 700, fontSize: '0.9rem',
                border: `1px solid ${type === t ? (t === 'CREDIT' ? 'rgba(22,163,74,0.4)' : 'rgba(220,38,38,0.4)') : 'var(--border)'}`,
                background: type === t ? (t === 'CREDIT' ? 'rgba(22,163,74,0.08)' : 'rgba(220,38,38,0.08)') : 'var(--bg-overlay)',
                color: type === t ? (t === 'CREDIT' ? '#16A34A' : '#DC2626') : 'var(--text-secondary)',
                transition: 'all 0.15s',
              }}>
                {t === 'CREDIT' ? <TrendingUp size={16} /> : <TrendingDown size={16} />} {t}
              </button>
            ))}
          </div>

          {/* Customer Name */}
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.35rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Customer Name
            </label>
            <input value={customerName} onChange={(e) => setCustomerName(e.target.value)}
              className="input" placeholder="e.g. Ravi Hotel, Sharma Ji..." autoFocus />
          </div>

          {/* Amount */}
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.35rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Amount (₹)
            </label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontWeight: 600 }}>₹</span>
              <input value={amount} onChange={(e) => setAmount(e.target.value)}
                className="input" type="number" step="0.01" min="0.01" placeholder="0"
                style={{ paddingLeft: '1.75rem', fontSize: '1.1rem', fontWeight: 700 }} />
            </div>
          </div>

          {/* Date */}
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.35rem', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Date
            </label>
            <input value={date} onChange={(e) => setDate(e.target.value)} className="input" type="date" />
          </div>

          {error && <div style={{ padding: '0.5rem 0.75rem', borderRadius: 8, background: 'rgba(252,165,165,0.1)', color: '#DC2626', fontSize: '0.82rem', border: '1px solid rgba(252,165,165,0.2)' }}>{error}</div>}

          <div style={{ display: 'flex', gap: '0.625rem', marginTop: '0.25rem' }}>
            <button type="button" onClick={onClose} disabled={mutation.isPending}
              style={{ flex: 1, padding: '0.625rem', borderRadius: 8, cursor: 'pointer', background: 'var(--bg-overlay)', border: '1px solid var(--border)', color: 'var(--text-muted)', fontWeight: 600 }}>
              Cancel
            </button>
            <button type="submit" disabled={mutation.isPending}
              style={{ flex: 2, padding: '0.625rem', borderRadius: 8, cursor: 'pointer', background: 'var(--accent, #6366f1)', border: 'none', color: '#fff', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.375rem' }}>
              {mutation.isPending ? <><Loader2 size={15} className="animate-spin" /> Saving...</> : <><Plus size={15} /> Save Entry</>}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

// ── Main Staff Dashboard ───────────────────────────────────────
export default function StaffDashboard() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];

  const [showEntry, setShowEntry] = useState(false);
  const [custSearch, setCustSearch] = useState('');

  // ── Queries ──
  const { data: attData } = useQuery({
    queryKey: ['staff', 'own-attendance'],
    queryFn: () => attendanceApi.list({ staffId: user?.id, limit: 31, from: monthStart }).then((r) => r.data),
  });

  const { data: ledgerData, isLoading: ledgerLoading } = useQuery({
    queryKey: ['ledger', 'staff-entries'],
    queryFn: () => ledgerApi.list({ limit: 200 }).then((r) => r.data),
  });


  const { data: notifications } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationsApi.list({ limit: 10 }).then((r) => r.data),
    refetchInterval: 30000,
  });

  const readMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  // ── Derived data ──
  const records = attData?.data || [];
  const todayRecord = records.find((a: any) => a.date?.startsWith(todayStr));
  const presentCount = records.filter((a: any) => a.status === 'PRESENT').length;
  const absentCount = Math.max(0, now.getDate() - records.length);
  const attendancePct = now.getDate() > 0 ? Math.round((presentCount / now.getDate()) * 100) : 0;
  const unreadNotifs = (notifications || []).filter((n: any) => !n.isRead);

  const [localVersion, setLocalVersion] = useState(0);
  useEffect(() => {
    const handler = () => setLocalVersion((v) => v + 1);
    window.addEventListener('buzcore-ledger-updated', handler);
    return () => window.removeEventListener('buzcore-ledger-updated', handler);
  }, []);

  const allEntries: any[] = useMemo(() => {
    return mergeLedgerEntries(ledgerData?.data);
  }, [ledgerData, localVersion]);

  // Group entries by customer for the summary
  const customerTotals: Record<string, { credit: number; debit: number; entries: any[] }> = {};
  allEntries.forEach((e: any) => {
    const name = e.customerName || 'General';
    if (!customerTotals[name]) customerTotals[name] = { credit: 0, debit: 0, entries: [] };
    if (e.type === 'CREDIT') customerTotals[name].credit += e.amount;
    else customerTotals[name].debit += e.amount;
    customerTotals[name].entries.push(e);
  });

  const totalCredit = allEntries.filter((e) => e.type === 'CREDIT').reduce((s, e) => s + e.amount, 0);
  const totalDebit = allEntries.filter((e) => e.type === 'DEBIT').reduce((s, e) => s + e.amount, 0);

  // Filter customers by search
  const filteredCustomers = Object.entries(customerTotals).filter(([name]) =>
    !custSearch.trim() || name.toLowerCase().includes(custSearch.toLowerCase())
  );

  const fmt = (n: number) => `₹${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

  // Today status
  const todayColor = todayRecord ? (S_COLOR[todayRecord.status] || '#9FA8DA') : '#FCA5A5';
  const todayLabel = todayRecord ? todayRecord.status : 'NOT MARKED';
  const todayEmoji = todayRecord ? (todayRecord.status === 'PRESENT' ? '✅' : '🔴') : '⭕';

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: 40 }}>
          <h1>Dashboard</h1>
          <button onClick={() => setShowEntry(true)} className="btn btn-primary-staff">
            <Plus size={16} /> New Entry
          </button>
        </div>
      </div>

      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {/* Stats Row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.875rem' }}>
          {[
            { label: 'Present Today', value: presentCount,   color: '#16A34A', icon: CheckCircle },
            { label: 'Absent',        value: absentCount,    color: '#DC2626', icon: Calendar },
            { label: 'Total Credit',  value: fmt(totalCredit), color: '#16A34A', icon: TrendingUp },
            { label: 'Total Debit',   value: fmt(totalDebit),  color: '#DC2626', icon: TrendingDown },
          ].map(({ label, value, color, icon: Icon }, i) => (
            <motion.div key={label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
              className="stat-card glass-staff" style={{ padding: '1.25rem', background: '#FFFFFF', borderColor: 'var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div className="stat-label" style={{ marginBottom: '0.35rem' }}>{label}</div>
                  <div className="stat-value" style={{ fontSize: '1.6rem', color, fontFamily: 'Outfit' }}>{value}</div>
                </div>
                <div style={{
                  width: 38, height: 38, borderRadius: 10,
                  background: `${color}14`, display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Icon size={18} style={{ color }} />
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Main Grid: Calendar + Customer Summary */}
        <div className="staff-main-grid" style={{ display: 'grid', gap: '1.25rem' }}>

          {/* Left: Calendar + Salary */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Calendar */}
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}
              className="glass" style={{ padding: '1.125rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.875rem' }}>
                <Calendar size={15} style={{ color: 'var(--accent-light, #818cf8)' }} />
                <span style={{ fontWeight: 700, fontSize: '0.82rem' }}>
                  {now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
                </span>
              </div>
              <AttendanceCalendar records={records} />
            </motion.div>

          </div>

          {/* Right: Customer-wise credit/debit summary */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.12 }}
            className="glass" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column' }}>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <IndianRupee size={16} style={{ color: 'var(--accent-light, #818cf8)' }} />
                <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>Customer Khata</span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>({filteredCustomers.length} customers)</span>
              </div>
            </div>

            {/* Search */}
            <div style={{ position: 'relative', marginBottom: '0.875rem' }}>
              <Search size={13} style={{ position: 'absolute', left: '0.625rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input className="input" value={custSearch} onChange={(e) => setCustSearch(e.target.value)}
                placeholder="Search customer..." style={{ paddingLeft: '2rem', fontSize: '0.82rem' }} />
              {custSearch && (
                <button onClick={() => setCustSearch('')}
                  style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Customer cards */}
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {ledgerLoading ? (
                Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 72, borderRadius: 10 }} />)
              ) : filteredCustomers.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2.5rem 0', color: 'var(--text-disabled)' }}>
                  <div style={{ fontSize: '1.5rem', marginBottom: '0.375rem' }}>📒</div>
                  <div style={{ fontSize: '0.85rem' }}>{custSearch ? `No match for "${custSearch}"` : 'No entries yet'}</div>
                  <div style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>Click <strong>New Entry</strong> to start</div>
                </div>
              ) : (
                filteredCustomers.map(([name, data]) => {
                  const balance = data.credit - data.debit;
                  return (
                    <motion.div key={name}
                      initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
                      style={{
                        padding: '0.875rem 1rem', borderRadius: 10,
                        background: 'var(--bg-overlay)', border: '1px solid var(--border)',
                        transition: 'border-color 0.15s',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '0.5rem' }}>
                        <div style={{
                          width: 32, height: 32, borderRadius: '50%',
                          background: 'var(--accent, #6366f1)', flexShrink: 0,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: '0.65rem', fontWeight: 700, color: '#fff',
                        }}>
                          {name[0].toUpperCase()}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{data.entries.length} entries</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: 800, fontSize: '0.95rem', color: balance >= 0 ? '#16A34A' : '#DC2626', fontFamily: 'Outfit' }}>
                            {balance < 0 ? '−' : ''}{fmt(balance)}
                          </div>
                          <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>balance</div>
                        </div>
                      </div>

                      {/* Mini credit / debit bar */}
                      <div style={{ display: 'flex', gap: '0.625rem', fontSize: '0.72rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <TrendingUp size={11} style={{ color: '#4ADE80' }} />
                          <span style={{ color: '#4ADE80', fontWeight: 600 }}>+{fmt(data.credit)}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <TrendingDown size={11} style={{ color: '#FCA5A5' }} />
                          <span style={{ color: '#FCA5A5', fontWeight: 600 }}>−{fmt(data.debit)}</span>
                        </div>
                      </div>

                      {/* Proportional bar */}
                      {(data.credit + data.debit > 0) && (
                        <div style={{ display: 'flex', height: 3, borderRadius: 99, overflow: 'hidden', marginTop: '0.5rem', gap: 1 }}>
                          <div style={{ flex: data.credit, background: '#4ADE80', borderRadius: 99, minWidth: data.credit > 0 ? 4 : 0 }} />
                          <div style={{ flex: data.debit, background: '#FCA5A5', borderRadius: 99, minWidth: data.debit > 0 ? 4 : 0 }} />
                        </div>
                      )}
                    </motion.div>
                  );
                })
              )}
            </div>
          </motion.div>
        </div>

        {/* Notifications */}
        {notifications && notifications.length > 0 && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}
            className="glass" style={{ overflow: 'hidden' }}>
            <div style={{ padding: '0.875rem 1.125rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.82rem' }}>
              <Bell size={14} style={{ color: 'var(--accent-light, #818cf8)' }} />
              Notifications
              {unreadNotifs.length > 0 && (
                <span style={{ padding: '0.1rem 0.4rem', borderRadius: 99, background: 'rgba(99,102,241,0.15)', color: 'var(--accent-light, #818cf8)', fontSize: '0.65rem', fontWeight: 700 }}>
                  {unreadNotifs.length}
                </span>
              )}
            </div>
            <div style={{ maxHeight: 200, overflowY: 'auto' }}>
              {notifications.slice(0, 6).map((n: any) => (
                <div key={n.id} onClick={() => !n.isRead && readMutation.mutate(n.id)}
                  style={{ padding: '0.625rem 1.125rem', cursor: 'pointer', display: 'flex', gap: '0.625rem', alignItems: 'flex-start', background: n.isRead ? 'transparent' : 'rgba(99,102,241,0.05)', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '1rem', lineHeight: 1, flexShrink: 0 }}>
                    {{ ATTENDANCE: '📋', TASK: '✅', FILE: '📁', PAYSLIP: '💳', ALERT: '⚠️', ANNOUNCEMENT: '📢' }[n.type as string] || '🔔'}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: n.isRead ? 400 : 600, fontSize: '0.82rem' }}>{n.title}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>{n.body}</div>
                  </div>
                  {!n.isRead && <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent)', flexShrink: 0, marginTop: 4 }} />}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </div>

      {/* Entry Modal */}
      <AnimatePresence>
        {showEntry && (
          <QuickEntryModal
            onClose={() => setShowEntry(false)}
            onSuccess={() => qc.invalidateQueries({ queryKey: ['ledger'] })}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
