import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  TrendingUp, TrendingDown, Plus, X, Loader2,
  Hotel, ShoppingBag, Calendar as CalendarIcon, Search, User2, UserPlus,
  BookOpen, LayoutGrid, List, ArrowUpRight, ArrowDownLeft, MapPin,
} from 'lucide-react';
import { type DateRange } from 'react-day-picker';
import { Calendar as CalendarUI } from '@/components/ui/calendar';
import { ledgerApi } from '@/lib';
import { EntryModal, CustomerDrawer, NewCustomerModal } from '@/features/ledger';

// ── Types ─────────────────────────────────────────────────────
type Category = 'ALL' | 'HOTELS' | 'SHOP';
type ViewMode = 'CARDS' | 'TABLE' | 'CALENDAR';

const CATEGORIES: { key: Category; label: string; icon: any; color: string; bg: string }[] = [
  { key: 'ALL',    label: 'All',    icon: BookOpen,    color: 'var(--accent)', bg: 'var(--accent-subtle)' },
  { key: 'HOTELS', label: 'Hotels', icon: Hotel,       color: 'var(--accent)', bg: 'var(--accent-subtle)' },
  { key: 'SHOP',   label: 'Shops',  icon: ShoppingBag, color: 'var(--gold)',   bg: 'var(--gold-subtle)'   },
];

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

  // Date Range state for Calendar View
  const [dateRange, setDateRange] = useState<DateRange | undefined>(() => {
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - 30);
    return { from, to };
  });

  // Modals & Drawers
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [showNewCustomerModal, setShowNewCustomerModal] = useState(false);
  const [entryForCustomer, setEntryForCustomer] = useState<string | undefined>(undefined);
  const [selectedCustomer, setSelectedCustomer] = useState<string | null>(null);

  // Fetch all cloud ledger entries from Supabase
  const { data, isLoading } = useQuery({
    queryKey: ['ledger', 'owner-all-entries'],
    queryFn: () => ledgerApi.list({ limit: 1000 }).then((r) => r.data).catch(() => ({ data: [] })),
  });

  // Fetch cloud customers from Supabase
  const { data: customerData } = useQuery({
    queryKey: ['customers'],
    queryFn: () => ledgerApi.getCustomers().then((r) => r.data).catch(() => ({ data: [] })),
  });

  const allEntries: any[] = useMemo(() => {
    return (data?.data || []).map((e: any) => ({
      ...e,
      customerName: e.customer?.name || e.customerName || 'General Customer',
      category: e.customer?.notes === 'SHOP' ? 'SHOP' : (e.category || 'HOTELS'),
    }));
  }, [data]);

  // Filter entries based on active Category
  const categoryEntries = useMemo(() => {
    return allEntries.filter((e: any) => {
      if (activeCategory === 'ALL') return true;
      return e.category === activeCategory;
    });
  }, [allEntries, activeCategory]);

  // Unique customer names for autocomplete / pills
  const existingCustomers = useMemo(() => {
    const fromEntries = allEntries.map((e) => e.customerName).filter(Boolean);
    const fromCustomers = (customerData?.data || []).map((c: any) => c.name).filter(Boolean);
    return [...new Set([...fromEntries, ...fromCustomers])];
  }, [allEntries, customerData]);

  // Group by customer
  const customerMap = useMemo(() => {
    const map: Record<string, { credit: number; debit: number; entries: any[]; category: string; village?: string }> = {};

    // 1. Populate registered customers directly from Supabase Cloud
    const serverCustomers: any[] = customerData?.data || [];
    serverCustomers.forEach((c: any) => {
      const name = c.name?.trim();
      if (!name) return;
      const cat = c.notes === 'SHOP' ? 'SHOP' : 'HOTELS';
      if (activeCategory !== 'ALL' && cat !== activeCategory) return;
      map[name] = { credit: 0, debit: 0, entries: [], category: cat, village: c.address || '' };
    });

    // 2. Aggregate transactions
    categoryEntries.forEach((e: any) => {
      const name = e.customerName?.trim() || 'General Customer';
      const v = e.customer?.address || '';
      if (!map[name]) {
        map[name] = { credit: 0, debit: 0, entries: [], category: e.category || 'HOTELS', village: v };
      } else if (!map[name].village && v) {
        map[name].village = v;
      }
      if (e.type === 'CREDIT') map[name].credit += e.amount;
      else map[name].debit += e.amount;
      map[name].entries.push(e);
      if (e.category) {
        map[name].category = e.category;
      }
    });
    return map;
  }, [categoryEntries, customerData, activeCategory]);

  const counts = useMemo(() => {
    const hotelCustomers = new Set<string>();
    const shopCustomers = new Set<string>();
    const allCustomers = new Set<string>();

    (customerData?.data || []).forEach((c: any) => {
      const name = c.name?.trim();
      if (!name) return;
      allCustomers.add(name);
      if (c.notes === 'SHOP') shopCustomers.add(name);
      else hotelCustomers.add(name);
    });

    allEntries.forEach((e: any) => {
      const name = e.customerName?.trim() || 'General Customer';
      allCustomers.add(name);
      if (e.category === 'SHOP') shopCustomers.add(name);
      else hotelCustomers.add(name);
    });

    return {
      all: allCustomers.size,
      hotels: hotelCustomers.size,
      shops: shopCustomers.size,
    };
  }, [allEntries, customerData]);

  // Filtered customer cards (searches by customer name and village/city)
  const filteredCustomers = useMemo(() => {
    return Object.entries(customerMap).filter(([name, data]) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const matchName = name.toLowerCase().includes(q);
      const matchVillage = (data.village || '').toLowerCase().includes(q);
      return matchName || matchVillage;
    });
  }, [customerMap, search]);

  // Filtered transaction entries (for table view - searches customer name, village/city, and notes)
  const filteredEntries = useMemo(() => {
    return categoryEntries.filter((e) => {
      if (typeFilter !== 'ALL' && e.type !== typeFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const matchSearch =
        (e.customerName || '').toLowerCase().includes(q) ||
        (e.customer?.address || '').toLowerCase().includes(q) ||
        (e.description || e.note || '').toLowerCase().includes(q);
      return matchSearch;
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

  // Filtered transactions for Calendar Date Range view
  const rangeEntries = useMemo(() => {
    return categoryEntries.filter((e: any) => {
      if (!e.date) return false;
      const entryTime = new Date(e.date).getTime();
      if (dateRange?.from) {
        const fromTime = new Date(dateRange.from).setHours(0, 0, 0, 0);
        if (entryTime < fromTime) return false;
      }
      if (dateRange?.to) {
        const toTime = new Date(dateRange.to).setHours(23, 59, 59, 999);
        if (entryTime > toTime) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchCustomer = (e.customerName || '').toLowerCase().includes(q);
        const matchNotes = (e.notes || '').toLowerCase().includes(q);
        const matchVillage = (e.customer?.address || '').toLowerCase().includes(q);
        if (!matchCustomer && !matchNotes && !matchVillage) return false;
      }
      if (typeFilter !== 'ALL' && e.type !== typeFilter) return false;
      return true;
    });
  }, [categoryEntries, dateRange, search, typeFilter]);

  const rangeCredit = useMemo(() => rangeEntries.filter((e) => e.type === 'CREDIT').reduce((s, e) => s + e.amount, 0), [rangeEntries]);
  const rangeDebit = useMemo(() => rangeEntries.filter((e) => e.type === 'DEBIT').reduce((s, e) => s + e.amount, 0), [rangeEntries]);
  const rangeNet = rangeCredit - rangeDebit;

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
    <div style={{ paddingBottom: '5.5rem', width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}>
      {/* ── Page Body ─────────────────────────────────── */}
      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem', width: '100%', maxWidth: '100%', minWidth: 0 }}>

        {/* ── Top Search & Quick Action Bar (Easy Top Search) ── */}
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={15} style={{
              position: 'absolute', left: '0.85rem', top: '50%',
              transform: 'translateY(-50%)', color: 'var(--text-muted)',
            }} />
            <input
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, village or city..."
              style={{
                paddingLeft: '2.4rem',
                paddingRight: search ? '2.2rem' : '0.75rem',
                height: '42px',
                borderRadius: '12px',
                background: '#FFFFFF',
                fontSize: '0.875rem',
                boxShadow: 'var(--shadow-xs)',
              }}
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
                <X size={14} />
              </button>
            )}
          </div>

          <button
            onClick={() => setShowNewCustomerModal(true)}
            className="btn btn-primary-owner"
            id="add-customer-btn"
            style={{
              height: '42px',
              padding: '0 1rem',
              borderRadius: '12px',
              flexShrink: 0,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              fontWeight: 700,
              fontSize: '0.85rem',
              background: 'var(--accent)',
              color: '#FFFFFF',
              border: 'none',
              boxShadow: '0 3px 12px var(--accent-glow)',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <UserPlus size={16} strokeWidth={2.4} />
            <span>+ Customer</span>
          </button>
        </div>

        {/* ── Top Category Switcher & View Switcher ── */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexWrap: 'wrap', gap: '0.5rem',
        }}>
          {/* Category Tabs */}
          <div className="scrollable-tabs-row" style={{ display: 'flex', gap: '0.375rem' }}>
            {[
              { key: 'ALL' as Category,    label: 'All',    icon: BookOpen,    color: 'var(--accent)',    bg: 'var(--accent-subtle)', count: counts.all },
              { key: 'HOTELS' as Category, label: 'Hotels', icon: Hotel,       color: 'var(--accent)',    bg: 'var(--accent-subtle)', count: counts.hotels },
              { key: 'SHOP' as Category,   label: 'Shops',  icon: ShoppingBag, color: 'var(--gold-dark)', bg: 'var(--gold-subtle)',   count: counts.shops },
            ].map(({ key, label, icon: Icon, color, bg, count }) => {
              const isActive = activeCategory === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleCategoryChange(key)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.4rem',
                    padding: '0.42rem 0.85rem', borderRadius: 99, cursor: 'pointer',
                    fontSize: '0.8125rem', fontWeight: isActive ? 700 : 500,
                    whiteSpace: 'nowrap',
                    border: `1px solid ${isActive ? color : 'var(--border)'}`,
                    background: isActive ? bg : '#FFFFFF',
                    color: isActive ? color : 'var(--text-secondary)',
                    boxShadow: isActive ? 'var(--shadow-sm)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <Icon size={14} style={{ opacity: isActive ? 1 : 0.7 }} />
                  <span>{label}</span>
                  <span style={{
                    fontSize: '0.7rem',
                    padding: '0.1rem 0.45rem',
                    borderRadius: 99,
                    background: isActive ? `${color}25` : 'var(--bg-overlay)',
                    color: isActive ? color : 'var(--text-muted)',
                    fontWeight: 700,
                  }}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* View mode switcher */}
          <div className="gg-views" style={{
            display: 'flex', background: 'var(--bg-overlay)', padding: '3px',
            borderRadius: 99, border: '1px solid var(--border)',
          }}>
            <button
              onClick={() => setViewMode('CARDS')}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.35rem',
                padding: '0.35rem 0.7rem', borderRadius: 99, border: 'none',
                cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600, whiteSpace: 'nowrap',
                background: viewMode === 'CARDS' ? 'var(--bg-raised)' : 'transparent',
                color: viewMode === 'CARDS' ? 'var(--accent)' : 'var(--text-muted)',
                boxShadow: viewMode === 'CARDS' ? 'var(--shadow-xs)' : 'none',
              }}
            >
              <LayoutGrid size={13} /> Cards
            </button>
            <button
              onClick={() => setViewMode('TABLE')}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.35rem',
                padding: '0.35rem 0.7rem', borderRadius: 99, border: 'none',
                cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600, whiteSpace: 'nowrap',
                background: viewMode === 'TABLE' ? 'var(--bg-raised)' : 'transparent',
                color: viewMode === 'TABLE' ? 'var(--accent)' : 'var(--text-muted)',
                boxShadow: viewMode === 'TABLE' ? 'var(--shadow-xs)' : 'none',
              }}
            >
              <List size={13} /> Table
            </button>
            <button
              onClick={() => setViewMode('CALENDAR')}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.35rem',
                padding: '0.35rem 0.7rem', borderRadius: 99, border: 'none',
                cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600, whiteSpace: 'nowrap',
                background: viewMode === 'CALENDAR' ? 'var(--bg-raised)' : 'transparent',
                color: viewMode === 'CALENDAR' ? 'var(--accent)' : 'var(--text-muted)',
                boxShadow: viewMode === 'CALENDAR' ? 'var(--shadow-xs)' : 'none',
              }}
            >
              <CalendarIcon size={13} /> Calendar
            </button>
          </div>
        </div>

        {/* ── KPI Summary Cards (Compact 3-Column on Mobile) ── */}
        <div className="responsive-stat-3">
          {[
            {
              label: 'Credit',
              value: totalCredit,
              color: 'var(--success)',
              bg: 'var(--success-bg)',
              icon: TrendingUp,
              badge: `${categoryEntries.filter((e) => e.type === 'CREDIT').length} entries`,
            },
            {
              label: 'Debit',
              value: totalDebit,
              color: 'var(--error)',
              bg: 'var(--error-bg)',
              icon: TrendingDown,
              badge: `${categoryEntries.filter((e) => e.type === 'DEBIT').length} entries`,
            },
            {
              label: 'Net Balance',
              value: netBalance,
              color: netBalance >= 0 ? 'var(--success)' : 'var(--error)',
              bg: netBalance >= 0 ? 'var(--success-bg)' : 'var(--error-bg)',
              icon: netBalance >= 0 ? TrendingUp : TrendingDown,
              badge: netBalance >= 0 ? 'Surplus' : 'Receivable',
            },
          ].map(({ label, value, color, bg, icon: Icon, badge }) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="compact-stat-card"
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="stat-card-title" style={{
                    fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)',
                    textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.25rem',
                  }}>
                    {label}
                  </div>
                  <div className="stat-card-val" style={{
                    fontSize: '1.35rem', fontWeight: 800,
                    fontFamily: 'var(--font-display)', color, letterSpacing: '-0.02em',
                  }}>
                    {value < 0 ? '−' : ''}{fmt(value)}
                  </div>
                  <div className="stat-card-badge" style={{ fontSize: '0.72rem', color: 'var(--text-disabled)', marginTop: '0.25rem' }}>
                    {badge}
                  </div>
                </div>
                <div className="stat-card-icon" style={{
                  width: 34, height: 34, borderRadius: 8, background: bg,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                }}>
                  <Icon size={17} style={{ color }} />
                </div>
              </div>
            </motion.div>
          ))}
        </div>


        {/* Type filter for Table view */}
        {viewMode === 'TABLE' && (
          <div style={{ display: 'flex', gap: '0.375rem', alignItems: 'center' }}>
            {(['ALL', 'CREDIT', 'DEBIT'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={`btn btn-sm ${typeFilter === t ? 'btn-primary-owner' : 'btn-ghost'}`}
                style={
                  typeFilter === t && t === 'CREDIT' ? { background: 'var(--success-bg)', color: 'var(--success)', border: '1px solid var(--success-border)' } :
                  typeFilter === t && t === 'DEBIT'  ? { background: 'var(--error-bg)', color: 'var(--error)', border: '1px solid var(--error-border)' } : {}
                }
              >
                {t === 'CREDIT' ? <TrendingUp size={12} /> : t === 'DEBIT' ? <TrendingDown size={12} /> : null}
                {t}
              </button>
            ))}
          </div>
        )}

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
                Click "+ Customer" to add a new customer account
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '0.875rem' }}>
              {filteredCustomers.map(([name, data]) => {
                const balance = data.credit - data.debit;
                const isShop = data.category === 'SHOP';
                return (
                  <motion.div
                    key={name}
                    whileHover={{ y: -3, boxShadow: 'var(--shadow-md)' }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => setSelectedCustomer(name)}
                    style={{
                      background: 'var(--bg-raised)',
                      borderRadius: 'var(--radius-lg)',
                      border: isShop ? '1px solid var(--gold-glow)' : '1px solid var(--accent-glow)',
                      padding: '1.25rem',
                      cursor: 'pointer',
                      transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                      boxShadow: 'var(--shadow-sm)',
                      position: 'relative',
                      overflow: 'hidden',
                    }}
                  >
                    {/* Category Accent top indicator bar */}
                    <div style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      height: 3,
                      background: isShop
                        ? 'linear-gradient(90deg, var(--gold-dark), var(--gold-light))'
                        : 'linear-gradient(90deg, var(--accent), var(--accent-sprout))',
                    }} />

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.875rem' }}>
                      <div style={{
                        width: 42, height: 42, borderRadius: 12,
                        background: isShop
                          ? 'linear-gradient(135deg, var(--gold) 0%, var(--gold-dark) 100%)'
                          : 'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
                        flexShrink: 0, display: 'flex', alignItems: 'center',
                        justifyContent: 'center', fontWeight: 800, fontSize: '1.05rem', color: '#fff',
                        boxShadow: isShop ? '0 3px 8px var(--gold-glow)' : '0 3px 8px var(--accent-glow)',
                      }}>
                        {name[0].toUpperCase()}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.925rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-primary)' }}>
                            {name}
                          </span>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            padding: '0.15rem 0.45rem',
                            borderRadius: '6px',
                            fontSize: '0.66rem',
                            fontWeight: 700,
                            letterSpacing: '0.02em',
                            background: isShop ? 'var(--gold-subtle)' : 'var(--accent-subtle)',
                            color: isShop ? 'var(--gold-dark)' : 'var(--accent)',
                            border: `1px solid ${isShop ? 'var(--gold-glow)' : 'var(--accent-glow)'}`,
                          }}>
                            {isShop ? <ShoppingBag size={10} /> : <Hotel size={10} />}
                            {isShop ? 'Shop' : 'Hotel'}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                          {data.entries.length} recorded entries
                        </div>
                        {data.village && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', color: 'var(--accent)', fontWeight: 600, marginTop: '2px' }}>
                            <MapPin size={11} style={{ flexShrink: 0 }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{data.village}</span>
                          </div>
                        )}
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{
                          fontWeight: 800, fontSize: '1.05rem',
                          color: balance >= 0 ? 'var(--success)' : 'var(--error)',
                          fontFamily: 'var(--font-display)',
                        }}>
                          {balance < 0 ? '−' : ''}{fmt(balance)}
                        </div>
                        <span style={{
                          fontSize: '0.62rem', fontWeight: 700,
                          padding: '2px 6px', borderRadius: 4,
                          background: balance >= 0 ? 'var(--success-bg)' : 'var(--error-bg)',
                          color: balance >= 0 ? 'var(--success)' : 'var(--error)',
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
                        <TrendingUp size={12} style={{ color: 'var(--success)' }} />
                        <span style={{ color: 'var(--success)', fontWeight: 600 }}>+{fmt(data.credit)}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <TrendingDown size={12} style={{ color: 'var(--error)' }} />
                        <span style={{ color: 'var(--error)', fontWeight: 600 }}>−{fmt(data.debit)}</span>
                      </div>
                    </div>

                    {/* Ratio Bar */}
                    {(data.credit + data.debit > 0) && (
                      <div style={{ display: 'flex', height: 4, borderRadius: 99, overflow: 'hidden', marginTop: '0.75rem', gap: 1 }}>
                        <div style={{ flex: data.credit, background: 'var(--success)', minWidth: data.credit > 0 ? 4 : 0 }} />
                        <div style={{ flex: data.debit, background: 'var(--error)', minWidth: data.debit > 0 ? 4 : 0 }} />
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
                              background: 'var(--accent)', flexShrink: 0,
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: '0.62rem', fontWeight: 700, color: '#fff',
                            }}>
                              {e.customerName[0].toUpperCase()}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--accent)' }}>
                                {e.customerName}
                              </span>
                              {e.customer?.address && (
                                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '2px', fontWeight: 500 }}>
                                  <MapPin size={10} style={{ color: 'var(--accent)' }} /> {e.customer.address}
                                </span>
                              )}
                              {e.totalPieces ? (
                                <span style={{ fontSize: '0.65rem', color: 'var(--accent)', fontWeight: 700 }}>
                                  📦 {e.totalPieces} pcs {e.items && e.items.length > 0 ? `(${e.items.map((i: any) => i.name).join(', ')})` : ''}
                                </span>
                              ) : null}
                            </div>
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
                          background: e.category === 'SHOP' ? 'var(--gold-subtle)' : 'var(--accent-subtle)',
                          color: e.category === 'SHOP' ? 'var(--gold-dark)' : 'var(--accent)',
                        }}>
                          {e.category === 'SHOP' ? 'Shop' : 'Hotels'}
                        </span>
                      </td>

                      {/* Credit */}
                      <td style={{ textAlign: 'right' }}>
                        {e.type === 'CREDIT' ? (
                          <span style={{ color: 'var(--success)', fontWeight: 700, fontFamily: 'var(--font-display)', fontSize: '0.925rem' }}>
                            + {fmt(e.amount)}
                          </span>
                        ) : <span style={{ color: 'var(--text-disabled)' }}>—</span>}
                      </td>

                      {/* Debit */}
                      <td style={{ textAlign: 'right' }}>
                        {e.type === 'DEBIT' ? (
                          <span style={{ color: 'var(--error)', fontWeight: 700, fontFamily: 'var(--font-display)', fontSize: '0.925rem' }}>
                            − {fmt(e.amount)}
                          </span>
                        ) : <span style={{ color: 'var(--text-disabled)' }}>—</span>}
                      </td>

                      {/* Running Balance */}
                      <td style={{ textAlign: 'right' }}>
                        <span style={{
                          fontWeight: 800, fontFamily: 'var(--font-display)', fontSize: '0.925rem',
                          color: (e.runningBalance ?? 0) >= 0 ? 'var(--success)' : 'var(--error)',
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

        {/* ── View 3: Date Range & Timeline View ─────── */}
        {viewMode === 'CALENDAR' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Quick Presets Bar */}
            <div className="glass" style={{
              padding: '0.75rem 1rem', background: '#FFFFFF',
              border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              flexWrap: 'wrap', gap: '0.75rem',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Quick Range:
                </span>
                {[
                  { label: 'Today', getRange: () => ({ from: new Date(), to: new Date() }) },
                  {
                    label: 'Last 7 Days',
                    getRange: () => {
                      const to = new Date();
                      const from = new Date();
                      from.setDate(to.getDate() - 7);
                      return { from, to };
                    },
                  },
                  {
                    label: 'Last 30 Days',
                    getRange: () => {
                      const to = new Date();
                      const from = new Date();
                      from.setDate(to.getDate() - 30);
                      return { from, to };
                    },
                  },
                  {
                    label: 'This Month',
                    getRange: () => {
                      const now = new Date();
                      const from = new Date(now.getFullYear(), now.getMonth(), 1);
                      const to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                      return { from, to };
                    },
                  },
                  {
                    label: 'All Time',
                    getRange: () => undefined,
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    onClick={() => setDateRange(preset.getRange())}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.75rem', padding: '0.25rem 0.6rem' }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div style={{
                display: 'flex', alignItems: 'center', gap: '0.5rem',
                fontSize: '0.8rem', fontWeight: 600, color: 'var(--accent)',
                background: 'var(--accent-subtle)', padding: '0.35rem 0.75rem',
                borderRadius: 6, border: '1px solid var(--accent-glow)',
              }}>
                <CalendarIcon size={14} />
                <span>
                  {dateRange?.from ? dateRange.from.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'All Start'}
                  {' → '}
                  {dateRange?.to ? dateRange.to.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : (dateRange?.from ? dateRange.from.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'All Time')}
                </span>
              </div>
            </div>

            {/* Split layout: Calendar picker + Summary on Left, Entries list on Right */}
            <div className="calendar-split-grid">
              {/* Left Column: Calendar Component & Range KPIs */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0 }}>
                <div style={{
                  background: '#FFFFFF',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-lg)',
                  boxShadow: 'var(--shadow-sm)',
                  overflow: 'hidden',
                  padding: '0.5rem',
                }}>
                  <CalendarUI
                    mode="range"
                    selected={dateRange}
                    onSelect={setDateRange}
                    className="rounded-md border-0 w-full"
                  />
                  <div style={{ textAlign: 'center', padding: '0.4rem', borderTop: '1px solid var(--border)', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Select start & end dates on the calendar
                  </div>
                </div>

                {/* Range KPI card */}
                <div style={{
                  background: '#FFFFFF',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-lg)',
                  boxShadow: 'var(--shadow-sm)',
                  padding: '1rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem',
                }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Performance In Selected Range
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                    <div style={{ background: 'var(--success-bg)', padding: '0.625rem', borderRadius: 8, border: '1px solid var(--success-border)' }}>
                      <div style={{ fontSize: '0.65rem', color: 'var(--success)', fontWeight: 600 }}>Credit Received</div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--success)', fontFamily: 'var(--font-display)', marginTop: '0.15rem' }}>
                        +{fmt(rangeCredit)}
                      </div>
                    </div>
                    <div style={{ background: 'var(--error-bg)', padding: '0.625rem', borderRadius: 8, border: '1px solid var(--error-border)' }}>
                      <div style={{ fontSize: '0.65rem', color: 'var(--error)', fontWeight: 600 }}>Debit Given</div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--error)', fontFamily: 'var(--font-display)', marginTop: '0.15rem' }}>
                        −{fmt(rangeDebit)}
                      </div>
                    </div>
                  </div>
                  <div style={{
                    padding: '0.625rem', borderRadius: 8,
                    background: rangeNet >= 0 ? 'var(--success-bg)' : 'var(--error-bg)',
                    border: `1px solid ${rangeNet >= 0 ? 'var(--success-border)' : 'var(--error-border)'}`,
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Net Cashflow:</span>
                    <span style={{
                      fontSize: '1.05rem', fontWeight: 800, fontFamily: 'var(--font-display)',
                      color: rangeNet >= 0 ? 'var(--success)' : 'var(--error)',
                    }}>
                      {rangeNet < 0 ? '−' : '+'}{fmt(rangeNet)}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                    <span>Entries in Range:</span>
                    <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{rangeEntries.length} recorded</span>
                  </div>
                </div>
              </div>

              {/* Right Column: Filtered Entries Timeline */}
              <div style={{
                background: '#FFFFFF',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-sm)',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                minWidth: 0,
              }}>
                <div style={{
                  padding: '1rem 1.25rem',
                  borderBottom: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                }}>
                  <div>
                    <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                      Transactions in Selected Range
                    </h3>
                    <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', margin: 0 }}>
                      Showing {rangeEntries.length} customer {rangeEntries.length === 1 ? 'entry' : 'entries'}
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                    {(['ALL', 'CREDIT', 'DEBIT'] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setTypeFilter(t)}
                        className={`btn btn-sm ${typeFilter === t ? 'btn-primary-owner' : 'btn-ghost'}`}
                        style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem' }}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ maxHeight: 600, overflowY: 'auto' }}>
                  {rangeEntries.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '3.5rem 1rem', color: 'var(--text-disabled)' }}>
                      <CalendarIcon size={36} style={{ margin: '0 auto 0.75rem', opacity: 0.3, color: 'var(--accent)' }} />
                      <div style={{ fontWeight: 600, fontSize: '0.925rem', color: 'var(--text-secondary)' }}>
                        No transactions found in this date range
                      </div>
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                        Try picking a broader date range or select "Last 30 Days" above
                      </p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {rangeEntries.map((e, idx) => (
                        <div
                          key={e.id || idx}
                          style={{
                            padding: '0.875rem 1.25rem',
                            borderBottom: '1px solid var(--border)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.75rem',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <div style={{
                              width: 38, height: 38, borderRadius: 10,
                              background: e.category === 'SHOP' ? 'var(--gold-subtle)' : 'var(--accent-subtle)',
                              color: e.category === 'SHOP' ? 'var(--gold-dark)' : 'var(--accent)',
                              border: `1px solid ${e.category === 'SHOP' ? 'var(--gold-glow)' : 'var(--accent-glow)'}`,
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontWeight: 800, fontSize: '0.85rem', flexShrink: 0,
                            }}>
                              {(e.customerName || 'G')[0].toUpperCase()}
                            </div>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <span
                                  onClick={() => setSelectedCustomer(e.customerName)}
                                  style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--accent)', cursor: 'pointer' }}
                                >
                                  {e.customerName || 'General Customer'}
                                </span>
                                <span style={{
                                  fontSize: '0.65rem', fontWeight: 600, padding: '1px 6px', borderRadius: 4,
                                  background: e.category === 'SHOP' ? 'var(--gold-subtle)' : 'var(--accent-subtle)',
                                  color: e.category === 'SHOP' ? 'var(--gold-dark)' : 'var(--accent)',
                                }}>
                                  {e.category === 'SHOP' ? 'Shop' : 'Hotels'}
                                </span>
                              </div>
                              <div style={{ display: 'flex', gap: '0.4rem', fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.15rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                <span>{new Date(e.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                                {e.totalPieces ? (
                                  <span style={{ fontWeight: 700, color: 'var(--accent)', background: 'var(--accent-subtle)', padding: '1px 5px', borderRadius: 4 }}>
                                    📦 {e.totalPieces} pcs
                                  </span>
                                ) : null}
                                {(e.note || e.notes) && <span>• {e.note || e.notes}</span>}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <div style={{ textAlign: 'right' }}>
                              <div style={{
                                fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1rem',
                                color: e.type === 'CREDIT' ? 'var(--success)' : 'var(--error)',
                              }}>
                                {e.type === 'CREDIT' ? '+' : '−'}{fmt(e.amount)}
                              </div>
                              <div style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', color: e.type === 'CREDIT' ? 'var(--success)' : 'var(--error)' }}>
                                {e.type}
                              </div>
                            </div>

                            <button
                              onClick={() => {
                                setEntryForCustomer(e.customerName);
                                setShowEntryModal(true);
                              }}
                              className="btn btn-ghost btn-sm"
                              style={{ padding: '0.25rem 0.5rem', fontSize: '0.72rem' }}
                              title="Add entry for this customer"
                            >
                              <Plus size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Customer Detail Drawer ─────────────────────── */}
      <AnimatePresence>
        {selectedCustomer && customerMap[selectedCustomer] && (
          <CustomerDrawer
            name={selectedCustomer}
            village={customerMap[selectedCustomer]?.village}
            entries={customerMap[selectedCustomer].entries}
            isOwner={true}
            onClose={() => setSelectedCustomer(null)}
            onAddEntry={() => {
              setEntryForCustomer(selectedCustomer);
              setShowEntryModal(true);
              setSelectedCustomer(null);
            }}
            onCustomerDeleted={() => {
              setSelectedCustomer(null);
              qc.invalidateQueries({ queryKey: ['customers'] });
              qc.invalidateQueries({ queryKey: ['ledger'] });
            }}
            onCustomerUpdated={(_oldName, newName) => {
              setSelectedCustomer(newName);
              qc.invalidateQueries({ queryKey: ['customers'] });
              qc.invalidateQueries({ queryKey: ['ledger'] });
            }}
          />
        )}
      </AnimatePresence>

      {/* ── New Customer Modal ──────────────────────────── */}
      <AnimatePresence>
        {showNewCustomerModal && (
          <NewCustomerModal
            isOpen={showNewCustomerModal}
            defaultCategory={activeCategory === 'SHOP' ? 'SHOP' : 'HOTELS'}
            onClose={() => setShowNewCustomerModal(false)}
            onSuccess={(newName) => {
              setSelectedCustomer(newName);
              qc.invalidateQueries({ queryKey: ['ledger'] });
            }}
          />
        )}
      </AnimatePresence>

      {/* ── New Entry Modal ────────────────────────────── */}
      {showEntryModal && (
        <EntryModal
          customer={entryForCustomer}
          defaultCustomer={entryForCustomer}
          defaultCategory={
            entryForCustomer && customerMap[entryForCustomer]?.category
              ? (customerMap[entryForCustomer].category as any)
              : (activeCategory === 'SHOP' ? 'SHOP' : 'HOTELS')
          }
          existingCustomers={existingCustomers}
          onClose={() => {
            setShowEntryModal(false);
            setEntryForCustomer(undefined);
          }}
          onSuccess={() => {
            qc.invalidateQueries({ queryKey: ['ledger'] });
            setEntryForCustomer(undefined);
          }}
        />
      )}
    </div>
  );
}
