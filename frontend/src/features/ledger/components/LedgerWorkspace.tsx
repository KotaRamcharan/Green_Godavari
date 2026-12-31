import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  TrendingUp, TrendingDown, Plus, X,
  Hotel, ShoppingBag, Calendar as CalendarIcon, Search, UserPlus,
  BookOpen, LayoutGrid, List, MapPin, Phone, Trash2,
} from 'lucide-react';
import { type DateRange } from 'react-day-picker';
import { Calendar as CalendarUI } from '@/components/ui/calendar';
import {
  ledgerApi, formatCurrency, toTelHref,
  getRouteLabel, matchesCustomerSearch, groupByRoute, UNASSIGNED_ROUTE,
} from '@/lib';
import { EntryModal } from './EntryModal';
import { CustomerDrawer } from './CustomerDrawer';
import { NewCustomerModal } from './NewCustomerModal';
import { EntryItemsModal } from './EntryItemsModal';
import { DeleteEntryModal, useLongPressReveal } from './EntryDeleteUI';
import { useAuthStore } from '@/stores';

type Category = 'ALL' | 'HOTELS' | 'SHOP';
type ViewMode = 'CARDS' | 'TABLE' | 'CALENDAR';
type EntryTypeFilter = 'ALL' | 'CREDIT' | 'DEBIT';

export interface LedgerWorkspaceProps {
  portal: 'owner' | 'staff';
}

const fmt = (n: number) => formatCurrency(Math.abs(n), 2);

const QUICK_RANGES: { label: string; getRange: () => DateRange | undefined }[] = [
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
      return {
        from: new Date(now.getFullYear(), now.getMonth(), 1),
        to: new Date(now.getFullYear(), now.getMonth() + 1, 0),
      };
    },
  },
  { label: 'All Time', getRange: () => undefined },
];

export function LedgerWorkspace({ portal }: LedgerWorkspaceProps) {
  const isOwner = portal === 'owner';
  const { user } = useAuthStore();
  const staffPerms = Array.isArray(user?.permissions) ? user!.permissions : [];
  const canHotels = isOwner || staffPerms.includes('hotels');
  const canShops = isOwner || staffPerms.includes('shops');
  const noModuleAssigned = !canHotels && !canShops;
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const catParam = searchParams.get('category')?.toUpperCase();
  const activeCategory: Category =
    catParam === 'HOTELS' && canHotels
      ? 'HOTELS'
      : catParam === 'SHOP' && canShops
        ? 'SHOP'
        : canHotels && canShops
          ? 'ALL'
          : canHotels
            ? 'HOTELS'
            : canShops
              ? 'SHOP'
              : 'ALL';

  const [viewMode, setViewMode] = useState<ViewMode>('CARDS');
  const [search, setSearch] = useState('');
  const [routeFilter, setRouteFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<EntryTypeFilter>('ALL');

  const [dateRange, setDateRange] = useState<DateRange | undefined>(() => {
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - 30);
    return { from, to };
  });

  const [showEntryModal, setShowEntryModal] = useState(false);
  const [showNewCustomerModal, setShowNewCustomerModal] = useState(false);
  const [entryForCustomer, setEntryForCustomer] = useState<{
    id?: string;
    name: string;
    village?: string;
    category?: 'HOTELS' | 'SHOP';
  } | undefined>(undefined);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<any | null>(null);
  const [entryToDelete, setEntryToDelete] = useState<any | null>(null);
  const [isDeletingEntry, setIsDeletingEntry] = useState(false);
  const [deleteEntryError, setDeleteEntryError] = useState('');
  const longPress = useLongPressReveal(isOwner);

  const { data, isLoading, isError: ledgerError, error: ledgerErr, refetch: refetchLedger } = useQuery({
    queryKey: ['ledger', isOwner ? 'owner-all-entries' : 'staff-entries'],
    queryFn: () => ledgerApi.list({ limit: 500 }).then((r) => r.data),
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 4000),
  });

  const { data: customerData, isError: customersError, error: customersErr, refetch: refetchCustomers } = useQuery({
    queryKey: ['customers'],
    queryFn: () => ledgerApi.getCustomers().then((r) => r.data),
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 4000),
  });

  const allEntries: any[] = useMemo(() => {
    return (data?.data || []).map((e: any) => ({
      ...e,
      customerName: e.customer?.name || e.customerName || 'General Customer',
      category: e.customer?.notes === 'SHOP' ? 'SHOP' : (e.category || 'HOTELS'),
    }));
  }, [data]);

  const categoryEntries = useMemo(() => {
    if (activeCategory === 'ALL') return allEntries;
    return allEntries.filter((e: any) => e.category === activeCategory);
  }, [allEntries, activeCategory]);

  const existingCustomers = useMemo(() => {
    const fromEntries = allEntries.map((e) => e.customerName).filter(Boolean);
    const fromCustomers = (customerData?.data || []).map((c: any) => c.name).filter(Boolean);
    return [...new Set([...fromEntries, ...fromCustomers])];
  }, [allEntries, customerData]);

  const customerMap = useMemo(() => {
    const map: Record<string, { id?: string; name: string; credit: number; debit: number; entries: any[]; category: 'HOTELS' | 'SHOP'; village?: string; phone?: string; serverBalance?: number }> = {};

    const serverCustomers: any[] = customerData?.data || [];
    serverCustomers.forEach((c: any) => {
      const name = c.name?.trim();
      const id = c.id?.trim();
      if (!name) return;
      const cat: 'HOTELS' | 'SHOP' = c.notes === 'SHOP' ? 'SHOP' : 'HOTELS';
      if (activeCategory !== 'ALL' && cat !== activeCategory) return;
      const key = id || `name:${name.toLowerCase()}`;
      map[key] = {
        id,
        name,
        credit: 0,
        debit: 0,
        entries: [],
        category: cat,
        village: c.address || '',
        phone: c.phone || '',
        serverBalance: typeof c.balance === 'number' ? c.balance : undefined,
      };
    });

    categoryEntries.forEach((e: any) => {
      const name = e.customerName?.trim() || 'General Customer';
      const id = (e.customerId || e.customer?.id || '').trim() || undefined;
      const cat: 'HOTELS' | 'SHOP' = e.category === 'SHOP' ? 'SHOP' : 'HOTELS';
      const village = e.customer?.address || '';
      const phone = e.customer?.phone || '';
      const key = id || `name:${name.toLowerCase()}`;
      if (!map[key]) {
        map[key] = { id, name, credit: 0, debit: 0, entries: [], category: cat, village, phone };
      } else {
        if (!map[key].village && village) map[key].village = village;
        if (!map[key].phone && phone) map[key].phone = phone;
      }
      if (e.type === 'CREDIT') map[key].credit += e.amount;
      else map[key].debit += e.amount;
      map[key].entries.push(e);
      if (e.category) map[key].category = cat;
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
      const key = c.id || `name:${name.toLowerCase()}`;
      allCustomers.add(key);
      if (c.notes === 'SHOP') shopCustomers.add(key);
      else hotelCustomers.add(key);
    });

    allEntries.forEach((e: any) => {
      const name = e.customerName?.trim() || 'General Customer';
      const key = e.customerId || e.customer?.id || `name:${name.toLowerCase()}`;
      allCustomers.add(key);
      if (e.category === 'SHOP') shopCustomers.add(key);
      else hotelCustomers.add(key);
    });

    return {
      all: allCustomers.size,
      hotels: hotelCustomers.size,
      shops: shopCustomers.size,
    };
  }, [allEntries, customerData]);

  const routeOptions = useMemo(() => {
    const entriesList = Object.values(customerMap);
    return groupByRoute(entriesList, (item) => item.village).map((g) => ({
      route: g.route,
      count: g.items.length,
    }));
  }, [customerMap]);

  const routeSuggestions = useMemo(() => {
    const unique = new Set<string>();
    (customerData?.data || []).forEach((c: any) => {
      const addr = (c.address || '').trim();
      if (addr) unique.add(addr);
    });
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [customerData]);

  const filteredCustomers = useMemo(() => {
    return Object.entries(customerMap).filter(([, info]) => {
      if (routeFilter !== 'ALL' && getRouteLabel(info.village) !== routeFilter) return false;
      return matchesCustomerSearch(search, { name: info.name, address: info.village, category: info.category });
    });
  }, [customerMap, search, routeFilter]);

  const groupedCustomerCards = useMemo(
    () => groupByRoute(filteredCustomers, ([, info]) => info.village),
    [filteredCustomers]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categoryEntries.filter((e) => {
      if (typeFilter !== 'ALL' && e.type !== typeFilter) return false;
      if (routeFilter !== 'ALL' && getRouteLabel(e.customer?.address) !== routeFilter) return false;
      if (!q) return true;
      return (
        matchesCustomerSearch(search, {
          name: e.customerName,
          address: e.customer?.address,
          category: e.category,
        }) ||
        (e.description || e.note || e.notes || '').toLowerCase().includes(q)
      );
    });
  }, [categoryEntries, search, typeFilter, routeFilter]);

  const entriesWithRunningBalance = useMemo(() => {
    return [...filteredEntries]
      .reverse()
      .reduce<any[]>((acc, entry) => {
        const prev = acc.length > 0 ? acc[acc.length - 1].runningBalance : 0;
        const rb = entry.type === 'CREDIT' ? prev + entry.amount : prev - entry.amount;
        acc.push({ ...entry, runningBalance: rb });
        return acc;
      }, [])
      .reverse();
  }, [filteredEntries]);

  const rangeEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromTime = dateRange?.from ? new Date(dateRange.from).setHours(0, 0, 0, 0) : undefined;
    const toTime = dateRange?.to ? new Date(dateRange.to).setHours(23, 59, 59, 999) : undefined;

    return categoryEntries.filter((e: any) => {
      if (!e.date) return false;
      const entryTime = new Date(e.date).getTime();
      if (fromTime !== undefined && entryTime < fromTime) return false;
      if (toTime !== undefined && entryTime > toTime) return false;
      if (typeFilter !== 'ALL' && e.type !== typeFilter) return false;
      if (routeFilter !== 'ALL' && getRouteLabel(e.customer?.address) !== routeFilter) return false;
      if (q) {
        const matchCust = matchesCustomerSearch(search, {
          name: e.customerName,
          address: e.customer?.address,
          category: e.category,
        });
        const matchNote = (e.description || e.note || e.notes || '').toLowerCase().includes(q);
        if (!matchCust && !matchNote) return false;
      }
      return true;
    });
  }, [categoryEntries, dateRange, search, typeFilter, routeFilter]);

  const rangeCredit = useMemo(
    () => rangeEntries.filter((e) => e.type === 'CREDIT').reduce((s, e) => s + e.amount, 0),
    [rangeEntries]
  );
  const rangeDebit = useMemo(
    () => rangeEntries.filter((e) => e.type === 'DEBIT').reduce((s, e) => s + e.amount, 0),
    [rangeEntries]
  );
  const rangeNet = rangeCredit - rangeDebit;

  const creditCount = useMemo(() => categoryEntries.filter((e) => e.type === 'CREDIT').length, [categoryEntries]);
  const debitCount = useMemo(() => categoryEntries.filter((e) => e.type === 'DEBIT').length, [categoryEntries]);
  const totalCredit = useMemo(
    () => categoryEntries.filter((e) => e.type === 'CREDIT').reduce((s, e) => s + e.amount, 0),
    [categoryEntries]
  );
  const totalDebit = useMemo(
    () => categoryEntries.filter((e) => e.type === 'DEBIT').reduce((s, e) => s + e.amount, 0),
    [categoryEntries]
  );
  const netBalance = totalCredit - totalDebit;

  const handleCategoryChange = (cat: Category) => {
    setSearchParams(cat === 'ALL' ? {} : { category: cat });
    setSearch('');
  };

  const invalidateLedger = () => {
    qc.invalidateQueries({ queryKey: ['ledger'] });
    qc.invalidateQueries({ queryKey: ['customers'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const handleDeleteEntry = async () => {
    if (!isOwner || !entryToDelete?.id) return;
    setIsDeletingEntry(true);
    setDeleteEntryError('');
    try {
      await ledgerApi.deleteEntry(entryToDelete.id);
      setEntryToDelete(null);
      longPress.setArmedId(null);
      invalidateLedger();
    } catch (err: any) {
      setDeleteEntryError(err.response?.data?.error || err.message || 'Failed to delete entry');
    } finally {
      setIsDeletingEntry(false);
    }
  };

  const primaryBtnClass = isOwner ? 'btn btn-primary-owner' : 'btn btn-primary-staff';

  const loadErr = (ledgerErr || customersErr) as any;
  const loadErrStatus = loadErr?.response?.status as number | undefined;
  const loadErrHint = loadErrStatus
    ? `Server error (${loadErrStatus})`
    : loadErr?.code === 'ECONNABORTED'
      ? 'Request timed out'
      : loadErr?.message === 'Network Error'
        ? 'No connection to server'
        : '';

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'clip' }}>
      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', width: '100%', maxWidth: '100%', minWidth: 0 }}>

        {(ledgerError || customersError) && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              padding: '0.75rem 1rem',
              borderRadius: 12,
              background: 'var(--error-bg)',
              border: '1px solid var(--error-border)',
              color: 'var(--error)',
              fontSize: '0.82rem',
              fontWeight: 600,
            }}
          >
            <span>
              Couldn’t load latest accounts from the server
              {loadErrHint ? ` — ${loadErrHint}` : '.'}
            </span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => { refetchLedger(); refetchCustomers(); }}
            >
              Retry
            </button>
          </div>
        )}

        {/* Top Search & Quick Action Bar */}
        <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
          <div className="gg-search full" style={{ flex: 1 }}>
            <Search size={13} className="gg-search-icon" />
            <input
              className="gg-search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer or route..."
            />
            {search && (
              <button
                type="button"
                className="gg-search-clear"
                onClick={() => setSearch('')}
                aria-label="Clear search"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={noModuleAssigned}
            onClick={() => setShowNewCustomerModal(true)}
            className={primaryBtnClass}
            id="add-customer-btn"
            style={{
              height: '34px',
              minHeight: '34px',
              padding: '0 0.85rem',
              borderRadius: '99px',
              flexShrink: 0,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontWeight: 700,
              fontSize: '0.78rem',
              background: 'var(--accent)',
              color: '#FFFFFF',
              border: 'none',
              boxShadow: '0 3px 10px var(--accent-glow)',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <UserPlus size={14} strokeWidth={2.4} />
            <span>+ Customer</span>
          </button>
        </div>

        {/* Category Tabs & View Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div className="scrollable-tabs-row" style={{ display: 'flex', gap: '0.375rem' }}>
            {[
              ...(canHotels && canShops ? [{ key: 'ALL' as Category, label: 'All', icon: BookOpen, count: counts.all, color: 'var(--accent)', bg: 'var(--accent-subtle)' }] : []),
              ...(canHotels ? [{ key: 'HOTELS' as Category, label: 'Hotels', icon: Hotel, count: counts.hotels, color: 'var(--accent)', bg: 'var(--accent-subtle)' }] : []),
              ...(canShops ? [{ key: 'SHOP' as Category, label: 'Shops', icon: ShoppingBag, count: counts.shops, color: 'var(--gold-dark)', bg: 'var(--gold-subtle)' }] : []),
            ].map(({ key, label, icon: Icon, count, color, bg }) => {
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
                    background: isActive ? 'rgba(20, 32, 14, 0.08)' : 'var(--bg-overlay)',
                    color: isActive ? color : 'var(--text-muted)',
                    fontWeight: 700,
                  }}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="gg-views" style={{ display: 'flex', background: 'var(--bg-overlay)', padding: '3px', borderRadius: 99, border: '1px solid var(--border)' }}>
            {([
              { mode: 'CARDS' as ViewMode, label: 'Cards', icon: LayoutGrid },
              { mode: 'TABLE' as ViewMode, label: 'Table', icon: List },
              { mode: 'CALENDAR' as ViewMode, label: 'Calendar', icon: CalendarIcon },
            ]).map(({ mode, label, icon: Icon }) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.35rem',
                  padding: '0.35rem 0.7rem', borderRadius: 99, border: 'none',
                  cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600, whiteSpace: 'nowrap',
                  background: viewMode === mode ? 'var(--bg-raised)' : 'transparent',
                  color: viewMode === mode ? 'var(--accent)' : 'var(--text-muted)',
                  boxShadow: viewMode === mode ? 'var(--shadow-xs)' : 'none',
                }}
              >
                <Icon size={13} /> {label}
              </button>
            ))}
          </div>
        </div>

        {/* Route Filter Strip */}
        {routeOptions.length > 0 && (
          <div className="gg-route-strip" role="group" aria-label="Filter by route">
            <button
              type="button"
              className={routeFilter === 'ALL' ? 'gg-route-chip active' : 'gg-route-chip'}
              onClick={() => setRouteFilter('ALL')}
            >
              <MapPin size={12} /> All Routes <small>{Object.keys(customerMap).length}</small>
            </button>
            {routeOptions.map((r) => (
              <button
                key={r.route}
                type="button"
                className={routeFilter === r.route ? 'gg-route-chip active' : 'gg-route-chip'}
                onClick={() => setRouteFilter(r.route)}
              >
                <span>{r.route === UNASSIGNED_ROUTE ? UNASSIGNED_ROUTE : r.route}</span>
                <small>{r.count}</small>
              </button>
            ))}
          </div>
        )}

        {/* KPI Summary Cards */}
        <div className="responsive-stat-3">
          {[
            {
              label: 'Credit',
              value: totalCredit,
              color: 'var(--success)',
              bg: 'var(--success-bg)',
              icon: TrendingUp,
              badge: isOwner ? `${creditCount} entries` : undefined,
            },
            {
              label: 'Debit',
              value: totalDebit,
              color: 'var(--error)',
              bg: 'var(--error-bg)',
              icon: TrendingDown,
              badge: isOwner ? `${debitCount} entries` : undefined,
            },
            {
              label: 'Net Balance',
              value: netBalance,
              color: netBalance >= 0 ? 'var(--success)' : 'var(--error)',
              bg: netBalance >= 0 ? 'var(--success-bg)' : 'var(--error-bg)',
              icon: netBalance >= 0 ? TrendingUp : TrendingDown,
              badge: isOwner ? (netBalance >= 0 ? 'Surplus' : 'Receivable') : undefined,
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
                    {ledgerError && allEntries.length === 0 ? '—' : `${value < 0 ? '−' : ''}${fmt(value)}`}
                  </div>
                  {badge && (
                    <div className="stat-card-badge" style={{ fontSize: '0.72rem', color: 'var(--text-disabled)', marginTop: '0.25rem' }}>
                      {badge}
                    </div>
                  )}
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
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`btn btn-sm ${typeFilter === t ? primaryBtnClass : 'btn-ghost'}`}
                style={
                  typeFilter === t && t === 'CREDIT' ? { background: 'var(--success-bg)', color: 'var(--success)', border: '1px solid var(--success-border)' } :
                  typeFilter === t && t === 'DEBIT' ? { background: 'var(--error-bg)', color: 'var(--error)', border: '1px solid var(--error-border)' } : {}
                }
              >
                {t === 'CREDIT' ? <TrendingUp size={12} /> : t === 'DEBIT' ? <TrendingDown size={12} /> : null}
                {t}
              </button>
            ))}
          </div>
        )}

        {/* View 1: Customer Cards */}
        {viewMode === 'CARDS' && (
          isLoading ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.875rem' }}>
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
              <div style={{ fontSize: '2.25rem', marginBottom: '0.5rem' }}>{noModuleAssigned ? '🔒' : '📒'}</div>
              <div style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-secondary)' }}>
                {noModuleAssigned
                  ? 'No module assigned yet'
                  : search ? `No customer found matching "${search}"` : 'No customers yet in this folder'}
              </div>
              <p style={{ fontSize: '0.8rem', marginTop: '0.25rem', color: 'var(--text-muted)' }}>
                {noModuleAssigned
                  ? 'Please ask the Business Owner to assign the Hotels or Shops module to your account.'
                  : 'Click "+ Customer" to add a new customer account'}
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              {groupedCustomerCards.map((group) => (
                <div key={group.route} className="gg-route-group">
                  <div className="gg-route-header">
                    <span className="gg-route-header-title">
                      <MapPin size={13} style={{ color: 'var(--accent)' }} />
                      {group.route}
                    </span>
                    <span className="gg-route-header-count">
                      {group.items.length} {group.items.length === 1 ? 'customer' : 'customers'}
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.875rem' }}>
                    {group.items.map(([key, info]) => {
                const name = info.name;
                const balance = ledgerError && info.entries.length === 0 && info.serverBalance !== undefined
                  ? info.serverBalance
                  : info.credit - info.debit;
                const isShop = info.category === 'SHOP';
                return (
                  <motion.div
                    key={key}
                    whileHover={{ y: -3, boxShadow: 'var(--shadow-md)' }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => setSelectedCustomerId(key)}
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
                    <div style={{
                      position: 'absolute', top: 0, left: 0, right: 0, height: 3,
                      background: isShop
                        ? 'linear-gradient(90deg, var(--gold-dark), var(--gold-light))'
                        : 'linear-gradient(90deg, var(--accent), var(--accent-sprout))',
                    }} />

                    <div style={{ display: 'flex', alignItems: 'center', marginBottom: '0.875rem' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.925rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-primary)' }}>
                            {name}
                          </span>
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
                            padding: '0.15rem 0.45rem', borderRadius: '6px',
                            fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.02em',
                            background: isShop ? 'var(--gold-subtle)' : 'var(--accent-subtle)',
                            color: isShop ? 'var(--gold-dark)' : 'var(--accent)',
                            border: `1px solid ${isShop ? 'var(--gold-glow)' : 'var(--accent-glow)'}`,
                          }}>
                            {isShop ? <ShoppingBag size={10} /> : <Hotel size={10} />}
                            {isShop ? 'Shop' : 'Hotel'}
                          </span>
                        </div>
                        {info.village && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', color: 'var(--accent)', fontWeight: 600, marginTop: '2px' }}>
                            <MapPin size={11} style={{ flexShrink: 0 }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{info.village}</span>
                          </div>
                        )}
                        {toTelHref(info.phone) && (
                          <a
                            href={toTelHref(info.phone)!}
                            onClick={(e) => e.stopPropagation()}
                            title={`Call ${info.phone}`}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.28rem',
                              fontSize: '0.72rem',
                              color: 'var(--accent-dark)',
                              fontWeight: 700,
                              marginTop: '4px',
                              padding: '2px 8px',
                              borderRadius: 99,
                              background: 'var(--accent-subtle)',
                              border: '1px solid var(--accent-glow)',
                              textDecoration: 'none',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <Phone size={10} style={{ flexShrink: 0 }} />
                            <span>{info.phone}</span>
                          </a>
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
                        {isOwner && (
                          <span style={{
                            fontSize: '0.62rem', fontWeight: 700,
                            padding: '2px 6px', borderRadius: 4,
                            background: balance >= 0 ? 'var(--success-bg)' : 'var(--error-bg)',
                            color: balance >= 0 ? 'var(--success)' : 'var(--error)',
                            display: 'inline-block', marginTop: '2px',
                          }}>
                            {balance >= 0 ? 'NET CREDIT' : 'NET DEBIT'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{
                      display: 'flex', justifyContent: 'space-between',
                      background: 'var(--bg-overlay)', padding: '0.5rem 0.75rem',
                      borderRadius: 8, fontSize: '0.75rem',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <TrendingUp size={12} style={{ color: 'var(--success)' }} />
                        <span style={{ color: 'var(--success)', fontWeight: 600 }}>+{fmt(info.credit)}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <TrendingDown size={12} style={{ color: 'var(--error)' }} />
                        <span style={{ color: 'var(--error)', fontWeight: 600 }}>−{fmt(info.debit)}</span>
                      </div>
                    </div>

                    {info.credit + info.debit > 0 && (
                      <div style={{ display: 'flex', height: 4, borderRadius: 99, overflow: 'hidden', marginTop: '0.75rem', gap: 1 }}>
                        <div style={{ flex: info.credit, background: 'var(--success)', minWidth: info.credit > 0 ? 4 : 0 }} />
                        <div style={{ flex: info.debit, background: 'var(--error)', minWidth: info.debit > 0 ? 4 : 0 }} />
                      </div>
                    )}
                  </motion.div>
                    );
                  })}
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {/* View 2: Ledger Table */}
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
                        <>No entries recorded yet · select a customer to add an entry</>
                      )}
                    </td>
                  </tr>
                ) : (
                  entriesWithRunningBalance.map((e: any, idx: number) => {
                    const isArmed = Boolean(e.id && longPress.armedId === e.id);
                    return (
                    <motion.tr
                      key={e.id || idx}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.02 }}
                      {...longPress.bind(e.id)}
                      onClick={() => {
                        if (longPress.consumeLongPress()) return;
                        if (isArmed || longPress.armedId) {
                          longPress.setArmedId(null);
                          return;
                        }
                        setSelectedEntry(e);
                      }}
                      style={{
                        cursor: 'pointer',
                        background: isArmed ? 'rgba(220, 38, 38, 0.07)' : undefined,
                        userSelect: isOwner ? 'none' : undefined,
                        WebkitTouchCallout: isOwner ? 'none' : undefined,
                      }}
                    >
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                          {new Date(e.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                          {new Date(e.date).toLocaleDateString('en-IN', { weekday: 'short' })}
                        </div>
                        {isOwner && e.addedByName && (
                          <div style={{ fontSize: '0.66rem', color: 'var(--accent)', fontWeight: 600, marginTop: 2 }}>
                            by {e.addedByName}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center' }} title="View Items Taken">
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
                      </td>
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
                      <td style={{ textAlign: 'right' }}>
                        {e.type === 'CREDIT' ? (
                          <span style={{ color: 'var(--success)', fontWeight: 700, fontFamily: 'var(--font-display)', fontSize: '0.925rem' }}>
                            + {fmt(e.amount)}
                          </span>
                        ) : <span style={{ color: 'var(--text-disabled)' }}>—</span>}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {e.type === 'DEBIT' ? (
                          <span style={{ color: 'var(--error)', fontWeight: 700, fontFamily: 'var(--font-display)', fontSize: '0.925rem' }}>
                            − {fmt(e.amount)}
                          </span>
                        ) : <span style={{ color: 'var(--text-disabled)' }}>—</span>}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {isArmed ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }} onClick={(ev) => ev.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteEntryError('');
                                setEntryToDelete(e);
                              }}
                              style={{
                                display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                                height: 32, padding: '0 0.72rem', borderRadius: 99, border: 'none',
                                background: 'linear-gradient(135deg, #EF4444 0%, #B91C1C 100%)',
                                color: '#FFFFFF', fontSize: '0.73rem', fontWeight: 800, cursor: 'pointer',
                              }}
                            >
                              <Trash2 size={12} /> Delete
                            </button>
                            <button
                              type="button"
                              aria-label="Cancel"
                              onClick={() => longPress.setArmedId(null)}
                              style={{
                                width: 28, height: 28, borderRadius: '50%',
                                border: '1px solid var(--border)', background: 'var(--bg-raised)',
                                color: 'var(--text-secondary)', display: 'grid', placeItems: 'center', cursor: 'pointer',
                              }}
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ) : (
                          <span style={{
                            fontWeight: 800, fontFamily: 'var(--font-display)', fontSize: '0.925rem',
                            color: (e.runningBalance ?? 0) >= 0 ? 'var(--success)' : 'var(--error)',
                          }}>
                            {(e.runningBalance ?? 0) < 0 ? '−' : ''}{fmt(e.runningBalance ?? 0)}
                          </span>
                        )}
                      </td>
                    </motion.tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* View 3: Date Range & Timeline View */}
        {viewMode === 'CALENDAR' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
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
                {QUICK_RANGES.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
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
                  {dateRange?.to
                    ? dateRange.to.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                    : dateRange?.from
                      ? dateRange.from.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                      : 'All Time'}
                </span>
              </div>
            </div>

            <div className="calendar-split-grid">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0 }}>
                <div style={{
                  background: '#FFFFFF', border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-sm)',
                  overflow: 'hidden', padding: '0.5rem',
                }}>
                  <CalendarUI mode="range" selected={dateRange} onSelect={setDateRange} className="rounded-md border-0 w-full" />
                  <div style={{ textAlign: 'center', padding: '0.4rem', borderTop: '1px solid var(--border)', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Select start &amp; end dates on the calendar
                  </div>
                </div>

                <div style={{
                  background: '#FFFFFF', border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-sm)',
                  padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem',
                }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    {isOwner ? 'Performance In Selected Range' : 'Staff Range Summary'}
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
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Net Balance:</span>
                    <span style={{ fontSize: '1.05rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: rangeNet >= 0 ? 'var(--success)' : 'var(--error)' }}>
                      {rangeNet < 0 ? '−' : '+'}{fmt(rangeNet)}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                    <span>Entries in Range:</span>
                    <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{rangeEntries.length} recorded</span>
                  </div>
                </div>
              </div>

              <div style={{
                background: '#FFFFFF', border: '1px solid var(--border)',
                borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-sm)',
                overflow: 'hidden', display: 'flex', flexDirection: 'column', minWidth: 0,
              }}>
                <div style={{
                  padding: '1rem 1.25rem', borderBottom: '1px solid var(--border)',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  flexWrap: 'wrap', gap: '0.5rem',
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
                        type="button"
                        onClick={() => setTypeFilter(t)}
                        className={`btn btn-sm ${typeFilter === t ? primaryBtnClass : 'btn-ghost'}`}
                        style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem' }}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="gg-scroll-list">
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
                      {rangeEntries.map((e, idx) => {
                        const isArmed = Boolean(e.id && longPress.armedId === e.id);
                        return (
                        <div
                          key={e.id || idx}
                          {...longPress.bind(e.id)}
                          onClick={() => {
                            if (longPress.consumeLongPress()) return;
                            if (isArmed || longPress.armedId) {
                              longPress.setArmedId(null);
                              return;
                            }
                            setSelectedEntry(e);
                          }}
                          style={{
                            padding: '0.875rem 1.25rem',
                            borderBottom: '1px solid var(--border)',
                            background: isArmed ? 'rgba(220, 38, 38, 0.06)' : undefined,
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                            gap: '0.75rem', cursor: 'pointer',
                            userSelect: isOwner ? 'none' : undefined,
                            WebkitTouchCallout: isOwner ? 'none' : undefined,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', minWidth: 0, flex: 1 }}>
                            <div style={{ minWidth: 0, overflow: 'hidden' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <span
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    const key = e.customerId || e.customer?.id || `name:${String(e.customerName || '').toLowerCase()}`;
                                    setSelectedCustomerId(key);
                                  }}
                                  style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--accent)', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}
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
                                {isOwner && e.addedByName && (
                                  <span style={{ fontWeight: 700, color: 'var(--text-secondary)', background: 'var(--bg-overlay)', padding: '1px 6px', borderRadius: 99 }}>
                                    by {e.addedByName}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {isArmed ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }} onClick={(ev) => ev.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteEntryError('');
                                  setEntryToDelete(e);
                                }}
                                style={{
                                  display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                                  height: 34, padding: '0 0.78rem', borderRadius: 99, border: 'none',
                                  background: 'linear-gradient(135deg, #EF4444 0%, #B91C1C 100%)',
                                  boxShadow: '0 4px 14px rgba(220, 38, 38, 0.35)',
                                  color: '#FFFFFF', fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer',
                                }}
                              >
                                <Trash2 size={13} /> Delete
                              </button>
                              <button
                                type="button"
                                aria-label="Cancel"
                                onClick={() => longPress.setArmedId(null)}
                                style={{
                                  width: 30, height: 30, borderRadius: '50%',
                                  border: '1px solid var(--border)', background: 'var(--bg-raised)',
                                  color: 'var(--text-secondary)', display: 'grid', placeItems: 'center', cursor: 'pointer',
                                }}
                              >
                                <X size={13} />
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexShrink: 0 }}>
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
                                type="button"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  setEntryForCustomer({
                                    id: e.customerId || e.customer?.id,
                                    name: e.customerName,
                                    village: e.customer?.address,
                                    category: e.category,
                                  });
                                  setShowEntryModal(true);
                                }}
                                className="btn btn-ghost btn-sm"
                                style={{ padding: '0.25rem 0.5rem', fontSize: '0.72rem' }}
                                title="Add entry for this customer"
                              >
                                <Plus size={13} />
                              </button>
                            </div>
                          )}
                        </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Customer Detail Drawer */}
      <AnimatePresence>
        {selectedCustomerId && customerMap[selectedCustomerId] && (
          <CustomerDrawer
            customerId={customerMap[selectedCustomerId].id}
            name={customerMap[selectedCustomerId].name}
            village={customerMap[selectedCustomerId].village}
            phone={customerMap[selectedCustomerId].phone}
            routeSuggestions={routeSuggestions}
            entries={customerMap[selectedCustomerId].entries}
            isOwner={isOwner}
            onClose={() => setSelectedCustomerId(null)}
            onAddEntry={() => {
              const info = customerMap[selectedCustomerId];
              setEntryForCustomer({
                id: info.id,
                name: info.name,
                village: info.village,
                category: info.category,
              });
              setShowEntryModal(true);
              setSelectedCustomerId(null);
            }}
            onCustomerDeleted={() => {
              setSelectedCustomerId(null);
              invalidateLedger();
            }}
            onCustomerUpdated={() => {
              invalidateLedger();
            }}
            onEntryDeleted={invalidateLedger}
          />
        )}
      </AnimatePresence>

      {/* New Customer Modal */}
      <AnimatePresence>
        {showNewCustomerModal && (
          <NewCustomerModal
            isOpen={showNewCustomerModal}
            defaultCategory={activeCategory === 'SHOP' ? 'SHOP' : canHotels ? 'HOTELS' : 'SHOP'}
            allowedCategories={[...(canHotels ? (['HOTELS'] as const) : []), ...(canShops ? (['SHOP'] as const) : [])]}
            routeSuggestions={routeSuggestions}
            onClose={() => setShowNewCustomerModal(false)}
            onSuccess={(newName, newId) => {
              setSelectedCustomerId(newId || `name:${newName.toLowerCase()}`);
              invalidateLedger();
            }}
          />
        )}
      </AnimatePresence>

      {/* New Entry Modal */}
      <AnimatePresence>
        {showEntryModal && (
          <EntryModal
            customerId={entryForCustomer?.id}
            customer={entryForCustomer?.name}
            customerVillage={entryForCustomer?.village}
            defaultCustomer={entryForCustomer?.name}
            defaultCategory={
              entryForCustomer?.category
                ? entryForCustomer.category
                : (activeCategory === 'SHOP' ? 'SHOP' : 'HOTELS')
            }
            existingCustomers={existingCustomers}
            onClose={() => {
              setShowEntryModal(false);
              setEntryForCustomer(undefined);
            }}
            onSuccess={() => {
              invalidateLedger();
              setEntryForCustomer(undefined);
            }}
          />
        )}
      </AnimatePresence>

      <EntryItemsModal entry={selectedEntry} isOwner={isOwner} onClose={() => setSelectedEntry(null)} />
      <DeleteEntryModal
        entry={entryToDelete}
        isDeleting={isDeletingEntry}
        error={deleteEntryError}
        onCancel={() => {
          if (!isDeletingEntry) {
            setEntryToDelete(null);
            setDeleteEntryError('');
          }
        }}
        onConfirm={handleDeleteEntry}
      />
    </div>
  );
}
