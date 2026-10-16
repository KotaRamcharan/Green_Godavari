import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import {
  CheckCircle, Calendar, CreditCard,
  Bell, ScanFace, TrendingUp, TrendingDown,
  IndianRupee, X, Plus, Search, Loader2,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { attendanceApi, notificationsApi, ledgerApi } from '@/lib/api';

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
        {[['Present', '#4ADE80'], ['Late', '#FCD34D'], ['Absent', '#FCA5A5'], ['Leave', '#C084FC']].map(([l, c]) => (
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
          <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>New Khata Entry</div>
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

          {error && <div style={{ padding: '0.5rem 0.75rem', borderRadius: 8, background: 'rgba(252,165,165,0.1)', color: '#FCA5A5', fontSize: '0.82rem', border: '1px solid rgba(252,165,165,0.2)' }}>{error}</div>}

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
    </>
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

  const { data: payslip } = useQuery({
    queryKey: ['payroll', 'my-latest'],
    queryFn: () => payrollApi.myLatest().then((r) => r.data).catch(() => null),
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

  const allEntries: any[] = ledgerData?.data || [];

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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1>Hey, {user?.firstName} 👋</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
              {now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
          <button onClick={() => setShowEntry(true)}
            style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', padding: '0.625rem 1.125rem', borderRadius: 10, cursor: 'pointer', background: 'var(--accent, #6366f1)', border: 'none', color: '#fff', fontWeight: 700, fontSize: '0.875rem' }}>
            <Plus size={16} /> New Entry
          </button>
        </div>
      </div>

      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

        {/* Today's Attendance Banner */}
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          style={{ padding: '1.125rem 1.375rem', borderRadius: 14, background: `${todayColor}0a`, border: `1px solid ${todayColor}30`, display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ fontSize: '2rem', lineHeight: 1, flexShrink: 0 }}>{todayEmoji}</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>Today: <span style={{ color: todayColor }}>{todayLabel}</span></div>
            {todayRecord ? (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.2rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <span><Clock size={11} style={{ display: 'inline', marginRight: 2 }} /> In: <strong>{todayRecord.checkIn ? new Date(todayRecord.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</strong></span>
                {todayRecord.checkOut && <span>Out: <strong>{new Date(todayRecord.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong></span>}
                {todayRecord.method === 'FACE' && <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}><ScanFace size={11} /> Face scan</span>}
              </div>
            ) : <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Attendance marked by manager via face scan.</div>}
          </div>
          <div style={{ textAlign: 'center', flexShrink: 0 }}>
            <div style={{ fontSize: '1.375rem', fontWeight: 800, color: attendancePct >= 80 ? '#4ADE80' : attendancePct >= 60 ? '#FCD34D' : '#FCA5A5', fontFamily: 'Plus Jakarta Sans' }}>{attendancePct}%</div>
            <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>this month</div>
          </div>
        </motion.div>

        {/* Stats Row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem' }}>
          {[
            { label: 'Present',      value: presentCount,   color: '#4ADE80', icon: CheckCircle },
            { label: 'Absent',       value: absentCount,    color: '#FCA5A5', icon: Calendar },
            { label: 'Total Credit', value: fmt(totalCredit), color: '#4ADE80', icon: TrendingUp },
            { label: 'Total Debit',  value: fmt(totalDebit),  color: '#FCA5A5', icon: TrendingDown },
          ].map(({ label, value, color, icon: Icon }, i) => (
            <motion.div key={label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
              className="glass" style={{ padding: '0.875rem', borderColor: `${color}20` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '0.2rem' }}>{label}</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color, fontFamily: 'Plus Jakarta Sans' }}>{value}</div>
                </div>
                <Icon size={18} style={{ color, opacity: 0.45 }} />
              </div>
            </motion.div>
          ))}
        </div>

        {/* Main Grid: Calendar + Customer Summary */}
        <div style={{ display: 'grid', gridTemplateColumns: '340px 1fr', gap: '1.25rem' }}>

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

            {/* Latest payslip */}
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }}
              className="glass" style={{ padding: '1.125rem', borderColor: 'rgba(74,222,128,0.15)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <IndianRupee size={15} style={{ color: '#4ADE80' }} />
                <span style={{ fontWeight: 700, fontSize: '0.82rem' }}>Salary</span>
              </div>
              {payslip ? (
                <div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>
                    {new Date(payslip.year, payslip.month - 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
                  </div>
                  <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#4ADE80', fontFamily: 'Plus Jakarta Sans' }}>
                    {fmt(payslip.netSalary || (payslip.grossSalary - payslip.deductions - (payslip.taxAmount || 0)) || 0)}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Net Pay</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.375rem', marginTop: '0.625rem' }}>
                    {[
                      { l: 'Working Days', v: payslip.workingDays },
                      { l: 'Present', v: payslip.presentDays },
                      { l: 'Gross', v: fmt(payslip.grossSalary || 0) },
                      { l: 'Deductions', v: fmt(payslip.deductions || 0) },
                    ].map(({ l, v }) => (
                      <div key={l} style={{ padding: '0.35rem 0.5rem', borderRadius: 6, background: 'var(--bg-overlay)' }}>
                        <div style={{ fontSize: '0.58rem', color: 'var(--text-muted)' }}>{l}</div>
                        <div style={{ fontWeight: 600, fontSize: '0.78rem' }}>{v}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '1rem 0', color: 'var(--text-disabled)', fontSize: '0.82rem' }}>
                  <CreditCard size={24} style={{ display: 'block', margin: '0 auto 0.375rem', opacity: 0.3 }} />
                  No payslip yet
                </div>
              )}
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
                          <div style={{ fontWeight: 800, fontSize: '0.95rem', color: balance >= 0 ? '#4ADE80' : '#FCA5A5', fontFamily: 'Plus Jakarta Sans' }}>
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
