import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Download, Search, X, Loader2, Link, Send } from 'lucide-react';
import { useForm, useFieldArray } from 'react-hook-form';
import { invoicesApi, customersApi } from '@/lib/api';

const STATUS_BADGE: Record<string, string> = {
  DRAFT: 'badge-blue', SENT: 'badge-yellow', PAID: 'badge-green',
  PARTIAL: 'badge-purple', OVERDUE: 'badge-red', CANCELLED: 'badge-red',
};

function InvoiceModal({ open, onClose, onCreate, loading }: any) {
  const { data: customers } = useQuery({ queryKey: ['customers'], queryFn: () => customersApi.list().then((r) => r.data) });
  const { register, handleSubmit, control, watch, reset } = useForm<any>({
    defaultValues: {
      gstRate: 18, discount: 0, dueDate: '',
      items: [{ description: '', quantity: 1, unitPrice: 0, unit: 'pcs', hsnCode: '' }],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });

  const items = watch('items') || [];
  const gstRate = parseFloat(watch('gstRate') as any) || 0;
  const discount = parseFloat(watch('discount') as any) || 0;
  const subtotal = items.reduce((s: number, i: any) => s + (parseFloat(i.quantity) || 0) * (parseFloat(i.unitPrice) || 0), 0);
  const discountAmt = (subtotal * discount) / 100;
  const taxable = subtotal - discountAmt;
  const gstAmt = (taxable * gstRate) / 100;
  const total = taxable + gstAmt;

  const submit = (data: any) => {
    onCreate({
      ...data,
      gstRate: parseFloat(data.gstRate),
      discount: parseFloat(data.discount),
      items: data.items.map((i: any) => ({ ...i, quantity: parseFloat(i.quantity), unitPrice: parseFloat(i.unitPrice) })),
    });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 200, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '1rem', overflowY: 'auto' }}>
          <motion.div initial={{ scale: 0.95, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }}
            className="glass-owner" style={{ width: '100%', maxWidth: 680, padding: '1.75rem', borderRadius: 16, margin: '2rem 0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h3>New GST Invoice</h3>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => { onClose(); reset(); }}><X size={16} /></button>
            </div>

            <form onSubmit={handleSubmit(submit)}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.875rem', marginBottom: '1.25rem' }}>
                <div className="form-group">
                  <label className="input-label">Customer *</label>
                  <select {...register('customerId', { required: true })} className="input">
                    <option value="">Select customer</option>
                    {customers?.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="input-label">Invoice Number *</label>
                  <input {...register('invoiceNumber', { required: true })} className="input" placeholder="INV-2024-001" />
                </div>
                <div className="form-group">
                  <label className="input-label">Issue Date *</label>
                  <input {...register('issueDate', { required: true })} className="input" type="date" defaultValue={new Date().toISOString().split('T')[0]} />
                </div>
                <div className="form-group">
                  <label className="input-label">Due Date</label>
                  <input {...register('dueDate')} className="input" type="date" />
                </div>
              </div>

              {/* Line items */}
              <div style={{ marginBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.625rem' }}>
                  <label className="input-label" style={{ margin: 0 }}>Line Items</label>
                  <button type="button" className="btn btn-ghost btn-sm"
                    onClick={() => append({ description: '', quantity: 1, unitPrice: 0, unit: 'pcs', hsnCode: '' })}>
                    <Plus size={13} /> Add Item
                  </button>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', padding: '0.375rem 0.5rem', fontSize: '0.7rem', opacity: 0.5, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  <div style={{ flex: 3 }}>Description</div>
                  <div style={{ flex: 1 }}>HSN</div>
                  <div style={{ width: 60 }}>Qty</div>
                  <div style={{ width: 90 }}>Unit Price</div>
                  <div style={{ width: 32 }} />
                </div>

                {fields.map((field, i) => (
                  <div key={field.id} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem', alignItems: 'center' }}>
                    <input {...register(`items.${i}.description`)} className="input" placeholder="Item description" style={{ flex: 3 }} />
                    <input {...register(`items.${i}.hsnCode`)} className="input" placeholder="HSN" style={{ flex: 1 }} />
                    <input {...register(`items.${i}.quantity`)} className="input" type="number" min="0" step="0.01" style={{ width: 60, textAlign: 'right' }} />
                    <input {...register(`items.${i}.unitPrice`)} className="input" type="number" min="0" step="0.01" placeholder="0.00" style={{ width: 90, textAlign: 'right' }} />
                    <button type="button" className="btn btn-danger btn-icon btn-sm" onClick={() => remove(i)} style={{ width: 32, height: 32 }}><X size={13} /></button>
                  </div>
                ))}
              </div>

              {/* Totals */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.25rem' }}>
                <div className="form-group">
                  <label className="input-label">Discount (%)</label>
                  <input {...register('discount')} className="input" type="number" min="0" max="100" step="0.01" />
                </div>
                <div className="form-group">
                  <label className="input-label">GST Rate (%)</label>
                  <select {...register('gstRate')} className="input">
                    {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r}%</option>)}
                  </select>
                </div>
              </div>

              {/* Summary */}
              <div className="glass" style={{ padding: '1rem', marginBottom: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
                {[
                  { label: 'Subtotal', value: subtotal },
                  { label: `Discount (${discount}%)`, value: -discountAmt },
                  { label: `GST (${gstRate}%)`, value: gstAmt },
                ].map(({ label, value }) => (
                  <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', opacity: 0.7 }}>
                    <span>{label}</span>
                    <span style={{ color: value < 0 ? '#FCA5A5' : undefined }}>₹{Math.abs(value).toFixed(2)}</span>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '1rem', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '0.375rem', marginTop: '0.25rem' }}>
                  <span>Total</span>
                  <span style={{ color: '#4ADE80' }}>₹{total.toFixed(2)}</span>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '1.25rem' }}>
                <label className="input-label">Notes</label>
                <input {...register('notes')} className="input" placeholder="Payment terms, bank details..." />
              </div>

              <button type="submit" disabled={loading} className="btn btn-primary-owner btn-lg" style={{ width: '100%', justifyContent: 'center' }}>
                {loading ? <><Loader2 size={16} className="animate-spin" /> Creating...</> : 'Create Invoice'}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function InvoicesPage() {
  const qc = useQueryClient();
  const [modal, setModal] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const { data, isLoading } = useQuery({
    queryKey: ['invoices', statusFilter],
    queryFn: () => invoicesApi.list({ status: statusFilter === 'ALL' ? undefined : statusFilter, limit: 50 }).then((r) => r.data),
  });

  const createMutation = useMutation({
    mutationFn: (d: any) => invoicesApi.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['invoices'] }); setModal(false); },
  });

  const copyUpiLink = async (id: string) => {
    try {
      const res = await invoicesApi.getUpiLink(id);
      await navigator.clipboard.writeText(res.data.upiLink);
      alert('UPI link copied!');
    } catch { alert('Could not generate UPI link'); }
  };

  const invoices = (data?.data || []).filter((inv: any) =>
    !search || inv.invoiceNumber?.toLowerCase().includes(search.toLowerCase()) || inv.customer?.name?.toLowerCase().includes(search.toLowerCase())
  );

  const stats = {
    paid:    (data?.data || []).filter((i: any) => i.status === 'PAID').reduce((s: number, i: any) => s + i.totalAmount, 0),
    pending: (data?.data || []).filter((i: any) => ['SENT','PARTIAL'].includes(i.status)).reduce((s: number, i: any) => s + i.totalAmount, 0),
    overdue: (data?.data || []).filter((i: any) => i.status === 'OVERDUE').length,
  };

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1>📄 Invoices</h1>
            <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>GST-compliant billing · UPI links · PDF payslips</p>
          </div>
          <div style={{ display: 'flex', gap: '0.625rem' }}>
            <button className="btn btn-ghost btn-sm"><Download size={15} /> Export</button>
            <button className="btn btn-primary-owner" onClick={() => setModal(true)}><Plus size={16} /> New Invoice</button>
          </div>
        </div>
      </div>

      <div className="page-body">
        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.875rem', marginBottom: '1.25rem' }}>
          {[
            { label: 'Collected', value: `₹${stats.paid.toLocaleString('en-IN')}`, color: '#4ADE80' },
            { label: 'Pending', value: `₹${stats.pending.toLocaleString('en-IN')}`, color: '#FCD34D' },
            { label: 'Overdue Count', value: stats.overdue, color: '#FCA5A5' },
          ].map(({ label, value, color }) => (
            <div key={label} className="glass-owner" style={{ padding: '1rem 1.25rem', borderColor: `${color}25` }}>
              <div style={{ fontSize: '0.7rem', opacity: 0.5, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.25rem' }}>{label}</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 800, fontFamily: 'Outfit', color }}>{value}</div>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
            <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
            <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice or customer..." style={{ paddingLeft: '2.25rem' }} />
          </div>
          <div style={{ display: 'flex', gap: '0.375rem', flexWrap: 'wrap' }}>
            {['ALL', 'DRAFT', 'SENT', 'PAID', 'PARTIAL', 'OVERDUE'].map((s) => (
              <button key={s} onClick={() => setStatusFilter(s)}
                className={`btn btn-sm ${statusFilter === s ? 'btn-primary-owner' : 'btn-ghost'}`}>
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Invoice #</th>
                <th>Customer</th>
                <th>Issue Date</th>
                <th>Due Date</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Amount</th>
                <th style={{ textAlign: 'right' }}>Paid</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading
                ? Array.from({ length: 6 }).map((_, i) => <tr key={i}><td colSpan={8}><div className="skeleton" style={{ height: 14, borderRadius: 4 }} /></td></tr>)
                : invoices.length === 0
                  ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: '3rem', opacity: 0.4 }}>No invoices found</td></tr>
                  : invoices.map((inv: any) => (
                      <tr key={inv.id}>
                        <td style={{ fontWeight: 600, fontFamily: 'Outfit' }}>{inv.invoiceNumber}</td>
                        <td>{inv.customer?.name || '—'}</td>
                        <td style={{ opacity: 0.7, fontSize: '0.82rem' }}>{new Date(inv.issueDate).toLocaleDateString('en-IN')}</td>
                        <td style={{ opacity: 0.7, fontSize: '0.82rem' }}>
                          <span style={{ color: inv.status === 'OVERDUE' ? '#FCA5A5' : undefined }}>
                            {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString('en-IN') : '—'}
                          </span>
                        </td>
                        <td><span className={`badge ${STATUS_BADGE[inv.status] || 'badge-blue'}`}>{inv.status}</span></td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>₹{inv.totalAmount?.toLocaleString('en-IN')}</td>
                        <td style={{ textAlign: 'right', color: '#4ADE80' }}>₹{inv.paidAmount?.toLocaleString('en-IN') || 0}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.375rem' }}>
                            <button className="btn btn-ghost btn-sm btn-icon" title="Copy UPI Link" onClick={() => copyUpiLink(inv.id)}><Link size={13} /></button>
                            <button className="btn btn-ghost btn-sm btn-icon" title="Send to customer"><Send size={13} /></button>
                            <button className="btn btn-ghost btn-sm btn-icon" title="Download PDF"><Download size={13} /></button>
                          </div>
                        </td>
                      </tr>
                    ))
              }
            </tbody>
          </table>
        </div>
      </div>

      <InvoiceModal open={modal} onClose={() => setModal(false)} onCreate={createMutation.mutate} loading={createMutation.isPending} />
    </div>
  );
}
