import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Search, AlertTriangle, PackagePlus, PackageMinus,
  RotateCcw, Package, History, X,
} from 'lucide-react';
import { inventoryApi } from '@/lib';
import { StockModal, AddItemModal } from '@/features/inventory';

type Tab = 'ITEMS' | 'HISTORY';
type MoveFilter = 'ALL' | 'IN' | 'OUT' | 'ADJUST';

const MOVE_META: Record<string, { label: string; sign: string; color: string; bg: string; icon: any }> = {
  IN: { label: 'Stock In', sign: '+', color: 'var(--success)', bg: 'var(--success-bg)', icon: PackagePlus },
  OUT: { label: 'Stock Out', sign: '−', color: 'var(--error)', bg: 'var(--error-bg)', icon: PackageMinus },
  ADJUST: { label: 'Adjusted', sign: '=', color: 'var(--accent)', bg: 'var(--accent-subtle)', icon: RotateCcw },
};

export default function InventoryPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('ITEMS');
  const [search, setSearch] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [moveFilter, setMoveFilter] = useState<MoveFilter>('ALL');
  const [historyItem, setHistoryItem] = useState<{ id: string; name: string } | null>(null);
  const [stockModal, setStockModal] = useState<any>(null);
  const [addModal, setAddModal] = useState(false);
  const [addError, setAddError] = useState('');
  const [stockError, setStockError] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['inventory'],
    queryFn: () => inventoryApi.list().then((r) => r.data),
    refetchInterval: 120_000,
  });

  const { data: lowStock } = useQuery({
    queryKey: ['inventory', 'low-stock'],
    queryFn: () => inventoryApi.lowStock().then((r) => r.data),
  });

  const { data: historyData, isLoading: historyLoading, isError: historyError, refetch: refetchHistory } = useQuery({
    queryKey: ['inventory', 'history', historyItem?.id || 'all', moveFilter],
    queryFn: () =>
      inventoryApi
        .history({
          ...(historyItem ? { itemId: historyItem.id } : {}),
          ...(moveFilter !== 'ALL' ? { type: moveFilter } : {}),
          limit: 200,
        })
        .then((r) => r.data),
    enabled: tab === 'HISTORY',
  });

  const stockMutation = useMutation({
    mutationFn: ({ id, data }: any) =>
      inventoryApi.updateStock(id, { ...data, quantity: parseFloat(data.quantity) }),
    onSuccess: () => {
      setStockError('');
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setStockModal(null);
    },
    onError: (err: any) => {
      setStockError(err.response?.data?.error || 'Failed to update stock');
    },
  });

  const createMutation = useMutation({
    mutationFn: (d: any) => inventoryApi.create(d),
    onSuccess: () => {
      setAddError('');
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setAddModal(false);
    },
    onError: (err: any) => {
      setAddError(err.response?.data?.error || 'Failed to add item');
    },
  });

  const items = (data?.data || []).filter((it: any) =>
    !search ||
    it.name?.toLowerCase().includes(search.toLowerCase()) ||
    it.category?.toLowerCase().includes(search.toLowerCase())
  );

  const movements = (historyData?.data || []).filter((m: any) => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.itemName?.toLowerCase().includes(q) ||
      m.reason?.toLowerCase().includes(q) ||
      m.reference?.toLowerCase().includes(q) ||
      m.createdByName?.toLowerCase().includes(q)
    );
  });

  const stockPct = (item: any) =>
    Math.min(100, (item.quantity / Math.max(item.lowStockThreshold * 3, 1)) * 100);

  const openItemHistory = (item: any) => {
    setHistoryItem({ id: item.id, name: item.name });
    setMoveFilter('ALL');
    setHistorySearch('');
    setTab('HISTORY');
  };

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}>
      <div className="page-body" style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}>
        {/* Top Bar: Tabs + Add Item */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
            marginBottom: '1rem',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              background: 'var(--bg-overlay)',
              padding: 3,
              borderRadius: 99,
              border: '1px solid var(--border)',
            }}
          >
            {[
              { key: 'ITEMS' as Tab, label: 'Stock Items', icon: Package },
              { key: 'HISTORY' as Tab, label: 'Stock History', icon: History },
            ].map(({ key, label, icon: Icon }) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.38rem',
                    padding: '0.42rem 0.9rem',
                    borderRadius: 99,
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.82rem',
                    fontWeight: active ? 700 : 500,
                    background: active ? 'var(--bg-raised)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--text-muted)',
                    boxShadow: active ? 'var(--shadow-xs)' : 'none',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <Icon size={14} /> {label}
                </button>
              );
            })}
          </div>

          <button className="btn btn-primary-owner" onClick={() => { setAddError(''); setAddModal(true); }}>
            <Plus size={16} /> Add Item
          </button>
        </div>

        {/* Low stock banner */}
        {tab === 'ITEMS' && lowStock?.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              padding: '0.875rem 1rem',
              borderRadius: 10,
              marginBottom: '1.25rem',
              background: 'var(--warning-bg)',
              border: '1px solid var(--warning-border)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
            }}
          >
            <AlertTriangle size={18} color="var(--warning)" style={{ flexShrink: 0 }} />
            <div>
              <strong style={{ color: 'var(--warning)' }}>{lowStock.length} items</strong>
              <span style={{ color: 'var(--text-secondary)', marginLeft: '0.375rem' }}>
                are below their low-stock threshold and need restocking:
              </span>
              <span style={{ marginLeft: '0.375rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                {lowStock.slice(0, 3).map((i: any) => i.name).join(', ')}
                {lowStock.length > 3 ? '...' : ''}
              </span>
            </div>
          </motion.div>
        )}

        {/* Stats */}
        <div className="responsive-stat-3" style={{ marginBottom: '1.25rem' }}>
          {[
            { label: 'Total Items', value: data?.data?.length || 0, color: 'var(--accent)', bg: 'var(--accent-subtle)' },
            { label: 'Low Stock', value: lowStock?.length || 0, color: 'var(--warning)', bg: 'var(--warning-bg)' },
            { label: 'Out of Stock', value: data?.data?.filter((i: any) => i.quantity === 0).length || 0, color: 'var(--error)', bg: 'var(--error-bg)' },
          ].map(({ label, value, color, bg }) => (
            <div key={label} className="glass-owner" style={{ padding: '0.875rem 1rem', borderColor: 'var(--border)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.25rem', fontWeight: 600 }}>
                {label}
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, fontFamily: 'var(--font-display)', color }}>
                {value}
              </div>
              <div style={{ height: 3, width: 28, borderRadius: 99, background: bg, marginTop: '0.4rem', border: `1px solid ${color}30` }} />
            </div>
          ))}
        </div>

        {/* ── TAB 1: STOCK ITEMS ────────────────────────────── */}
        {tab === 'ITEMS' && (
          <>
            <div style={{ position: 'relative', marginBottom: '1rem', maxWidth: 380 }}>
              <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
              <input
                className="input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by item name or category..."
                style={{ paddingLeft: '2.25rem' }}
              />
            </div>

            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Category</th>
                    <th>Unit</th>
                    <th>Stock Level</th>
                    <th style={{ textAlign: 'right' }}>Qty</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading
                    ? Array.from({ length: 8 }).map((_, i) => (
                        <tr key={i}><td colSpan={6}><div className="skeleton" style={{ height: 14, borderRadius: 4 }} /></td></tr>
                      ))
                    : items.length === 0
                    ? <tr><td colSpan={6} style={{ textAlign: 'center', padding: '3rem', opacity: 0.4 }}>No items found</td></tr>
                    : items.map((item: any) => {
                        const pct = stockPct(item);
                        const isLow = item.quantity <= item.lowStockThreshold;
                        const isOut = item.quantity === 0;
                        return (
                          <tr key={item.id}>
                            <td style={{ fontWeight: 600 }}>
                              {item.name}
                              {isLow && <AlertTriangle size={12} color="var(--warning)" style={{ marginLeft: 4, verticalAlign: 'middle' }} />}
                            </td>
                            <td><span className="badge badge-blue" style={{ fontSize: '0.65rem' }}>{item.category || '—'}</span></td>
                            <td style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>{item.unit}</td>
                            <td style={{ minWidth: 100 }}>
                              <div style={{ height: 6, borderRadius: 99, background: 'var(--border)', overflow: 'hidden' }}>
                                <div
                                  style={{
                                    height: '100%',
                                    borderRadius: 99,
                                    width: `${pct}%`,
                                    background: isOut ? 'var(--error)' : isLow ? 'var(--warning)' : 'var(--success)',
                                    transition: 'width 0.4s',
                                  }}
                                />
                              </div>
                            </td>
                            <td style={{ textAlign: 'right', fontWeight: 700, color: isOut ? 'var(--error)' : isLow ? 'var(--warning)' : 'var(--success)' }}>
                              {item.quantity}
                            </td>
                            <td>
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => { setStockError(''); setStockModal(item); }}
                                >
                                  <PackagePlus size={13} /> Stock
                                </button>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => openItemHistory(item)}
                                  title={`View history for ${item.name}`}
                                  aria-label={`View history for ${item.name}`}
                                >
                                  <History size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* ── TAB 2: STOCK HISTORY ──────────────────────────── */}
        {tab === 'HISTORY' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                {([
                  { key: 'ALL' as MoveFilter, label: 'All' },
                  { key: 'IN' as MoveFilter, label: '+ In' },
                  { key: 'OUT' as MoveFilter, label: '− Out' },
                  { key: 'ADJUST' as MoveFilter, label: '= Set' },
                ]).map((f) => {
                  const active = moveFilter === f.key;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setMoveFilter(f.key)}
                      style={{
                        padding: '0.34rem 0.78rem',
                        borderRadius: 99,
                        fontSize: '0.78rem',
                        fontWeight: active ? 700 : 500,
                        cursor: 'pointer',
                        border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                        background: active ? 'var(--accent)' : 'var(--bg-raised)',
                        color: active ? '#FFFFFF' : 'var(--text-secondary)',
                      }}
                    >
                      {f.label}
                    </button>
                  );
                })}

                {historyItem && (
                  <button
                    type="button"
                    onClick={() => setHistoryItem(null)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      padding: '0.34rem 0.75rem',
                      borderRadius: 99,
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: '1px solid var(--accent-glow)',
                      background: 'var(--accent-subtle)',
                      color: 'var(--accent-dark)',
                    }}
                  >
                    {historyItem.name} <X size={12} />
                  </button>
                )}
              </div>

              <div style={{ position: 'relative', minWidth: 220, flex: '1 1 220px', maxWidth: 320 }}>
                <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
                <input
                  className="input"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search item, reason, bill no..."
                  style={{ paddingLeft: '2.2rem', height: 38 }}
                />
              </div>
            </div>

            {historyLoading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="skeleton" style={{ height: 68, borderRadius: 14 }} />
                ))}
              </div>
            ) : historyError ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '2.5rem 1rem',
                  borderRadius: 'var(--radius-lg)',
                  background: 'var(--error-bg)',
                  border: '1px solid var(--error-border)',
                  color: 'var(--error)',
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: '0.5rem' }}>Couldn’t load stock history</div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => refetchHistory()}>
                  <RotateCcw size={13} /> Try again
                </button>
              </div>
            ) : movements.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '3.25rem 1rem',
                  borderRadius: 'var(--radius-lg)',
                  background: 'var(--bg-raised)',
                  border: '1px dashed var(--border-strong)',
                  color: 'var(--text-muted)',
                }}
              >
                <History size={30} style={{ opacity: 0.35, margin: '0 auto 0.5rem' }} />
                <div style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>No stock movements yet</div>
                <p style={{ fontSize: '0.8rem', margin: '0.25rem 0 0' }}>
                  Adding items or updating stock will appear here automatically.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {movements.map((m: any) => {
                  const meta = MOVE_META[m.type] || MOVE_META.ADJUST;
                  const MoveIcon = meta.icon;
                  const dt = new Date(m.createdAt);
                  return (
                    <div
                      key={m.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        padding: '0.85rem 1rem',
                        borderRadius: 14,
                        background: 'var(--bg-raised)',
                        border: '1px solid var(--border)',
                        boxShadow: 'var(--shadow-xs)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: 11,
                            background: meta.bg,
                            color: meta.color,
                            display: 'grid',
                            placeItems: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <MoveIcon size={18} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                              {m.itemName}
                            </span>
                            <span
                              style={{
                                fontSize: '0.66rem',
                                fontWeight: 700,
                                padding: '1px 7px',
                                borderRadius: 99,
                                background: meta.bg,
                                color: meta.color,
                              }}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginTop: 3, fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                            <span>
                              {dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                              {' · '}
                              {dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            {m.reason && <span>• {m.reason}</span>}
                            {m.reference && (
                              <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                                Ref: {m.reference}
                              </span>
                            )}
                            {m.createdByName && (
                              <span style={{ padding: '1px 6px', borderRadius: 99, background: 'var(--bg-overlay)', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                by {m.createdByName}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div
                        style={{
                          textAlign: 'right',
                          fontFamily: 'var(--font-display)',
                          fontWeight: 800,
                          fontSize: '1.02rem',
                          color: meta.color,
                          whiteSpace: 'nowrap',
                          flexShrink: 0,
                        }}
                      >
                        {meta.sign}{m.quantity} <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>{m.unit}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Stock update modal */}
      <AnimatePresence>
        {stockModal && (
          <StockModal
            item={stockModal}
            onClose={() => { setStockError(''); setStockModal(null); }}
            onUpdate={(id: string, data: any) => { setStockError(''); stockMutation.mutate({ id, data }); }}
            loading={stockMutation.isPending}
            error={stockError}
          />
        )}
      </AnimatePresence>

      {/* Add item modal */}
      <AddItemModal
        isOpen={addModal}
        onClose={() => { setAddError(''); setAddModal(false); }}
        onSubmit={(d) => { setAddError(''); createMutation.mutate(d); }}
        loading={createMutation.isPending}
        error={addError}
      />
    </div>
  );
}
