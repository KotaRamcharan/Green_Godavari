import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Search, X, Loader2, AlertTriangle, PackagePlus, PackageMinus, RotateCcw } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { inventoryApi } from '@/lib/api';

function StockModal({ item, onClose, onUpdate, loading }: any) {
  const { register, handleSubmit, reset, watch } = useForm<any>({ defaultValues: { type: 'IN', quantity: 1, reason: 'PURCHASE' } });
  const type = watch('type');

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
      <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}
        className="glass-owner" style={{ width: '100%', maxWidth: 420, padding: '1.75rem', borderRadius: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <h3>Update Stock</h3>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={() => { onClose(); reset(); }}><X size={16} /></button>
        </div>
        <p style={{ opacity: 0.5, fontSize: '0.85rem', marginBottom: '1.25rem' }}>
          {item.name} · Current: <strong style={{ color: '#FCD34D' }}>{item.quantity} {item.unit}</strong>
        </p>
        <form onSubmit={handleSubmit((d) => onUpdate(item.id, d))} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
            {[{ key: 'IN', label: '+ In', icon: PackagePlus, color: '#4ADE80' }, { key: 'OUT', label: '- Out', icon: PackageMinus, color: '#FCA5A5' }, { key: 'ADJUST', label: '= Set', icon: RotateCcw, color: '#60A5FA' }].map(({ key, label, icon: Icon, color }) => (
              <label key={key} style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem',
                padding: '0.625rem', borderRadius: 8, cursor: 'pointer',
                border: `1px solid ${type === key ? `${color}50` : 'rgba(255,255,255,0.1)'}`,
                background: type === key ? `${color}15` : 'transparent',
                color: type === key ? color : 'rgba(255,255,255,0.5)',
                fontSize: '0.78rem', fontWeight: 600, transition: 'all 0.2s',
              }}>
                <input type="radio" {...register('type')} value={key} style={{ display: 'none' }} />
                <Icon size={16} />{label}
              </label>
            ))}
          </div>
          <div className="form-group">
            <label className="input-label">Quantity</label>
            <input {...register('quantity', { required: true, min: 1 })} className="input" type="number" min="1" />
          </div>
          <div className="form-group">
            <label className="input-label">Reason</label>
            <select {...register('reason')} className="input">
              {['PURCHASE', 'SALE', 'RETURN', 'DAMAGE', 'CORRECTION', 'TRANSFER', 'OTHER'].map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="input-label">Reference</label>
            <input {...register('reference')} className="input" placeholder="Bill / order No." />
          </div>
          <button type="submit" disabled={loading} className="btn btn-primary-owner btn-lg" style={{ justifyContent: 'center' }}>
            {loading ? <Loader2 size={16} className="animate-spin" /> : 'Update Stock'}
          </button>
        </form>
      </motion.div>
    </motion.div>
  );
}

export default function InventoryPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [stockModal, setStockModal] = useState<any>(null);
  const [addModal, setAddModal] = useState(false);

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
    mutationFn: ({ id, data }: any) => inventoryApi.updateStock(id, { ...data, quantity: parseInt(data.quantity) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['inventory'] }); setStockModal(null); },
  });

  const createMutation = useMutation({
    mutationFn: (d: any) => inventoryApi.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['inventory'] }); setAddModal(false); },
  });

  const { register, handleSubmit, reset } = useForm<any>({ defaultValues: { unit: 'pcs', gstRate: 18, lowStockThreshold: 10 } });

  const items = (data?.data || []).filter((it: any) =>
    !search || it.name?.toLowerCase().includes(search.toLowerCase()) || it.sku?.toLowerCase().includes(search.toLowerCase())
  );

  const stockPct = (item: any) => Math.min(100, (item.quantity / Math.max(item.lowStockThreshold * 3, 1)) * 100);

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1>📦 Inventory</h1>
            <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>Stock management · Low-stock alerts · HSN codes</p>
          </div>
          <button className="btn btn-primary-owner" onClick={() => setAddModal(true)}><Plus size={16} /> Add Item</button>
        </div>
      </div>

      <div className="page-body">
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
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem', marginBottom: '1.25rem' }}>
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
          <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or SKU..." style={{ paddingLeft: '2.25rem' }} />
        </div>

        {/* Table */}
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>SKU</th>
                <th>Category</th>
                <th>Unit</th>
                <th>Stock Level</th>
                <th style={{ textAlign: 'right' }}>Qty</th>
                <th style={{ textAlign: 'right' }}>Cost Price</th>
                <th style={{ textAlign: 'right' }}>Sell Price</th>
                <th>GST%</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading
                ? Array.from({ length: 8 }).map((_, i) => <tr key={i}><td colSpan={10}><div className="skeleton" style={{ height: 14, borderRadius: 4 }} /></td></tr>)
                : items.length === 0
                  ? <tr><td colSpan={10} style={{ textAlign: 'center', padding: '3rem', opacity: 0.4 }}>No items found</td></tr>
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
                          <td style={{ opacity: 0.6, fontSize: '0.8rem', fontFamily: 'monospace' }}>{item.sku || '—'}</td>
                          <td><span className="badge badge-blue" style={{ fontSize: '0.65rem' }}>{item.category || '—'}</span></td>
                          <td style={{ opacity: 0.6, fontSize: '0.82rem' }}>{item.unit}</td>
                          <td style={{ minWidth: 100 }}>
                            <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                              <div style={{ height: '100%', borderRadius: 99, width: `${pct}%`,
                                background: isOut ? '#EF4444' : isLow ? '#F59E0B' : '#22C55E',
                                transition: 'width 0.4s' }} />
                            </div>
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: isOut ? '#FCA5A5' : isLow ? '#FCD34D' : '#4ADE80' }}>
                            {item.quantity}
                          </td>
                          <td style={{ textAlign: 'right', opacity: 0.7, fontSize: '0.85rem' }}>₹{item.costPrice}</td>
                          <td style={{ textAlign: 'right', opacity: 0.7, fontSize: '0.85rem' }}>₹{item.sellingPrice}</td>
                          <td style={{ opacity: 0.6, fontSize: '0.82rem' }}>{item.gstRate}%</td>
                          <td>
                            <button className="btn btn-ghost btn-sm" onClick={() => setStockModal(item)}>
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
          <StockModal item={stockModal} onClose={() => setStockModal(null)}
            onUpdate={(id: string, data: any) => stockMutation.mutate({ id, data })}
            loading={stockMutation.isPending} />
        )}
      </AnimatePresence>

      {/* Add item modal */}
      <AnimatePresence>
        {addModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}
              className="glass-owner" style={{ width: '100%', maxWidth: 560, padding: '1.75rem', borderRadius: 16, maxHeight: '90vh', overflowY: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                <h3>Add Inventory Item</h3>
                <button className="btn btn-ghost btn-icon btn-sm" onClick={() => { setAddModal(false); reset(); }}><X size={16} /></button>
              </div>
              <form onSubmit={handleSubmit((d) => createMutation.mutate(d))} style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="form-group">
                    <label className="input-label">Item Name *</label>
                    <input {...register('name', { required: true })} className="input" placeholder="e.g. A4 Paper Ream" />
                  </div>
                  <div className="form-group">
                    <label className="input-label">SKU</label>
                    <input {...register('sku')} className="input" placeholder="PROD-001" />
                  </div>
                  <div className="form-group">
                    <label className="input-label">Category</label>
                    <input {...register('category')} className="input" placeholder="Stationery, Electronics..." />
                  </div>
                  <div className="form-group">
                    <label className="input-label">HSN Code</label>
                    <input {...register('hsnCode')} className="input" placeholder="4820" />
                  </div>
                  <div className="form-group">
                    <label className="input-label">Unit</label>
                    <select {...register('unit')} className="input">
                      {['pcs', 'kg', 'g', 'l', 'ml', 'box', 'pack', 'set', 'pair', 'roll', 'sheet', 'dozen'].map((u) => <option key={u}>{u}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="input-label">Opening Stock</label>
                    <input {...register('quantity')} className="input" type="number" min="0" defaultValue={0} />
                  </div>
                  <div className="form-group">
                    <label className="input-label">Low Stock Alert</label>
                    <input {...register('lowStockThreshold')} className="input" type="number" min="0" />
                  </div>
                  <div className="form-group">
                    <label className="input-label">GST Rate (%)</label>
                    <select {...register('gstRate')} className="input">
                      {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r}%</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="input-label">Cost Price (₹)</label>
                    <input {...register('costPrice')} className="input" type="number" step="0.01" min="0" defaultValue={0} />
                  </div>
                  <div className="form-group">
                    <label className="input-label">Selling Price (₹)</label>
                    <input {...register('sellingPrice')} className="input" type="number" step="0.01" min="0" defaultValue={0} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="input-label">Barcode</label>
                  <input {...register('barcode')} className="input" placeholder="Scan or enter barcode" />
                </div>
                <button type="submit" disabled={createMutation.isPending} className="btn btn-primary-owner btn-lg" style={{ justifyContent: 'center' }}>
                  {createMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : 'Add Item'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
