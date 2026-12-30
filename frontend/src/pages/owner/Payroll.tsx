import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronUp,
  History, Loader2, Plus, Search, Trash2, Users, Wallet, X,
} from 'lucide-react';
import {
  MONTH_NAMES_SHORT as MONTH_NAMES,
  formatCurrency,
  payrollApi,
  toLocalDateStr,
  useScrollLock,
} from '@/lib';
import { WorkingDaysPortal } from '@/features/attendance';

type PaymentMethod = 'CASH' | 'UPI' | 'BANK';
type StatusFilter = 'ALL' | 'UNPAID' | 'PARTIAL' | 'PAID' | 'ADVANCE';

interface SalaryPaymentRow {
  id: string;
  staffId: string;
  amount: number;
  paidAt: string;
  method: string;
  note?: string | null;
  staff?: {
    id: string;
    firstName: string;
    lastName: string;
    designation?: string | null;
  };
}

interface StaffSummaryRow {
  staff: {
    id: string;
    firstName: string;
    lastName: string;
    designation?: string | null;
    phone?: string | null;
    baseSalary: number;
  };
  attendance: {
    present: number;
    absent: number;
    late: number;
    halfDay: number;
    leave: number;
    markedDays: number;
    workingDays: number;
  };
  monthlySalary: number;
  deductions: number;
  earnedThisMonth: number;
  paidThisMonth: number;
  remainingThisMonth: number;
  advanceThisMonth: number;
  totalPaidAllTime: number;
  paymentCount: number;
  status: 'PAID' | 'PARTIAL' | 'ADVANCE' | 'UNPAID';
  payments: SalaryPaymentRow[];
}

const STATUS_STYLE: Record<StaffSummaryRow['status'], { label: string; bg: string; color: string }> = {
  PAID: { label: 'Paid', bg: 'var(--success-bg)', color: 'var(--success)' },
  PARTIAL: { label: 'Partial', bg: 'var(--warning-bg, rgba(217,119,6,0.12))', color: 'var(--warning, #b45309)' },
  ADVANCE: { label: 'Advance', bg: 'rgba(14,116,144,0.12)', color: '#0e7490' },
  UNPAID: { label: 'Unpaid', bg: 'var(--bg-overlay)', color: 'var(--text-muted)' },
};

const METHOD_OPTIONS: Array<{ key: PaymentMethod; label: string }> = [
  { key: 'CASH', label: 'Cash' },
  { key: 'UPI', label: 'UPI' },
  { key: 'BANK', label: 'Bank' },
];

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

// ─── Pay Staff Modal (any amount, any date) ──────────────────
function PayStaffModal({
  staffList,
  initialStaffId,
  onClose,
  onSaved,
}: {
  staffList: StaffSummaryRow[];
  initialStaffId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [staffId, setStaffId] = useState(initialStaffId || staffList[0]?.staff.id || '');
  useScrollLock(true);
  const [amount, setAmount] = useState('');
  const [paidAt, setPaidAt] = useState(toLocalDateStr());
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const selected = staffList.find((r) => r.staff.id === staffId);

  const mutation = useMutation({
    mutationFn: () =>
      payrollApi.recordPayment({
        staffId,
        amount: Number(amount),
        paidAt,
        method,
        note: note.trim() || undefined,
      }),
    onSuccess: () => {
      onSaved();
      onClose();
    },
    onError: (err: any) => {
      setError(err.response?.data?.error || 'Could not record payment. Try again.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!staffId) return setError('Select a staff member');
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) return setError('Enter a valid amount greater than ₹0');
    mutation.mutate();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 1200,
        background: 'rgba(15, 25, 18, 0.45)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem',
        overscrollBehavior: 'contain',
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%', maxWidth: 440,
          maxHeight: '90dvh',
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          WebkitOverflowScrolling: 'touch',
          background: 'var(--bg-raised, #fff)',
          border: '1px solid var(--border)',
          borderRadius: 16,
          padding: '1.25rem',
          boxShadow: '0 20px 50px rgba(0,0,0,0.18)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Record Salary Payment</h3>
            <p style={{ margin: '0.15rem 0 0', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              Add any partial amount, advance, or final balance
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
          {error && (
            <div style={{ padding: '0.55rem 0.75rem', borderRadius: 8, background: 'var(--error-bg)', border: '1px solid var(--error-border)', color: 'var(--error)', fontSize: '0.8rem' }}>
              {error}
            </div>
          )}

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="input-label">Staff Member</label>
            <select
              className="input"
              value={staffId}
              onChange={(e) => { setStaffId(e.target.value); setAmount(''); }}
            >
              {staffList.map((r) => (
                <option key={r.staff.id} value={r.staff.id}>
                  {r.staff.firstName} {r.staff.lastName}
                  {r.remainingThisMonth > 0
                    ? ` (Due: ${formatCurrency(r.remainingThisMonth)})`
                    : r.advanceThisMonth > 0
                      ? ` (Advance: ${formatCurrency(r.advanceThisMonth)})`
                      : ' (Paid)'}
                </option>
              ))}
            </select>
            {selected && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                <span>Earned: <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(selected.earnedThisMonth)}</strong></span>
                <span>Paid: <strong style={{ color: 'var(--success)' }}>{formatCurrency(selected.paidThisMonth)}</strong></span>
                <span>
                  {selected.advanceThisMonth > 0 ? (
                    <>Advance: <strong style={{ color: '#0e7490' }}>{formatCurrency(selected.advanceThisMonth)}</strong></>
                  ) : (
                    <>Due: <strong style={{ color: 'var(--accent)' }}>{formatCurrency(selected.remainingThisMonth)}</strong></>
                  )}
                </span>
              </div>
            )}
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="input-label">Amount Given (₹)</label>
            <input
              className="input"
              type="number"
              inputMode="decimal"
              min="1"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={selected && selected.remainingThisMonth > 0 ? String(selected.remainingThisMonth) : 'e.g. 2000'}
              autoFocus
              style={{ fontSize: '1.1rem', fontWeight: 700 }}
            />
            <div style={{ display: 'flex', gap: '0.375rem', flexWrap: 'wrap', marginTop: '0.45rem' }}>
              {selected && selected.remainingThisMonth > 0 && (
                <button
                  type="button"
                  onClick={() => setAmount(String(selected.remainingThisMonth))}
                  style={{
                    padding: '0.2rem 0.55rem', borderRadius: 999, fontSize: '0.7rem', fontWeight: 600,
                    border: '1px solid var(--accent)', background: 'var(--accent-subtle)', color: 'var(--accent)', cursor: 'pointer',
                  }}
                >
                  Full Due ({formatCurrency(selected.remainingThisMonth)})
                </button>
              )}
              {[1000, 2000, 5000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmount(String(val))}
                  style={{
                    padding: '0.2rem 0.55rem', borderRadius: 999, fontSize: '0.7rem', fontWeight: 600,
                    border: '1px solid var(--border)', background: 'var(--bg-overlay)', color: 'var(--text-secondary)', cursor: 'pointer',
                  }}
                >
                  ₹{val.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Date</label>
              <input className="input" type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Method</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.25rem', background: 'var(--bg-overlay)', border: '1px solid var(--border)', borderRadius: 8, padding: '0.2rem', height: 40 }}>
                {METHOD_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setMethod(opt.key)}
                    style={{
                      border: 'none', borderRadius: 6, fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer',
                      background: method === opt.key ? 'var(--accent)' : 'transparent',
                      color: method === opt.key ? '#fff' : 'var(--text-muted)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="input-label">Note (Optional)</label>
            <input
              className="input"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Advance, Mid-month, Festival..."
              maxLength={200}
            />
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '0.25rem' }}>
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary-owner" disabled={mutation.isPending}>
              {mutation.isPending ? <><Loader2 size={15} className="animate-spin" /> Saving...</> : 'Save Payment'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

// ─── Main Flexible Payroll Page ──────────────────────────────
export default function PayrollPage() {
  const qc = useQueryClient();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [tab, setTab] = useState<'balances' | 'history'>('balances');
  const [historyAllTime, setHistoryAllTime] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [expandedStaffId, setExpandedStaffId] = useState<string | null>(null);
  const [payModalStaffId, setPayModalStaffId] = useState<string | null>(null);
  const [showWorkingDaysModal, setShowWorkingDaysModal] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const { data: summaryData, isLoading } = useQuery({
    queryKey: ['payroll-summary', month, year],
    queryFn: () => payrollApi.summary(month, year).then((r) => r.data),
  });

  const { data: historyData, isLoading: historyLoading } = useQuery({
    queryKey: ['payroll-payments', historyAllTime ? 'all' : `${year}-${month}`],
    queryFn: () =>
      payrollApi
        .payments(historyAllTime ? { allTime: true, limit: 300 } : { month, year, limit: 300 })
        .then((r) => r.data),
    enabled: tab === 'history',
  });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['payroll-summary'] });
    qc.invalidateQueries({ queryKey: ['payroll-payments'] });
  };

  const deleteMutation = useMutation({
    mutationFn: (id: string) => payrollApi.deletePayment(id),
    onMutate: (id) => setDeletingId(id),
    onSettled: () => setDeletingId(null),
    onSuccess: invalidateAll,
  });

  const handleDelete = (payment: SalaryPaymentRow) => {
    if (!window.confirm(`Delete payment of ${formatCurrency(payment.amount)} on ${formatShortDate(payment.paidAt)}?`)) return;
    deleteMutation.mutate(payment.id);
  };

  const staffRows: StaffSummaryRow[] = summaryData?.staff || [];
  const totals = summaryData?.totals || {
    staffCount: 0, totalMonthlySalary: 0, totalEarned: 0, totalPaid: 0, totalRemaining: 0, totalAdvance: 0, paymentCount: 0,
  };
  const workingDays: number = summaryData?.workingDays || 0;

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staffRows.filter((r) => {
      const name = `${r.staff.firstName} ${r.staff.lastName} ${r.staff.designation || ''}`.toLowerCase();
      const matchSearch = !q || name.includes(q);
      const matchStatus = statusFilter === 'ALL' || r.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [staffRows, search, statusFilter]);

  const historyRows: SalaryPaymentRow[] = useMemo(() => {
    const list: SalaryPaymentRow[] = historyData?.data || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((p) => {
      const text = `${p.staff?.firstName || ''} ${p.staff?.lastName || ''} ${p.note || ''} ${p.method}`.toLowerCase();
      return text.includes(q);
    });
  }, [historyData, search]);

  const prevMonth = () => {
    if (month === 1) { setMonth(12); setYear((y) => y - 1); }
    else setMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (month === 12) { setMonth(1); setYear((y) => y + 1); }
    else setMonth((m) => m + 1);
  };

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'clip' }}>
      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', width: '100%', maxWidth: '100%', minWidth: 0 }}>

        {/* Top Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: 'var(--bg-overlay)', border: '1px solid var(--border)', borderRadius: 8, padding: '0.25rem 0.4rem' }}>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={prevMonth} style={{ width: 28, height: 28 }} aria-label="Previous month">
              <ChevronLeft size={14} />
            </button>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '0.875rem', minWidth: 88, textAlign: 'center' }}>
              {MONTH_NAMES[month - 1]} {year}
            </span>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={nextMonth} style={{ width: 28, height: 28 }} aria-label="Next month">
              <ChevronRight size={14} />
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setShowWorkingDaysModal(true)}
              style={{ background: 'var(--bg-raised)', border: '1px solid var(--border)', fontWeight: 600, fontSize: '0.8rem', height: 34, borderRadius: 8 }}
            >
              <CalendarDays size={14} style={{ color: 'var(--accent)' }} /> {workingDays ? `${workingDays}d` : 'Work Days'}
            </button>
            <button
              className="btn btn-primary-owner btn-sm"
              disabled={staffRows.length === 0}
              onClick={() => setPayModalStaffId(staffRows[0]?.staff.id || '')}
              style={{ height: 34, fontSize: '0.8rem' }}
            >
              <Plus size={14} /> Pay Staff
            </button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="responsive-stat-4">
          {[
            { label: 'Earned', value: formatCurrency(totals.totalEarned), icon: Users, color: 'var(--text-primary)' },
            { label: 'Paid So Far', value: formatCurrency(totals.totalPaid), icon: Wallet, color: 'var(--success)' },
            {
              label: totals.totalAdvance > 0 && totals.totalRemaining === 0 ? 'Extra Advance' : 'Remaining Due',
              value: formatCurrency(totals.totalRemaining > 0 ? totals.totalRemaining : totals.totalAdvance),
              icon: Wallet,
              color: totals.totalRemaining > 0 ? 'var(--accent)' : '#0e7490',
            },
            { label: 'Payouts', value: String(totals.paymentCount), icon: History, color: 'var(--text-secondary)' },
          ].map(({ label, value, icon: Icon, color }) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass-owner"
              style={{ padding: '0.55rem 0.7rem', background: 'var(--bg-raised)', borderColor: 'var(--border)' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.15rem', fontWeight: 600 }}>{label}</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, fontFamily: 'var(--font-display)', color }}>{value}</div>
                </div>
                <Icon size={18} color={color} style={{ opacity: 0.55 }} />
              </div>
            </motion.div>
          ))}
        </div>

        {/* Tabs + Search */}
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', background: 'var(--bg-overlay)', border: '1px solid var(--border)', borderRadius: 10, padding: '0.2rem' }}>
            <button
              onClick={() => setTab('balances')}
              style={{
                padding: '0.35rem 0.8rem', borderRadius: 7, border: 'none', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer',
                background: tab === 'balances' ? 'var(--bg-raised)' : 'transparent',
                color: tab === 'balances' ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              Staff Balances
            </button>
            <button
              onClick={() => setTab('history')}
              style={{
                padding: '0.35rem 0.8rem', borderRadius: 7, border: 'none', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer',
                background: tab === 'history' ? 'var(--bg-raised)' : 'transparent',
                color: tab === 'history' ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              Payment History
            </button>
          </div>

          <div className="gg-search" style={{ flex: '1 1 160px', maxWidth: 240 }}>
            <Search size={13} className="gg-search-icon" />
            <input
              className="gg-search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'balances' ? 'Search staff...' : 'Search note or staff...'}
            />
            {search && (
              <button type="button" className="gg-search-clear" onClick={() => setSearch('')} aria-label="Clear search">
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* ─── TAB 1: STAFF BALANCES ─────────────────────────── */}
        {tab === 'balances' && (
          <>
            <div style={{ display: 'flex', gap: '0.375rem', flexWrap: 'wrap' }}>
              {(['ALL', 'UNPAID', 'PARTIAL', 'PAID', 'ADVANCE'] as StatusFilter[]).map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  style={{
                    padding: '0.28rem 0.65rem', borderRadius: 999, fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer',
                    border: `1px solid ${statusFilter === st ? 'var(--accent)' : 'var(--border)'}`,
                    background: statusFilter === st ? 'var(--accent)' : 'var(--bg-raised)',
                    color: statusFilter === st ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  {st === 'ALL' ? 'All' : STATUS_STYLE[st].label}
                </button>
              ))}
            </div>

            {isLoading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="skeleton" style={{ height: 112, borderRadius: 12 }} />
                ))}
              </div>
            ) : filteredStaff.length === 0 ? (
              <div className="glass-owner" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                {staffRows.length === 0
                  ? 'No active staff members yet. Add staff first to track salary payments.'
                  : 'No staff members match the current filter.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                {filteredStaff.map((row) => {
                  const pct = row.earnedThisMonth > 0
                    ? Math.min(100, Math.round((row.paidThisMonth / row.earnedThisMonth) * 100))
                    : row.paidThisMonth > 0 ? 100 : 0;
                  const badge = STATUS_STYLE[row.status];
                  const expanded = expandedStaffId === row.staff.id;

                  return (
                    <div
                      key={row.staff.id}
                      className="glass-owner"
                      style={{ padding: '0.9rem 1rem', background: 'var(--bg-raised)', border: '1px solid var(--border)', borderRadius: 12 }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.65rem', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                          <div style={{
                            width: 38, height: 38, borderRadius: '50%',
                            background: 'linear-gradient(135deg, var(--accent), var(--accent-dark))',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontWeight: 700, fontSize: '0.78rem', color: '#fff', flexShrink: 0,
                          }}>
                            {row.staff.firstName[0]}{row.staff.lastName[0]}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                              <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>{row.staff.firstName} {row.staff.lastName}</span>
                              <span style={{ padding: '0.12rem 0.5rem', borderRadius: 999, fontSize: '0.66rem', fontWeight: 700, background: badge.bg, color: badge.color }}>
                                {badge.label}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
                              {row.staff.designation || 'Staff'} · {row.attendance.present}/{row.attendance.workingDays}d present
                              {row.deductions > 0 ? ` · -${formatCurrency(row.deductions)} deduction` : ''}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <button
                            className="btn btn-primary-owner btn-sm"
                            onClick={() => setPayModalStaffId(row.staff.id)}
                            style={{ height: 32, fontSize: '0.76rem' }}
                          >
                            <Plus size={13} /> Pay
                          </button>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => setExpandedStaffId(expanded ? null : row.staff.id)}
                            style={{ height: 32, fontSize: '0.74rem', border: '1px solid var(--border)' }}
                          >
                            {row.paymentCount} {row.paymentCount === 1 ? 'payout' : 'payouts'}
                            {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          </button>
                        </div>
                      </div>

                      {/* Numbers Row */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', marginTop: '0.75rem', padding: '0.55rem 0.7rem', borderRadius: 9, background: 'var(--bg-overlay)' }}>
                        <div>
                          <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)', fontWeight: 600 }}>Earned</div>
                          <div style={{ fontSize: '0.88rem', fontWeight: 700 }}>{formatCurrency(row.earnedThisMonth)}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)', fontWeight: 600 }}>Paid</div>
                          <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--success)' }}>{formatCurrency(row.paidThisMonth)}</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                            {row.advanceThisMonth > 0 ? 'Advance Taken' : 'Remaining'}
                          </div>
                          <div style={{ fontSize: '0.9rem', fontWeight: 800, color: row.advanceThisMonth > 0 ? '#0e7490' : row.remainingThisMonth > 0 ? 'var(--accent)' : 'var(--success)' }}>
                            {formatCurrency(row.advanceThisMonth > 0 ? row.advanceThisMonth : row.remainingThisMonth)}
                          </div>
                        </div>
                      </div>

                      {/* Thin progress bar */}
                      <div style={{ height: 5, borderRadius: 999, background: 'var(--bg-overlay)', marginTop: '0.55rem', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${pct}%`,
                            height: '100%',
                            borderRadius: 999,
                            background: row.status === 'ADVANCE' ? '#0e7490' : 'var(--success)',
                            transition: 'width 0.25s ease',
                          }}
                        />
                      </div>

                      {/* Expandable list of individual partial payouts */}
                      <AnimatePresence>
                        {expanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            style={{ overflow: 'hidden' }}
                          >
                            <div style={{ marginTop: '0.75rem', paddingTop: '0.65rem', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                              {row.payments.length === 0 ? (
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', padding: '0.4rem 0' }}>
                                  No payments recorded in {MONTH_NAMES[month - 1]} {year} yet.
                                </div>
                              ) : (
                                row.payments.map((p) => (
                                  <div
                                    key={p.id}
                                    style={{
                                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem',
                                      padding: '0.45rem 0.65rem', borderRadius: 8, background: 'var(--bg-overlay)', fontSize: '0.8rem',
                                    }}
                                  >
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{ fontWeight: 600 }}>
                                        {formatShortDate(p.paidAt)}
                                        <span style={{ marginLeft: '0.4rem', fontSize: '0.65rem', padding: '0.1rem 0.4rem', borderRadius: 4, background: 'var(--bg-raised)', color: 'var(--text-secondary)', fontWeight: 700 }}>
                                          {p.method}
                                        </span>
                                      </div>
                                      {p.note && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>{p.note}</div>}
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                                      <strong style={{ color: 'var(--success)' }}>{formatCurrency(p.amount)}</strong>
                                      <button
                                        className="btn btn-ghost btn-icon btn-sm"
                                        disabled={deletingId === p.id}
                                        onClick={() => handleDelete(p)}
                                        title="Delete payment"
                                        style={{ color: 'var(--error)', width: 28, height: 28 }}
                                      >
                                        {deletingId === p.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                                      </button>
                                    </div>
                                  </div>
                                ))
                              )}
                              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textAlign: 'right', marginTop: '0.15rem' }}>
                                Total paid all time: {formatCurrency(row.totalPaidAllTime)}
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ─── TAB 2: PAYMENT HISTORY ────────────────────────── */}
        {tab === 'history' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                <button
                  onClick={() => setHistoryAllTime(false)}
                  style={{
                    padding: '0.25rem 0.65rem', borderRadius: 999, fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer',
                    border: `1px solid ${!historyAllTime ? 'var(--accent)' : 'var(--border)'}`,
                    background: !historyAllTime ? 'var(--accent)' : 'var(--bg-raised)',
                    color: !historyAllTime ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  {MONTH_NAMES[month - 1]} {year}
                </button>
                <button
                  onClick={() => setHistoryAllTime(true)}
                  style={{
                    padding: '0.25rem 0.65rem', borderRadius: 999, fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer',
                    border: `1px solid ${historyAllTime ? 'var(--accent)' : 'var(--border)'}`,
                    background: historyAllTime ? 'var(--accent)' : 'var(--bg-raised)',
                    color: historyAllTime ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  All Time
                </button>
              </div>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--success)' }}>
                Total: {formatCurrency(historyRows.reduce((s, p) => s + p.amount, 0))}
              </span>
            </div>

            {historyLoading ? (
              Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 64, borderRadius: 10 }} />)
            ) : historyRows.length === 0 ? (
              <div className="glass-owner" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                No salary payments recorded for this period yet.
              </div>
            ) : (
              historyRows.map((p) => (
                <div
                  key={p.id}
                  className="glass-owner"
                  style={{
                    padding: '0.75rem 0.9rem', background: 'var(--bg-raised)', border: '1px solid var(--border)',
                    borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                      {p.staff?.firstName} {p.staff?.lastName}
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '0.15rem', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <span>{formatShortDate(p.paidAt)}</span>
                      <span style={{ padding: '0.08rem 0.38rem', borderRadius: 4, background: 'var(--bg-overlay)', fontSize: '0.66rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                        {p.method}
                      </span>
                      {p.note && <span>· {p.note}</span>}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '0.96rem', color: 'var(--success)' }}>
                      {formatCurrency(p.amount)}
                    </span>
                    <button
                      className="btn btn-ghost btn-icon btn-sm"
                      disabled={deletingId === p.id}
                      onClick={() => handleDelete(p)}
                      title="Delete payment"
                      style={{ color: 'var(--error)', width: 28, height: 28 }}
                    >
                      {deletingId === p.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={13} />}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Pay Staff Modal */}
      <AnimatePresence>
        {payModalStaffId !== null && (
          <PayStaffModal
            staffList={staffRows}
            initialStaffId={payModalStaffId}
            onClose={() => setPayModalStaffId(null)}
            onSaved={invalidateAll}
          />
        )}
      </AnimatePresence>

      {/* Working Days Modal */}
      <AnimatePresence>
        {showWorkingDaysModal && (
          <WorkingDaysPortal
            isModal
            initialYear={year}
            initialMonth={month}
            onClose={() => setShowWorkingDaysModal(false)}
            onSaved={invalidateAll}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
