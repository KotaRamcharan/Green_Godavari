import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  TrendingUp, TrendingDown, Plus, X, Loader2,
  Hotel, ShoppingBag, Calendar, Search, User2,
  BookOpen, LayoutGrid, List, ArrowUpRight, ArrowDownLeft,
  BarChart3, ChevronDown, ChevronUp, Activity,
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip,
  CartesianGrid, AreaChart, Area, Legend,
} from 'recharts';
import { ledgerApi } from '@/lib/api';
import { addStoredLedgerEntry, mergeLedgerEntries } from '@/lib/ledgerStorage';

// ── Types ─────────────────────────────────────────────────────
type Category = 'ALL' | 'HOTELS' | 'SHOP';
type ViewMode = 'CARDS' | 'TABLE';

const CATEGORIES: { key: Category; label: string; icon: any; color: string; bg: string }[] = [
  { key: 'ALL',    label: 'All Khata', icon: BookOpen,    color: '#3E781D', bg: 'rgba(62,120,29,0.08)'  },
  { key: 'HOTELS', label: 'Hotels',    icon: Hotel,       color: '#3E781D', bg: 'rgba(62,120,29,0.08)'  },
  { key: 'SHOP',   label: 'Shop',      icon: ShoppingBag, color: '#C47E08', bg: 'rgba(232,156,21,0.1)'  },
];

// ── Customer Detail Drawer ─────────────────────────────────────
function CustomerDrawer({
  name, entries, onClose, onAddEntry,
}: { name: string; entries: any[]; onClose: () => void; onAddEntry: () => void }) {
  const totalCredit = entries.filter((e) => e.type === 'CREDIT').reduce((s, e) => s + e.amount, 0);
  const totalDebit  = entries.filter((e) => e.type === 'DEBIT').reduce((s, e) => s + e.amount, 0);
  const balance     = totalCredit - totalDebit;
  const fmt = (n: number) => `₹${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

  // Running balance in chronological order
  const sorted = [...entries].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  let running = 0;
  const withBal = sorted.map((e) => {
    running += e.type === 'CREDIT' ? e.amount : -e.amount;
    return { ...e, runningBalance: running };
  }).reverse();

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
          zIndex: 300, backdropFilter: 'blur(3px)',
        }}
      />
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 300 }}
        style={{
          position: 'fixed', right: 0, top: 0, bottom: 0, width: '100%', maxWidth: 460,
          background: '#FFFFFF', borderLeft: '1px solid var(--border)',
          zIndex: 301, display: 'flex', flexDirection: 'column',
          boxShadow: 'var(--shadow-xl)',
        }}
      >
        {/* Drawer Header */}
        <div style={{
          padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: 42, height: 42, borderRadius: 12,
              background: 'linear-gradient(135deg, #3E781D 0%, #2A5413 100%)',
              color: '#FFFFFF', display: 'flex', alignItems: 'center',
              justifyContent: 'center', fontWeight: 800, fontSize: '1.1rem',
              boxShadow: '0 4px 10px rgba(62,120,29,0.25)',
            }}>
              {name ? name[0].toUpperCase() : 'C'}
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--text-primary)' }}>{name}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {entries.length} recorded transaction{entries.length !== 1 ? 's' : ''}
              </div>
            </div>
          </div>
          <button onClick={onClose} className="btn btn-ghost btn-icon btn-sm">
            <X size={16} />
          </button>
        </div>

        {/* Drawer Summary Balance */}
        <div style={{
          padding: '1.25rem 1.5rem', background: 'var(--bg-overlay)',
          borderBottom: '1px solid var(--border)', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem',
        }}>
          <div style={{ background: '#FFFFFF', padding: '0.75rem', borderRadius: 8, border: '1px solid var(--border)' }}>
            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Credit</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#16A34A', marginTop: '0.2rem' }}>+{fmt(totalCredit)}</div>
          </div>
          <div style={{ background: '#FFFFFF', padding: '0.75rem', borderRadius: 8, border: '1px solid var(--border)' }}>
            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Debit</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#DC2626', marginTop: '0.2rem' }}>−{fmt(totalDebit)}</div>
          </div>
          <div style={{ background: '#FFFFFF', padding: '0.75rem', borderRadius: 8, border: '1px solid var(--border)' }}>
            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Balance</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 800, color: balance >= 0 ? '#16A34A' : '#DC2626', marginTop: '0.2rem' }}>
              {balance < 0 ? '−' : ''}{fmt(balance)}
            </div>
          </div>
        </div>

        {/* Action button */}
        <div style={{ padding: '0.875rem 1.5rem', borderBottom: '1px solid var(--border)' }}>
          <button
            onClick={onAddEntry}
            className="btn btn-primary-owner"
            style={{ width: '100%', justifyContent: 'center' }}
          >
            <Plus size={15} /> Add Entry for {name}
          </button>
        </div>

        {/* Transactions list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Transaction History
          </div>
          {withBal.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2.5rem 0', color: 'var(--text-disabled)' }}>
              No transactions recorded yet
            </div>
          ) : (
            withBal.map((e, i) => (
              <div
                key={e.id || i}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.75rem',
                  padding: '0.75rem', background: '#FFFFFF', borderRadius: 8,
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{
                  width: 32, height: 32, borderRadius: 8,
                  background: e.type === 'CREDIT' ? 'rgba(22,163,74,0.1)' : 'rgba(220,38,38,0.1)',
                  color: e.type === 'CREDIT' ? '#16A34A' : '#DC2626',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                }}>
                  {e.type === 'CREDIT' ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                    {new Date(e.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    {e.category === 'SHOP' ? 'Shop Khata' : 'Hotels Khata'}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{
                    fontWeight: 700, fontSize: '0.9rem',
                    color: e.type === 'CREDIT' ? '#16A34A' : '#DC2626',
                    fontFamily: 'Outfit',
                  }}>
                    {e.type === 'CREDIT' ? '+' : '−'} {fmt(e.amount)}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                    bal: {e.runningBalance < 0 ? '−' : ''}{fmt(e.runningBalance)}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </motion.div>
    </>
  );
}

// ── New Entry Modal ────────────────────────────────────────────
function EntryModal({
  defaultCategory, defaultCustomer, onClose, onSuccess, existingCustomers,
}: {
  defaultCategory: 'HOTELS' | 'SHOP';
  defaultCustomer?: string;
  onClose: () => void;
  onSuccess: () => void;
  existingCustomers: string[];
}) {
  const [type, setType] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [category, setCategory] = useState<'HOTELS' | 'SHOP'>(defaultCategory);
  const [customerName, setCustomerName] = useState(defaultCustomer || '');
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
          category,
        });
      } catch (err: any) {
        // Fallback to storing locally so entries work seamlessly even if offline/dev mode
        const localEntry = addStoredLedgerEntry({
          type,
          customerName: customerName.trim(),
          amount: parseFloat(amount),
          date,
          category,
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
    if (!defaultCustomer && !customerName.trim()) {
      setError('Please enter a customer name');
      return;
    }
    if (!amount || parseFloat(amount) <= 0) {
      setError('Please enter a valid amount');
      return;
    }
    mutation.mutate();
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 400,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '1rem', backdropFilter: 'blur(4px)',
        }}
      >
        <motion.div
          initial={{ scale: 0.96, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            width: '100%', maxWidth: 440, maxHeight: '90vh',
            display: 'flex', flexDirection: 'column',
            background: '#FFFFFF', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-xl)', overflow: 'hidden', boxShadow: 'var(--shadow-xl)',
          }}
        >
          {/* Header */}
          <div style={{
            padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            flexShrink: 0,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
              <div style={{
                width: 34, height: 34, borderRadius: 8,
                background: category === 'HOTELS' ? 'rgba(62,120,29,0.1)' : 'rgba(232,156,21,0.12)',
                color: category === 'HOTELS' ? '#3E781D' : '#C47E08',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                {category === 'HOTELS' ? <Hotel size={17} /> : <ShoppingBag size={17} />}
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                  {defaultCustomer ? `New Entry — ${defaultCustomer}` : 'New Khata Entry'}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  Record a credit or debit entry
                </div>
              </div>
            </div>
            <button onClick={onClose} className="btn btn-ghost btn-icon btn-sm">
              <X size={15} />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} style={{ padding: '1.25rem 1.5rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Credit / Debit toggle */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              {(['CREDIT', 'DEBIT'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                    padding: '0.85rem', borderRadius: 8, cursor: 'pointer',
                    border: `1px solid ${type === t
                      ? (t === 'CREDIT' ? 'rgba(22,163,74,0.4)' : 'rgba(220,38,38,0.4)')
                      : 'var(--border)'}`,
                    background: type === t
                      ? (t === 'CREDIT' ? 'rgba(22,163,74,0.08)' : 'rgba(220,38,38,0.08)')
                      : '#FFFFFF',
                    color: type === t
                      ? (t === 'CREDIT' ? '#16A34A' : '#DC2626')
                      : 'var(--text-secondary)',
                    fontWeight: 700, fontSize: '0.9rem', transition: 'all 0.15s',
                  }}
                >
                  {t === 'CREDIT' ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
                  {t}
                </button>
              ))}
            </div>

            {/* Category Toggle */}
            <div>
              <label className="input-label" style={{ marginBottom: '0.35rem' }}>Category</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                {[
                  { key: 'HOTELS', label: 'Hotels', icon: Hotel, color: '#3E781D', bg: 'rgba(62,120,29,0.08)' },
                  { key: 'SHOP',   label: 'Shop',   icon: ShoppingBag, color: '#C47E08', bg: 'rgba(232,156,21,0.1)' },
                ].map(({ key, label, icon: Icon, color, bg }) => {
                  const isSel = category === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCategory(key as any)}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                        padding: '0.625rem', borderRadius: 8, cursor: 'pointer',
                        border: `1px solid ${isSel ? color : 'var(--border)'}`,
                        background: isSel ? bg : '#FFFFFF',
                        color: isSel ? color : 'var(--text-secondary)',
                        fontWeight: isSel ? 700 : 500, fontSize: '0.85rem',
                      }}
                    >
                      <Icon size={14} /> {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Customer Name */}
            {!defaultCustomer && (
              <div className="form-group">
                <label className="input-label">
                  <User2 size={11} style={{ display: 'inline', marginRight: 4 }} />
                  Customer Name
                </label>
                <input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="input"
                  placeholder="e.g. Ravi Hotel, Sharma Traders..."
                  autoFocus
                  list="owner-customer-suggestions"
                />
                <datalist id="owner-customer-suggestions">
                  {existingCustomers.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            )}

            {/* Amount */}
            <div className="form-group">
              <label className="input-label">Amount (₹)</label>
              <div style={{ position: 'relative' }}>
                <span style={{
                  position: 'absolute', left: '0.75rem', top: '50%',
                  transform: 'translateY(-50%)', color: 'var(--text-muted)', fontWeight: 600,
                }}>₹</span>
                <input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0"
                  style={{ paddingLeft: '1.75rem', fontSize: '1.1rem', fontWeight: 700 }}
                  autoFocus={!!defaultCustomer}
                />
              </div>
            </div>

            {/* Date */}
            <div className="form-group">
              <label className="input-label">
                <Calendar size={11} style={{ display: 'inline', marginRight: 4 }} />
                Date
              </label>
              <input
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="input"
                type="date"
              />
            </div>

            {error && (
              <div style={{
                padding: '0.5rem 0.75rem', borderRadius: 8,
                background: 'rgba(220,38,38,0.08)', color: '#DC2626',
                fontSize: '0.8rem', border: '1px solid rgba(220,38,38,0.2)',
              }}>
                {error}
              </div>
            )}

            {/* Actions */}
            <div style={{ display: 'flex', gap: '0.625rem', marginTop: '0.25rem' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={onClose}
                style={{ flex: 1 }}
                disabled={mutation.isPending}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary-owner"
                style={{ flex: 2, justifyContent: 'center' }}
                disabled={mutation.isPending}
              >
                {mutation.isPending ? (
                  <><Loader2 size={15} className="animate-spin" /> Saving...</>
                ) : (
                  <><Plus size={15} /> Save Entry</>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

// ── Main Ledger Page ───────────────────────────────────────────
export default function LedgerPage() {
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const catParam = searchParams.get('category')?.toUpperCase();
  const activeCategory: Category =
    catParam === 'HOTELS' ? 'HOTELS' :
    catParam === 'SHOP' ? 'SHOP' :
    'ALL';

  const [viewMode, setViewMode] = useState<ViewMode>('CARDS');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'CREDIT' | 'DEBIT'>('ALL');

  // Day-to-Day Graph Controls
  const [timeRange, setTimeRange] = useState<'7D' | '14D' | '30D' | 'ALL'>('14D');
  const [graphType, setGraphType] = useState<'BAR' | 'AREA'>('BAR');
  const [showGraph, setShowGraph] = useState(true);

  // Modals & Drawers
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [entryForCustomer, setEntryForCustomer] = useState<string | undefined>(undefined);
  const [selectedCustomer, setSelectedCustomer] = useState<string | null>(null);

  // Fetch all ledger entries
  const { data, isLoading } = useQuery({
    queryKey: ['ledger', 'owner-all-entries'],
    queryFn: () => ledgerApi.list({ limit: 1000 }).then((r) => r.data).catch(() => ({ data: [] })),
  });

  const [localVersion, setLocalVersion] = useState(0);
  useEffect(() => {
    const handler = () => setLocalVersion((v) => v + 1);
    window.addEventListener('buzcore-ledger-updated', handler);
    return () => window.removeEventListener('buzcore-ledger-updated', handler);
  }, []);

  const allEntries: any[] = useMemo(() => {
    return mergeLedgerEntries(data?.data);
  }, [data, localVersion]);

  // Filter entries based on active Category
  const categoryEntries = useMemo(() => {
    return allEntries.filter((e: any) => {
      if (activeCategory === 'ALL') return true;
      return e.category === activeCategory;
    });
  }, [allEntries, activeCategory]);

  // Daily grouped data for Day-to-Day History Graph
  const dailyChartData = useMemo(() => {
    const dayMap: Record<string, {
      date: string;
      label: string;
      credit: number;
      debit: number;
      net: number;
      count: number;
    }> = {};

    categoryEntries.forEach((e: any) => {
      if (!e.date) return;
      const key = e.date.split('T')[0];
      if (!dayMap[key]) {
        const d = new Date(key);
        const label = isNaN(d.getTime()) ? key : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
        dayMap[key] = { date: key, label, credit: 0, debit: 0, net: 0, count: 0 };
      }
      if (e.type === 'CREDIT') {
        dayMap[key].credit += e.amount;
      } else {
        dayMap[key].debit += e.amount;
      }
      dayMap[key].net = dayMap[key].credit - dayMap[key].debit;
      dayMap[key].count += 1;
    });

    const sortedDays = Object.values(dayMap).sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    if (timeRange === '7D') return sortedDays.slice(-7);
    if (timeRange === '14D') return sortedDays.slice(-14);
    if (timeRange === '30D') return sortedDays.slice(-30);
    return sortedDays;
  }, [categoryEntries, timeRange]);

  // Highlights for Graph Strip
  const todayStr = new Date().toISOString().split('T')[0];
  const todayEntry = dailyChartData.find((d) => d.date === todayStr);
  const todayCredit = todayEntry?.credit || 0;
  const todayDebit = todayEntry?.debit || 0;

  const peakDay = useMemo(() => {
    if (!dailyChartData.length) return null;
    return dailyChartData.reduce((max, d) => (d.credit + d.debit > max.credit + max.debit ? d : max), dailyChartData[0]);
  }, [dailyChartData]);

  // Unique customer names for autocomplete / pills
  const existingCustomers = useMemo(() => {
    return [...new Set(allEntries.map((e) => e.customerName).filter(Boolean))];
  }, [allEntries]);

  // Group by customer
  const customerMap = useMemo(() => {
    const map: Record<string, { credit: number; debit: number; entries: any[]; category: string }> = {};
    categoryEntries.forEach((e: any) => {
      const name = e.customerName?.trim() || 'General Customer';
      if (!map[name]) {
        map[name] = { credit: 0, debit: 0, entries: [], category: e.category };
      }
      if (e.type === 'CREDIT') map[name].credit += e.amount;
      else map[name].debit += e.amount;
      map[name].entries.push(e);
    });
    return map;
  }, [categoryEntries]);

  // Filtered customer cards
  const filteredCustomers = useMemo(() => {
    return Object.entries(customerMap).filter(([name]) => {
      return !search.trim() || name.toLowerCase().includes(search.toLowerCase());
    });
  }, [customerMap, search]);

  // Filtered transaction entries (for table view)
  const filteredEntries = useMemo(() => {
    return categoryEntries.filter((e) => {
      const matchSearch =
        !search.trim() ||
        (e.customerName || '').toLowerCase().includes(search.toLowerCase());
      const matchType =
        typeFilter === 'ALL' || e.type === typeFilter;
      return matchSearch && matchType;
    });
  }, [categoryEntries, search, typeFilter]);

  // Calculate Running Balance for Table View
  const entriesWithRunningBalance = useMemo(() => {
    return [...filteredEntries].reverse().reduce<any[]>((acc, entry) => {
      const prev = acc.length > 0 ? acc[acc.length - 1].runningBalance : 0;
      const rb = entry.type === 'CREDIT' ? prev + entry.amount : prev - entry.amount;
      acc.push({ ...entry, runningBalance: rb });
      return acc;
    }, []).reverse();
  }, [filteredEntries]);

  // Summary Metrics
  const totalCredit = categoryEntries.filter((e) => e.type === 'CREDIT').reduce((s, e) => s + e.amount, 0);
  const totalDebit  = categoryEntries.filter((e) => e.type === 'DEBIT').reduce((s, e) => s + e.amount, 0);
  const netBalance  = totalCredit - totalDebit;

  const fmt = (n: number) => `₹${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

  const handleCategoryChange = (cat: Category) => {
    if (cat === 'ALL') {
      setSearchParams({});
    } else {
      setSearchParams({ category: cat });
    }
    setSearch('');
  };

  return (
    <div>
      {/* ── Page Header ───────────────────────────────── */}
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: 40, height: 40, borderRadius: 10,
              background: activeCategory === 'SHOP' ? 'rgba(232,156,21,0.12)' : 'rgba(62,120,29,0.1)',
              border: `1px solid ${activeCategory === 'SHOP' ? '#E89C1540' : '#3E781D30'}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              {activeCategory === 'SHOP' ? (
                <ShoppingBag size={20} style={{ color: '#C47E08' }} />
              ) : activeCategory === 'HOTELS' ? (
                <Hotel size={20} style={{ color: '#3E781D' }} />
              ) : (
                <BookOpen size={20} style={{ color: '#3E781D' }} />
              )}
            </div>
            <div>
              <h1 style={{ fontSize: '1.25rem', fontWeight: 800 }}>
                Khata Ledger {activeCategory === 'HOTELS' ? '— Hotels' : activeCategory === 'SHOP' ? '— Shop' : ''}
              </h1>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              onClick={() => {
                setEntryForCustomer(undefined);
                setShowEntryModal(true);
              }}
              className="btn btn-primary-owner"
            >
              <Plus size={16} /> New Entry
            </button>
          </div>
        </div>
      </div>

      {/* ── Page Body ─────────────────────────────────── */}
      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

        {/* ── Top Category Switcher Tabs ─────────────── */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexWrap: 'wrap', gap: '0.75rem',
        }}>
          {/* Category Tabs */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {CATEGORIES.map(({ key, label, icon: Icon, color, bg }) => {
              const isActive = activeCategory === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleCategoryChange(key)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.45rem',
                    padding: '0.5rem 0.95rem', borderRadius: 8, cursor: 'pointer',
                    fontSize: '0.85rem', fontWeight: isActive ? 700 : 500,
                    border: `1px solid ${isActive ? color : 'var(--border)'}`,
                    background: isActive ? bg : '#FFFFFF',
                    color: isActive ? color : 'var(--text-secondary)',
                    boxShadow: isActive ? 'var(--shadow-sm)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <Icon size={15} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* View mode switcher */}
          <div style={{
            display: 'flex', background: 'var(--bg-overlay)', padding: '3px',
            borderRadius: 8, border: '1px solid var(--border)',
          }}>
            <button
              onClick={() => setViewMode('CARDS')}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.35rem',
                padding: '0.35rem 0.75rem', borderRadius: 6, border: 'none',
                cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600,
                background: viewMode === 'CARDS' ? '#FFFFFF' : 'transparent',
                color: viewMode === 'CARDS' ? '#3E781D' : 'var(--text-muted)',
                boxShadow: viewMode === 'CARDS' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              <LayoutGrid size={13} /> Customers
            </button>
            <button
              onClick={() => setViewMode('TABLE')}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.35rem',
                padding: '0.35rem 0.75rem', borderRadius: 6, border: 'none',
                cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600,
                background: viewMode === 'TABLE' ? '#FFFFFF' : 'transparent',
                color: viewMode === 'TABLE' ? '#3E781D' : 'var(--text-muted)',
                boxShadow: viewMode === 'TABLE' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              <List size={13} /> Ledger Table
            </button>
          </div>
        </div>

        {/* ── KPI Summary Cards ───────────────────────── */}
        <div className="responsive-stat-3">
          {[
            {
              label: 'Total Credit',
              value: totalCredit,
              color: '#16A34A',
              bg: 'rgba(22,163,74,0.06)',
              icon: TrendingUp,
              badge: `${categoryEntries.filter((e) => e.type === 'CREDIT').length} entries`,
            },
            {
              label: 'Total Debit',
              value: totalDebit,
              color: '#DC2626',
              bg: 'rgba(220,38,38,0.06)',
              icon: TrendingDown,
              badge: `${categoryEntries.filter((e) => e.type === 'DEBIT').length} entries`,
            },
            {
              label: 'Net Balance',
              value: netBalance,
              color: netBalance >= 0 ? '#16A34A' : '#DC2626',
              bg: netBalance >= 0 ? 'rgba(22,163,74,0.06)' : 'rgba(220,38,38,0.06)',
              icon: netBalance >= 0 ? TrendingUp : TrendingDown,
              badge: netBalance >= 0 ? 'Surplus' : 'Receivable',
            },
          ].map(({ label, value, color, bg, icon: Icon, badge }) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass"
              style={{
                padding: '1.125rem 1.25rem',
                background: '#FFFFFF',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{
                    fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)',
                    textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.35rem',
                  }}>
                    {label}
                  </div>
                  <div style={{
                    fontSize: '1.45rem', fontWeight: 800,
                    fontFamily: 'Outfit', color, letterSpacing: '-0.02em',
                  }}>
                    {value < 0 ? '−' : ''}{fmt(value)}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-disabled)', marginTop: '0.3rem' }}>
                    {badge}
                  </div>
                </div>
                <div style={{
                  width: 36, height: 36, borderRadius: 9, background: bg,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Icon size={18} style={{ color }} />
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* ── Day-to-Day Credit & Debit History Graph ─────── */}
        <div style={{
          background: '#FFFFFF',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-sm)',
          overflow: 'hidden',
        }}>
          {/* Header of Graph */}
          <div style={{
            padding: '1rem 1.25rem',
            borderBottom: showGraph ? '1px solid var(--border)' : 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
              <div style={{
                width: 36, height: 36, borderRadius: 9,
                background: 'rgba(62,120,29,0.08)', color: '#3E781D',
                border: '1px solid rgba(62,120,29,0.18)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <BarChart3 size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.975rem', color: 'var(--text-primary)' }}>
                  Day-to-Day Credit & Debit History
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  Timeline based on that day's recorded entries ({activeCategory === 'ALL' ? 'All Khata' : activeCategory === 'HOTELS' ? 'Hotels' : 'Shop'})
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              {/* Range Selector */}
              <div style={{
                display: 'flex', background: 'var(--bg-overlay)', padding: '2px',
                borderRadius: 6, border: '1px solid var(--border)',
              }}>
                {(['7D', '14D', '30D', 'ALL'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setTimeRange(r)}
                    style={{
                      padding: '0.25rem 0.55rem', borderRadius: 4, border: 'none',
                      cursor: 'pointer', fontSize: '0.72rem', fontWeight: timeRange === r ? 700 : 500,
                      background: timeRange === r ? '#FFFFFF' : 'transparent',
                      color: timeRange === r ? '#3E781D' : 'var(--text-muted)',
                      boxShadow: timeRange === r ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                    }}
                  >
                    {r === 'ALL' ? 'All' : r}
                  </button>
                ))}
              </div>

              {/* Chart Type Toggle */}
              <div style={{
                display: 'flex', background: 'var(--bg-overlay)', padding: '2px',
                borderRadius: 6, border: '1px solid var(--border)',
              }}>
                <button
                  onClick={() => setGraphType('BAR')}
                  style={{
                    padding: '0.25rem 0.55rem', borderRadius: 4, border: 'none',
                    cursor: 'pointer', fontSize: '0.72rem', fontWeight: graphType === 'BAR' ? 700 : 500,
                    background: graphType === 'BAR' ? '#FFFFFF' : 'transparent',
                    color: graphType === 'BAR' ? '#3E781D' : 'var(--text-muted)',
                    boxShadow: graphType === 'BAR' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                  }}
                  title="Credit & Debit Bars"
                >
                  Bars
                </button>
                <button
                  onClick={() => setGraphType('AREA')}
                  style={{
                    padding: '0.25rem 0.55rem', borderRadius: 4, border: 'none',
                    cursor: 'pointer', fontSize: '0.72rem', fontWeight: graphType === 'AREA' ? 700 : 500,
                    background: graphType === 'AREA' ? '#FFFFFF' : 'transparent',
                    color: graphType === 'AREA' ? '#3E781D' : 'var(--text-muted)',
                    boxShadow: graphType === 'AREA' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                  }}
                  title="Net Flow Trend"
                >
                  Trend
                </button>
              </div>

              {/* Toggle visibility */}
              <button
                onClick={() => setShowGraph(!showGraph)}
                className="btn btn-ghost btn-icon btn-sm"
                title={showGraph ? 'Collapse Graph' : 'Expand Graph'}
              >
                {showGraph ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
            </div>
          </div>

          {/* Graph Body */}
          {showGraph && (
            <div style={{ padding: '1.125rem 1.25rem' }}>
              {/* Highlight metrics strip */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                gap: '0.625rem',
                marginBottom: '1rem',
                background: 'var(--bg-overlay)',
                padding: '0.75rem 1rem',
                borderRadius: 8,
                border: '1px solid var(--border)',
              }}>
                <div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Today's Credit
                  </div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#16A34A', marginTop: '0.1rem', fontFamily: 'Outfit' }}>
                    +{fmt(todayCredit)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Today's Debit
                  </div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#DC2626', marginTop: '0.1rem', fontFamily: 'Outfit' }}>
                    −{fmt(todayDebit)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Peak Entry Day
                  </div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.15rem' }}>
                    {peakDay ? `${peakDay.label} (${fmt(peakDay.credit + peakDay.debit)})` : '—'}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Recorded Days
                  </div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#3E781D', marginTop: '0.1rem', fontFamily: 'Outfit' }}>
                    {dailyChartData.length} days
                  </div>
                </div>
              </div>

              {/* Chart container */}
              {dailyChartData.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-disabled)' }}>
                  <Activity size={32} style={{ margin: '0 auto 0.5rem', opacity: 0.35, color: '#3E781D' }} />
                  <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    No day-to-day entries recorded yet
                  </div>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                    Click "+ New Entry" to record daily credits and debits. Your day-to-day activity graph will dynamically plot here.
                  </p>
                </div>
              ) : (
                <div style={{ width: '100%', height: 230 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    {graphType === 'BAR' ? (
                      <BarChart data={dailyChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                          axisLine={{ stroke: 'var(--border)' }}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => v >= 1000 ? `₹${(v / 1000).toFixed(0)}K` : `₹${v}`}
                        />
                        <Tooltip
                          contentStyle={{
                            background: '#FFFFFF',
                            border: '1px solid var(--border)',
                            borderRadius: 10,
                            boxShadow: 'var(--shadow-md)',
                            fontSize: '0.8rem',
                            padding: '0.625rem 0.875rem',
                          }}
                          formatter={(val: any, name: string) => [
                            `₹${Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
                            name === 'credit' ? 'Credit (+)' : name === 'debit' ? 'Debit (−)' : name
                          ]}
                          labelFormatter={(l: any) => `Date: ${l}`}
                        />
                        <Legend
                          wrapperStyle={{ fontSize: '0.75rem', paddingTop: '0.5rem' }}
                          formatter={(value) => (
                            <span style={{ color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.78rem' }}>
                              {value}
                            </span>
                          )}
                        />
                        <Bar dataKey="credit" name="Credit (+)" fill="#16A34A" radius={[4, 4, 0, 0]} maxBarSize={32} />
                        <Bar dataKey="debit" name="Debit (−)" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={32} />
                      </BarChart>
                    ) : (
                      <AreaChart data={dailyChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                        <defs>
                          <linearGradient id="ledgerNetGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#16A34A" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#16A34A" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                          axisLine={{ stroke: 'var(--border)' }}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => v >= 1000 ? `₹${(v / 1000).toFixed(0)}K` : `₹${v}`}
                        />
                        <Tooltip
                          contentStyle={{
                            background: '#FFFFFF',
                            border: '1px solid var(--border)',
                            borderRadius: 10,
                            boxShadow: 'var(--shadow-md)',
                            fontSize: '0.8rem',
                            padding: '0.625rem 0.875rem',
                          }}
                          formatter={(val: any) => [
                            `₹${Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
                            'Net Cashflow'
                          ]}
                          labelFormatter={(l: any) => `Date: ${l}`}
                        />
                        <Area
                          type="monotone"
                          dataKey="net"
                          name="Net Cashflow"
                          stroke="#16A34A"
                          strokeWidth={2.5}
                          fill="url(#ledgerNetGrad)"
                        />
                      </AreaChart>
                    )}
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Search & Filter Controls ────────────────── */}
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Search box */}
          <div style={{ position: 'relative', flex: 1, minWidth: 240, maxWidth: 420 }}>
            <Search size={14} style={{
              position: 'absolute', left: '0.85rem', top: '50%',
              transform: 'translateY(-50%)', color: 'var(--text-muted)',
            }} />
            <input
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer name..."
              style={{ paddingLeft: '2.4rem', paddingRight: search ? '2rem' : undefined }}
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                style={{
                  position: 'absolute', right: '0.75rem', top: '50%',
                  transform: 'translateY(-50%)', background: 'none', border: 'none',
                  cursor: 'pointer', color: 'var(--text-muted)', display: 'flex',
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Type filter for Table view */}
          {viewMode === 'TABLE' && (
            <div style={{ display: 'flex', gap: '0.375rem' }}>
              {(['ALL', 'CREDIT', 'DEBIT'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTypeFilter(t)}
                  className={`btn btn-sm ${typeFilter === t ? 'btn-primary-owner' : 'btn-ghost'}`}
                  style={
                    typeFilter === t && t === 'CREDIT' ? { background: 'rgba(22,163,74,0.1)', color: '#16A34A', border: '1px solid rgba(22,163,74,0.3)' } :
                    typeFilter === t && t === 'DEBIT'  ? { background: 'rgba(220,38,38,0.1)', color: '#DC2626', border: '1px solid rgba(220,38,38,0.3)' } : {}
                  }
                >
                  {t === 'CREDIT' ? <TrendingUp size={12} /> : t === 'DEBIT' ? <TrendingDown size={12} /> : null}
                  {t}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ── View 1: Customer Cards ──────────────────── */}
        {viewMode === 'CARDS' && (
          isLoading ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '0.875rem' }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 120, borderRadius: 12 }} />
              ))}
            </div>
          ) : filteredCustomers.length === 0 ? (
            <div style={{
              textAlign: 'center', padding: '3.5rem 1rem', background: '#FFFFFF',
              borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)',
              color: 'var(--text-disabled)',
            }}>
              <div style={{ fontSize: '2.25rem', marginBottom: '0.5rem' }}>📒</div>
              <div style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-secondary)' }}>
                {search ? `No customer found matching "${search}"` : 'No customers yet in this folder'}
              </div>
              <p style={{ fontSize: '0.8rem', marginTop: '0.25rem', color: 'var(--text-muted)' }}>
                Click "+ New Entry" to create a customer transaction
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '0.875rem' }}>
              {filteredCustomers.map(([name, data]) => {
                const balance = data.credit - data.debit;
                return (
                  <motion.div
                    key={name}
                    whileHover={{ y: -3, boxShadow: 'var(--shadow-md)' }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => setSelectedCustomer(name)}
                    style={{
                      background: '#FFFFFF',
                      borderRadius: 'var(--radius-lg)',
                      border: '1px solid var(--border)',
                      padding: '1.25rem',
                      cursor: 'pointer',
                      transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.875rem' }}>
                      <div style={{
                        width: 42, height: 42, borderRadius: 12,
                        background: 'linear-gradient(135deg, #3E781D 0%, #2A5413 100%)',
                        flexShrink: 0, display: 'flex', alignItems: 'center',
                        justifyContent: 'center', fontWeight: 800, fontSize: '1.05rem', color: '#fff',
                        boxShadow: '0 3px 8px rgba(62,120,29,0.2)',
                      }}>
                        {name[0].toUpperCase()}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.925rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-primary)' }}>
                          {name}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          {data.entries.length} recorded entries
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{
                          fontWeight: 800, fontSize: '1.05rem',
                          color: balance >= 0 ? '#16A34A' : '#DC2626',
                          fontFamily: 'Outfit',
                        }}>
                          {balance < 0 ? '−' : ''}{fmt(balance)}
                        </div>
                        <span style={{
                          fontSize: '0.62rem', fontWeight: 700,
                          padding: '2px 6px', borderRadius: 4,
                          background: balance >= 0 ? 'rgba(22,163,74,0.1)' : 'rgba(220,38,38,0.1)',
                          color: balance >= 0 ? '#16A34A' : '#DC2626',
                          display: 'inline-block', marginTop: '2px',
                        }}>
                          {balance >= 0 ? 'NET CREDIT' : 'NET DEBIT'}
                        </span>
                      </div>
                    </div>

                    {/* Credit / Debit Pills */}
                    <div style={{
                      display: 'flex', justifyContent: 'space-between',
                      background: 'var(--bg-overlay)', padding: '0.5rem 0.75rem',
                      borderRadius: 8, fontSize: '0.75rem',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <TrendingUp size={12} style={{ color: '#16A34A' }} />
                        <span style={{ color: '#16A34A', fontWeight: 600 }}>+{fmt(data.credit)}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <TrendingDown size={12} style={{ color: '#DC2626' }} />
                        <span style={{ color: '#DC2626', fontWeight: 600 }}>−{fmt(data.debit)}</span>
                      </div>
                    </div>

                    {/* Ratio Bar */}
                    {(data.credit + data.debit > 0) && (
                      <div style={{ display: 'flex', height: 4, borderRadius: 99, overflow: 'hidden', marginTop: '0.75rem', gap: 1 }}>
                        <div style={{ flex: data.credit, background: '#16A34A', minWidth: data.credit > 0 ? 4 : 0 }} />
                        <div style={{ flex: data.debit, background: '#DC2626', minWidth: data.debit > 0 ? 4 : 0 }} />
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          )
        )}

        {/* ── View 2: Ledger Table ────────────────────── */}
        {viewMode === 'TABLE' && (
          <div className="table-container" style={{ background: '#FFFFFF', borderRadius: 'var(--radius-lg)' }}>
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Category</th>
                  <th style={{ textAlign: 'right' }}>Credit (₹)</th>
                  <th style={{ textAlign: 'right' }}>Debit (₹)</th>
                  <th style={{ textAlign: 'right' }}>Balance (₹)</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={6}><div className="skeleton" style={{ height: 16, borderRadius: 4 }} /></td>
                    </tr>
                  ))
                ) : entriesWithRunningBalance.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-disabled)' }}>
                      <div style={{ marginBottom: '0.5rem', fontSize: '1.5rem' }}>📒</div>
                      {search ? (
                        <>No entries found matching <strong>"{search}"</strong></>
                      ) : (
                        <>No entries recorded yet · click <strong>+ New Entry</strong> to begin</>
                      )}
                    </td>
                  </tr>
                ) : (
                  entriesWithRunningBalance.map((e: any, idx: number) => (
                    <motion.tr
                      key={e.id || idx}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.02 }}
                    >
                      {/* Date */}
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                          {new Date(e.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                          {new Date(e.date).toLocaleDateString('en-IN', { weekday: 'short' })}
                        </div>
                      </td>

                      {/* Customer Name */}
                      <td>
                        {e.customerName ? (
                          <div
                            onClick={() => setSelectedCustomer(e.customerName)}
                            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}
                            title="View Customer Transactions"
                          >
                            <div style={{
                              width: 26, height: 26, borderRadius: '50%',
                              background: '#3E781D', flexShrink: 0,
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: '0.62rem', fontWeight: 700, color: '#fff',
                            }}>
                              {e.customerName[0].toUpperCase()}
                            </div>
                            <span style={{ fontWeight: 600, fontSize: '0.85rem', color: '#3E781D' }}>
                              {e.customerName}
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-disabled)', fontSize: '0.8rem' }}>—</span>
                        )}
                      </td>

                      {/* Category */}
                      <td>
                        <span style={{
                          fontSize: '0.7rem', fontWeight: 600,
                          padding: '2px 8px', borderRadius: 4,
                          background: e.category === 'SHOP' ? 'rgba(232,156,21,0.12)' : 'rgba(62,120,29,0.08)',
                          color: e.category === 'SHOP' ? '#C47E08' : '#3E781D',
                        }}>
                          {e.category === 'SHOP' ? 'Shop' : 'Hotels'}
                        </span>
                      </td>

                      {/* Credit */}
                      <td style={{ textAlign: 'right' }}>
                        {e.type === 'CREDIT' ? (
                          <span style={{ color: '#16A34A', fontWeight: 700, fontFamily: 'Outfit', fontSize: '0.925rem' }}>
                            + {fmt(e.amount)}
                          </span>
                        ) : <span style={{ color: 'var(--text-disabled)' }}>—</span>}
                      </td>

                      {/* Debit */}
                      <td style={{ textAlign: 'right' }}>
                        {e.type === 'DEBIT' ? (
                          <span style={{ color: '#DC2626', fontWeight: 700, fontFamily: 'Outfit', fontSize: '0.925rem' }}>
                            − {fmt(e.amount)}
                          </span>
                        ) : <span style={{ color: 'var(--text-disabled)' }}>—</span>}
                      </td>

                      {/* Running Balance */}
                      <td style={{ textAlign: 'right' }}>
                        <span style={{
                          fontWeight: 800, fontFamily: 'Outfit', fontSize: '0.925rem',
                          color: (e.runningBalance ?? 0) >= 0 ? '#16A34A' : '#DC2626',
                        }}>
                          {(e.runningBalance ?? 0) < 0 ? '−' : ''}{fmt(e.runningBalance ?? 0)}
                        </span>
                      </td>
                    </motion.tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Customer Detail Drawer ─────────────────────── */}
      <AnimatePresence>
        {selectedCustomer && customerMap[selectedCustomer] && (
          <CustomerDrawer
            name={selectedCustomer}
            entries={customerMap[selectedCustomer].entries}
            onClose={() => setSelectedCustomer(null)}
            onAddEntry={() => {
              setEntryForCustomer(selectedCustomer);
              setShowEntryModal(true);
              setSelectedCustomer(null);
            }}
          />
        )}
      </AnimatePresence>

      {/* ── New Entry Modal ────────────────────────────── */}
      {showEntryModal && (
        <EntryModal
          defaultCategory={activeCategory === 'SHOP' ? 'SHOP' : 'HOTELS'}
          defaultCustomer={entryForCustomer}
          existingCustomers={existingCustomers}
          onClose={() => setShowEntryModal(false)}
          onSuccess={() => {
            qc.invalidateQueries({ queryKey: ['ledger'] });
          }}
        />
      )}
    </div>
  );
}
