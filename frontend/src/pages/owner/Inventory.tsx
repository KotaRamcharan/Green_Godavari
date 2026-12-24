import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Search, X, Loader2, AlertTriangle, PackagePlus, PackageMinus, RotateCcw } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { inventoryApi } from '@/lib';
import { StockModal, AddItemModal } from '@/features/inventory';

export default function InventoryPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [stockModal, setStockModal] = useState<any>(null);
  const [addModal, setAddModal] = useState(false);

  const [stockError, setStockError] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['inventory'],
    queryFn: () => inventoryApi.list().then((r) => r.data),
    refetchInterval: 30000,
  });

  const { data: lowStock } = useQuery({
    queryKey: ['inventory', 'low-stock'],
    queryFn: () => inventoryApi.lowStock().then((r) => r.data),
  });

  const stockMutation = useMutation({
    mutationFn: ({ id, data }: any) => inventoryApi.updateStock(id, { ...data, quantity: parseFloat(data.quantity) }),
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
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['inventory'] }); setAddModal(false); },
  });

  const { register, handleSubmit, reset } = useForm<any>({ defaultValues: { unit: 'pcs', lowStockThreshold: 10 } });

  const items = (data?.data || []).filter((it: any) =>
    !search || it.name?.toLowerCase().includes(search.toLowerCase()) || it.category?.toLowerCase().includes(search.toLowerCase())
  );

  const stockPct = (item: any) => Math.min(100, (item.quantity / Math.max(item.lowStockThreshold * 3, 1)) * 100);

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}>
      <div className="page-body" style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}>
        {/* Top Action Bar */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
          <button className="btn btn-primary-owner" onClick={() => setAddModal(true)}><Plus size={16} /> Add Item</button>
        </div>
        {/* Low stock banner */}
        {lowStock?.length > 0 && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            style={{ padding: '0.875rem 1rem', borderRadius: 10, marginBottom: '1.25rem',
              background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)',
              display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <AlertTriangle size={18} color="#FCD34D" style={{ flexShrink: 0 }} />
            <div>
              <strong style={{ color: '#FCD34D' }}>{lowStock.length} items</strong>
              <span style={{ opacity: 0.7, marginLeft: '0.375rem' }}>
                are below their low-stock threshold and need restocking:
              </span>
              <span style={{ marginLeft: '0.375rem', opacity: 0.6, fontSize: '0.85rem' }}>
                {lowStock.slice(0, 3).map((i: any) => i.name).join(', ')}{lowStock.length > 3 ? '...' : ''}
              </span>
            </div>
          </motion.div>
        )}

        {/* Stats */}
        <div className="responsive-stat-4" style={{ marginBottom: '1.25rem' }}>
          {[
            { label: 'Total Items', value: data?.data?.length || 0, color: '#9FA8DA' },
            { label: 'Total Value', value: `₹${(data?.data?.reduce((s: number, i: any) => s + i.quantity * i.costPrice, 0) || 0).toLocaleString('en-IN')}`, color: '#4ADE80' },
            { label: 'Low Stock', value: lowStock?.length || 0, color: '#FCD34D' },
            { label: 'Out of Stock', value: data?.data?.filter((i: any) => i.quantity === 0).length || 0, color: '#FCA5A5' },
          ].map(({ label, value, color }) => (
            <div key={label} className="glass-owner" style={{ padding: '0.875rem 1rem', borderColor: `${color}25` }}>
              <div style={{ fontSize: '0.7rem', opacity: 0.5, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.25rem' }}>{label}</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, fontFamily: 'Outfit', color }}>{value}</div>
            </div>
          ))}
        </div>

        {/* Search */}
        <div style={{ position: 'relative', marginBottom: '1rem', maxWidth: 380 }}>
          <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
          <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by item name or category..." style={{ paddingLeft: '2.25rem' }} />
        </div>

        {/* Table */}
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Category</th>
                <th>Unit</th>
                <th>Stock Level</th>
                <th style={{ textAlign: 'right' }}>Qty</th>
                <th style={{ textAlign: 'right' }}>Cost Price</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading
                ? Array.from({ length: 8 }).map((_, i) => <tr key={i}><td colSpan={7}><div className="skeleton" style={{ height: 14, borderRadius: 4 }} /></td></tr>)
                : items.length === 0
                  ? <tr><td colSpan={7} style={{ textAlign: 'center', padding: '3rem', opacity: 0.4 }}>No items found</td></tr>
                  : items.map((item: any) => {
                      const pct = stockPct(item);
                      const isLow = item.quantity <= item.lowStockThreshold;
                      const isOut = item.quantity === 0;
                      return (
                        <tr key={item.id}>
                          <td style={{ fontWeight: 600 }}>
                            {item.name}
                            {isLow && <AlertTriangle size={12} color="#FCD34D" style={{ marginLeft: 4, verticalAlign: 'middle' }} />}
                          </td>
                          <td><span className="badge badge-blue" style={{ fontSize: '0.65rem' }}>{item.category || '—'}</span></td>
                          <td style={{ opacity: 0.6, fontSize: '0.82rem' }}>{item.unit}</td>
                          <td style={{ minWidth: 100 }}>
                            <div style={{ height: 6, borderRadius: 99, background: 'var(--border)', overflow: 'hidden' }}>
                              <div style={{ height: '100%', borderRadius: 99, width: `${pct}%`,
                                background: isOut ? '#DC2626' : isLow ? '#D97706' : '#16A34A',
                                transition: 'width 0.4s' }} />
                            </div>
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: isOut ? '#DC2626' : isLow ? '#D97706' : '#16A34A' }}>
                            {item.quantity}
                          </td>
                          <td style={{ textAlign: 'right', opacity: 0.7, fontSize: '0.85rem' }}>₹{item.costPrice}</td>
                          <td>
                            <button className="btn btn-ghost btn-sm" onClick={() => { setStockError(''); setStockModal(item); }}>
                              <PackagePlus size={13} /> Stock
                            </button>
                          </td>
                        </tr>
                      );
                    })
              }
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock update modal */}
      <AnimatePresence>
        {stockModal && (
          <StockModal item={stockModal} onClose={() => { setStockError(''); setStockModal(null); }}
            onUpdate={(id: string, data: any) => { setStockError(''); stockMutation.mutate({ id, data }); }}
            loading={stockMutation.isPending}
            error={stockError} />
        )}
      </AnimatePresence>

      {/* Add item modal */}
      <AddItemModal
        isOpen={addModal}
        onClose={() => setAddModal(false)}
        onSubmit={(d) => createMutation.mutate(d)}
        loading={createMutation.isPending}
      />
    </div>
  );
}
