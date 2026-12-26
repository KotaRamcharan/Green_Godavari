import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, X, ArrowLeft, ChevronRight, CheckCircle2,
  MapPin, Hotel, ShoppingBag, Plus, Trash2, Wallet,
  Package, AlertCircle, RotateCcw,
} from 'lucide-react';
import {
  ledgerApi, formatCurrency, formatRate, toLocalDateStr,
  getRouteLabel, matchesCustomerSearch, groupByRoute,
} from '@/lib';
import { useAuthStore } from '@/stores';

type Row = { name: string; pieces: number; rate: string; last?: number };

const rows = (d: any): any[] => (Array.isArray(d) ? d : d?.data ?? []);

// The server stores items as text, e.g. "Puri: 100 pcs (@ ₹5) · Parota: 50 pcs (@ ₹10)"
const parseItems = (desc = ''): Array<{ name: string; pieces: number; rate: string }> =>
  Array.from(
    desc.matchAll(/([^·|,\n:]+):\s*(\d+)\s*pcs(?:\s*\(@\s*₹?\s*([\d.]+)\))?/gi),
    (m) => ({ name: m[1].trim(), pieces: Number(m[2]), rate: m[3] ?? '' })
  ).filter((it) => it.name && !/^(items?|payment|received|balance|opening|total\s*bill|adjustment|advance)/i.test(it.name));

const isTodayEntry = (rawDate: string | undefined, todayStr: string) =>
  String(rawDate || '').slice(0, 10) === todayStr;

const matchesCustomer = (entry: any, customer: any) =>
  (customer.id && entry.customerId === customer.id) ||
  (entry.customer?.name && entry.customer.name === customer.name) ||
  (entry.customerName && entry.customerName === customer.name);

const isShopCustomer = (c: any) => c?.category === 'SHOP' || c?.notes === 'SHOP';

export default function Delivery() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const isOwner = user?.role === 'OWNER' || user?.role === 'ADMIN';
  const staffPerms = Array.isArray(user?.permissions) ? user!.permissions : [];
  const canHotels = isOwner || staffPerms.includes('hotels');
  const canShops = isOwner || staffPerms.includes('shops');
  const noModuleAssigned = !canHotels && !canShops;
  const todayStr = toLocalDateStr();
  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const [search, setSearch] = useState('');
  const [routeFilter, setRouteFilter] = useState<string>('ALL');
  const [cust, setCust] = useState<any>(null);
  const [items, setItems] = useState<Row[]>([]);
  const [paid, setPaid] = useState('');
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [billSaved, setBillSaved] = useState(false);

  const customersQuery = useQuery({
    queryKey: ['delivery', 'customers'],
    queryFn: () => ledgerApi.getCustomers().then((r) => rows(r.data)),
  });
  const entriesQuery = useQuery({
    queryKey: ['delivery', 'entries'],
    queryFn: () => ledgerApi.list({ limit: 500 }).then((r) => rows(r.data)),
  });

  const customers = (customersQuery.data ?? []).filter((c: any) =>
    isShopCustomer(c) ? canShops : canHotels,
  );

  const bills = useMemo(
    () =>
      (entriesQuery.data ?? [])
        .filter((e: any) => e.type === 'DEBIT')
        .sort((a: any, b: any) => String(b.date).localeCompare(String(a.date))),
    [entriesQuery.data]
  );

  // Map today's delivery summary per customer name
  const todaySummaryMap = useMemo(() => {
    const map = new Map<string, { amount: number; pieces: number; count: number }>();
    bills.forEach((e: any) => {
      if (!isTodayEntry(e.date, todayStr)) return;
      const key = e.customer?.name || e.customerName || '';
      if (!key) return;
      const cur = map.get(key) || { amount: 0, pieces: 0, count: 0 };
      const parsed = parseItems(e.description || e.note || '');
      const pcs = Number(e.totalPieces) || parsed.reduce((s, it) => s + it.pieces, 0);
      map.set(key, {
        amount: cur.amount + (Number(e.amount) || 0),
        pieces: cur.pieces + pcs,
        count: cur.count + 1,
      });
    });
    return map;
  }, [bills, todayStr]);

  const doneCount = customers.filter((c: any) => todaySummaryMap.has(c.name)).length;
  const pendingCount = Math.max(0, customers.length - doneCount);
  const progressPct = customers.length > 0 ? Math.round((doneCount / customers.length) * 100) : 0;

  const routeOptions = useMemo(() => {
    const grouped = groupByRoute(customers, (c: any) => c.address);
    return grouped.map((g) => ({ route: g.route, count: g.items.length }));
  }, [customers]);

  const openCustomer = (c: any) => {
    const last = bills.find((e: any) => matchesCustomer(e, c) && parseItems(e.description || e.note || '').length > 0);
    const prevItems = last ? parseItems(last.description || last.note || '') : [];
    setItems(
      prevItems.length > 0
        ? prevItems.map((i) => ({ ...i, pieces: 0, last: i.pieces }))
        : ['Puri', 'Parota', 'Chapathi'].map((name) => ({ name, pieces: 0, rate: '' }))
    );
    setCust(c);
    setPaid('');
    setBillSaved(false);
    setNotice(null);
  };

  const updateRow = (i: number, v: Partial<Row>) =>
    setItems((all) => all.map((r, idx) => (idx === i ? { ...r, ...v } : r)));

  const removeRow = (i: number) =>
    setItems((all) => (all.length > 1 ? all.filter((_, idx) => idx !== i) : all));

  const sold = items.filter((r) => r.pieces > 0);
  const totalPieces = sold.reduce((s, r) => s + r.pieces, 0);
  const total = sold.reduce((s, r) => s + r.pieces * (Number(r.rate) || 0), 0);
  const collected = Number(paid) || 0;
  const billBalance = total - collected;
  const missingItem = sold.find((r) => !r.name.trim() || !(Number(r.rate) > 0));

  const save = async () => {
    if (!cust) return;
    setBusy(true);
    setNotice(null);
    const category = isShopCustomer(cust) ? 'SHOP' : 'HOTELS';
    const base = { customerName: cust.name, category, date: todayStr };
    let savedBillNow = billSaved;

    try {
      if (!savedBillNow && total > 0) {
        const note = sold.map((r) => `${r.name.trim()}: ${r.pieces} pcs (@ ₹${r.rate})`).join(' · ');
        await ledgerApi.create({
          ...base,
          type: 'DEBIT',
          amount: total,
          note,
          description: note,
          items: sold.map((r) => ({
            name: r.name.trim(),
            pieces: r.pieces,
            rate: Number(r.rate),
            total: r.pieces * Number(r.rate),
          })),
          totalPieces,
        });
        savedBillNow = true;
        setBillSaved(true);
        setItems((all) => all.map((r) => ({ ...r, pieces: 0 })));
      }
      if (collected > 0) {
        const note = `Payment received on ${todayStr}`;
        await ledgerApi.create({ ...base, type: 'CREDIT', amount: collected, note, description: note });
      }
      const savedName = cust.name;
      setCust(null);
      setSearch('');
      setPaid('');
      setBillSaved(false);
      setNotice({ text: `Saved delivery for ${savedName}` });
    } catch {
      setNotice({
        text: savedBillNow
          ? 'Delivery saved, but payment failed. Tap Save again to record the payment only.'
          : 'Could not save. Check your connection and retry.',
        isError: true,
      });
    } finally {
      setBusy(false);
      qc.invalidateQueries({ queryKey: ['delivery'] });
      qc.invalidateQueries({ queryKey: ['ledger'] });
      qc.invalidateQueries({ queryKey: ['customers'] });
    }
  };

  // ══════════════════ VIEW 1: CUSTOMER PICKER ══════════════════
  if (!cust) {
    const list = customers
      .filter((c: any) => {
        if (routeFilter !== 'ALL' && getRouteLabel(c.address) !== routeFilter) return false;
        return matchesCustomerSearch(search, c);
      })
      .sort((a: any, b: any) => Number(todaySummaryMap.has(a.name)) - Number(todaySummaryMap.has(b.name)));
    const routeGroups = groupByRoute(list, (c: any) => c.address);

    return (
      <div className="page-body">
        <div className="gg-deliver-shell">
          {/* Inline Feedback */}
          <AnimatePresence>
            {notice && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className={notice.isError ? 'gg-deliver-alert error' : 'gg-deliver-alert'}
              >
                {notice.isError ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
                <span style={{ flex: 1 }}>{notice.text}</span>
                <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" style={{ background: 'none', border: 0, color: 'inherit', cursor: 'pointer', display: 'grid', padding: 2 }}>
                  <X size={14} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Compact Progress Header */}
          <div className="gg-deliver-hero">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
              <div>
                <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 800, color: '#fff', lineHeight: 1.15 }}>
                  Today’s Deliveries
                </h2>
                <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.82)', marginTop: 3 }}>
                  {noModuleAssigned
                    ? 'No module assigned yet — ask your Owner to assign Hotels or Shops'
                    : `${todayLabel} · ${pendingCount > 0 ? `${pendingCount} left to deliver` : customers.length > 0 ? 'All done for today' : 'No customers yet'}`}
                </div>
              </div>
              <div className="gg-deliver-count">
                <strong>{doneCount}</strong>
                <span>/ {customers.length}</span>
              </div>
            </div>
            <div className="gg-deliver-track">
              <div style={{ width: `${progressPct}%` }} />
            </div>
          </div>

          {/* Search Input */}
          <div style={{ position: 'relative', width: '100%' }}>
            <Search size={15} style={{ position: 'absolute', left: '0.9rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
            <input
              className="input"
              placeholder="Search customer, hotel, shop or route..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                paddingLeft: '2.45rem',
                paddingRight: search ? '2.4rem' : '0.9rem',
                height: 44,
                background: 'var(--bg-raised)',
                borderRadius: 14,
                boxSizing: 'border-box',
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 0, color: 'var(--text-muted)', cursor: 'pointer', display: 'grid', padding: 2 }}
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Route Filter Strip */}
          {routeOptions.length > 0 && (
            <div className="gg-route-strip" role="group" aria-label="Filter by route">
              <button
                type="button"
                className={routeFilter === 'ALL' ? 'gg-route-chip active' : 'gg-route-chip'}
                onClick={() => setRouteFilter('ALL')}
              >
                <MapPin size={12} /> All Routes <small>{customers.length}</small>
              </button>
              {routeOptions.map((r) => (
                <button
                  key={r.route}
                  type="button"
                  className={routeFilter === r.route ? 'gg-route-chip active' : 'gg-route-chip'}
                  onClick={() => setRouteFilter(r.route)}
                >
                  <span>{r.route}</span>
                  <small>{r.count}</small>
                </button>
              ))}
            </div>
          )}

          {/* Customer List */}
          {customersQuery.isLoading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 70, borderRadius: 16 }} />
              ))}
            </div>
          ) : customersQuery.isError ? (
            <div className="gg-deliver-empty">
              <p style={{ margin: '0 0 0.75rem', fontWeight: 600 }}>Couldn’t load customers.</p>
              <button type="button" className="btn btn-outline" onClick={() => customersQuery.refetch()}>
                <RotateCcw size={14} /> Try again
              </button>
            </div>
          ) : list.length === 0 ? (
            <div className="gg-deliver-empty">
              <p style={{ margin: '0 0 0.65rem', fontWeight: 600 }}>
                {search ? `No customer matching "${search}"` : 'No customers found yet.'}
              </p>
              {customers.length === 0 && (
                <button type="button" className="btn btn-outline" onClick={() => navigate('/staff/customers')}>
                  Go to Customers
                </button>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              {routeGroups.map((group) => (
                <div key={group.route} className="gg-route-group">
                  <div className="gg-route-header">
                    <span className="gg-route-header-title">
                      <MapPin size={13} style={{ color: 'var(--accent)' }} />
                      {group.route}
                    </span>
                    <span className="gg-route-header-count">
                      {group.items.length} {group.items.length === 1 ? 'stop' : 'stops'}
                    </span>
                  </div>
                  {group.items.map((c: any, i: number) => {
                    const todayInfo = todaySummaryMap.get(c.name);
                    const isDone = Boolean(todayInfo);
                    const isShop = isShopCustomer(c);
                    const due = Number(c.balance) < 0 ? -Number(c.balance) : 0;

                    return (
                      <motion.button
                        key={c.id ?? c.name}
                        type="button"
                        className={isDone ? 'gg-cust-card done' : 'gg-cust-card'}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(i, 6) * 0.03 }}
                        onClick={() => openCustomer(c)}
                      >
                        <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                          <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {c.name}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: 3, flexWrap: 'wrap' }}>
                            <span className={isShop ? 'gg-type-chip shop' : 'gg-type-chip'}>
                              {isShop ? <ShoppingBag size={10} /> : <Hotel size={10} />}
                              {isShop ? 'Shop' : 'Hotel'}
                            </span>
                            {c.address && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: '0.72rem', color: 'var(--text-muted)', minWidth: 0 }}>
                                <MapPin size={10} style={{ flexShrink: 0 }} />
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.address}</span>
                              </span>
                            )}
                          </div>
                          {isDone && todayInfo && (
                            <div style={{ fontSize: '0.72rem', color: 'var(--success)', fontWeight: 600, marginTop: 3 }}>
                              {todayInfo.pieces > 0 ? `${todayInfo.pieces} pcs · ` : ''}{formatCurrency(todayInfo.amount)}
                              {todayInfo.count > 1 ? ` (${todayInfo.count} bills)` : ''}
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                          {isDone ? (
                            <span className="gg-done-pill">
                              <CheckCircle2 size={12} /> Delivered
                            </span>
                          ) : (
                            <ChevronRight size={18} style={{ color: 'var(--text-muted)' }} />
                          )}
                          {due > 0 && (
                            <span className="gg-due-chip">Due {formatCurrency(due)}</span>
                          )}
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ══════════════════ VIEW 2: DELIVERY ENTRY ══════════════════
  const isShop = isShopCustomer(cust);
  const existingToday = todaySummaryMap.get(cust.name);
  const currentDue = Number(cust.balance) < 0 ? -Number(cust.balance) : 0;

  return (
    <div className="page-body">
      <div className="gg-deliver-shell">
        {/* Back + Customer Header */}
        <div className="gg-deliver-entry-head">
          <button type="button" className="gg-icon-btn" onClick={() => setCust(null)} aria-label="Back to customers">
            <ArrowLeft size={17} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {cust.name}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: 2, flexWrap: 'wrap' }}>
              <span className={isShop ? 'gg-type-chip shop' : 'gg-type-chip'}>
                {isShop ? <ShoppingBag size={10} /> : <Hotel size={10} />}
                {isShop ? 'Shop' : 'Hotel'}
              </span>
              {currentDue > 0 && (
                <span className="gg-due-chip">Previous due {formatCurrency(currentDue)}</span>
              )}
            </div>
          </div>
        </div>

        {existingToday && (
          <div className="gg-deliver-note">
            <Package size={15} style={{ flexShrink: 0 }} />
            <span>
              Delivered today: <strong>{formatCurrency(existingToday.amount)}</strong>
              {existingToday.pieces > 0 ? ` (${existingToday.pieces} pcs)` : ''}. Saving adds another entry.
            </span>
          </div>
        )}

        {/* Item Rows */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {items.map((r, i) => {
            const lineSubtotal = r.pieces > 0 && Number(r.rate) > 0 ? r.pieces * Number(r.rate) : 0;
            return (
              <div className="gg-item-card" key={i}>
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.8fr) minmax(0, 1fr) auto', gap: '0.45rem', alignItems: 'center' }}>
                  <input
                    className="input"
                    aria-label="Item name"
                    placeholder="Item name"
                    value={r.name}
                    onChange={(e) => updateRow(i, { name: e.target.value })}
                    style={{ height: 40, fontSize: '0.88rem', fontWeight: 600 }}
                  />
                  <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '0.82rem', fontWeight: 700 }}>₹</span>
                    <input
                      className="input"
                      aria-label="Price per piece"
                      placeholder="Each"
                      inputMode="decimal"
                      value={r.rate}
                      onChange={(e) => updateRow(i, { rate: e.target.value })}
                      style={{ width: '100%', height: 40, paddingLeft: '1.45rem', fontSize: '0.88rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  {items.length > 1 && (
                    <button
                      type="button"
                      className="gg-icon-btn"
                      style={{ width: 34, height: 34, color: 'var(--error)' }}
                      aria-label="Remove item"
                      onClick={() => removeRow(i)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>

                {/* Quantity Stepper */}
                <div className="gg-qty-row">
                  <button type="button" className="gg-step-btn" onClick={() => updateRow(i, { pieces: Math.max(0, r.pieces - 10) })}>−10</button>
                  <button type="button" className="gg-step-btn" onClick={() => updateRow(i, { pieces: Math.max(0, r.pieces - 1) })}>−1</button>
                  <input
                    className="input"
                    aria-label="Pieces"
                    inputMode="numeric"
                    value={r.pieces || ''}
                    placeholder="0"
                    onChange={(e) => updateRow(i, { pieces: parseInt(e.target.value, 10) || 0 })}
                    style={{ height: 40, textAlign: 'center', fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 800, minWidth: 0 }}
                  />
                  <button type="button" className="gg-step-btn" onClick={() => updateRow(i, { pieces: r.pieces + 1 })}>+1</button>
                  <button type="button" className="gg-step-btn plus" onClick={() => updateRow(i, { pieces: r.pieces + 10 })}>+10</button>
                </div>

                {(!!r.last || lineSubtotal > 0) && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', fontSize: '0.75rem' }}>
                    {r.last ? (
                      <button type="button" className="gg-last-chip" onClick={() => updateRow(i, { pieces: r.last! })}>
                        Use last: {r.last} pcs
                      </button>
                    ) : <span />}
                    {lineSubtotal > 0 && (
                      <span style={{ fontWeight: 800, color: 'var(--accent)', fontFamily: 'var(--font-display)', fontSize: '0.86rem' }}>
                        {r.pieces} × {formatRate(Number(r.rate))} = {formatRate(lineSubtotal)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          className="gg-add-item-btn"
          onClick={() => setItems((prev) => [...prev, { name: '', pieces: 0, rate: '' }])}
        >
          <Plus size={15} /> Add another item
        </button>

        {/* Payment Collected Card */}
        <div className="gg-pay-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
            <label htmlFor="gg-paid-input" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
              <Wallet size={16} style={{ color: 'var(--accent)' }} />
              Money collected
            </label>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              {total > 0 && (
                <button type="button" className="gg-last-chip" onClick={() => setPaid(String(total))}>
                  Full {formatRate(total)}
                </button>
              )}
              {collected > 0 && (
                <button type="button" className="gg-last-chip muted" onClick={() => setPaid('')}>
                  Clear
                </button>
              )}
            </div>
          </div>

          <div style={{ position: 'relative' }}>
            <span style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontWeight: 800, fontSize: '0.95rem' }}>₹</span>
            <input
              id="gg-paid-input"
              className="input"
              inputMode="decimal"
              placeholder="0"
              value={paid}
              onChange={(e) => setPaid(e.target.value)}
              style={{ width: '100%', height: 44, paddingLeft: '1.75rem', fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 800, boxSizing: 'border-box' }}
            />
          </div>

          {(total > 0 || collected > 0) && (
            <div className="gg-pay-summary">
              <div>
                <small>Bill total</small>
                <strong>{formatRate(total)}</strong>
              </div>
              <div>
                <small>Collected</small>
                <strong style={{ color: 'var(--success)' }}>{formatRate(collected)}</strong>
              </div>
              <div>
                <small>{billBalance > 0 ? 'Pending' : billBalance < 0 ? 'Advance' : 'Status'}</small>
                <strong style={{ color: billBalance > 0 ? 'var(--error)' : 'var(--success)' }}>
                  {billBalance === 0 ? 'Settled' : formatRate(Math.abs(billBalance))}
                </strong>
              </div>
            </div>
          )}
        </div>

        {/* Inline Alerts */}
        {notice && (
          <div role="alert" className={notice.isError ? 'gg-deliver-alert error' : 'gg-deliver-alert'}>
            <AlertCircle size={16} />
            <span>{notice.text}</span>
          </div>
        )}
        {missingItem && (
          <div role="alert" className="gg-deliver-alert error">
            <AlertCircle size={16} />
            <span>Add a name and price per piece for every delivered item.</span>
          </div>
        )}

        {/* Sticky Bottom Save Button */}
        <button
          type="button"
          className="gg-deliver-save"
          disabled={busy || !!missingItem || (!billSaved && !total && !collected) || (billSaved && !collected)}
          onClick={save}
        >
          {busy
            ? 'Saving…'
            : billSaved
              ? `Save payment · ${formatRate(collected)}`
              : total > 0
                ? `Save · ${totalPieces} pcs · ${formatRate(total)}`
                : collected > 0
                  ? `Save payment · ${formatRate(collected)}`
                  : 'Enter items or payment'}
        </button>
      </div>
    </div>
  );
}
