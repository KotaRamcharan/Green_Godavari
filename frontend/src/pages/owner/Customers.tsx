import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Search, X, Loader2, Phone, Building2, CreditCard, MapPin } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { customersApi } from '@/lib/api';

function CustomerRow({ customer, onClick }: any) {
  const balance = customer.balance ?? 0;
  return (
    <tr onClick={onClick} style={{ cursor: 'pointer' }}>
      <td>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
          <div style={{ width: 34, height: 34, borderRadius: 8, background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8rem', flexShrink: 0, color: '#fff' }}>
            {customer.name?.[0]}
          </div>
          <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{customer.name}</div>
        </div>
      </td>
      <td style={{ opacity: 0.7, fontSize: '0.82rem' }}>{customer.phone || '—'}</td>
      <td style={{ opacity: 0.6, fontSize: '0.8rem' }}>{customer.city || '—'}</td>
      <td style={{ textAlign: 'right', fontWeight: 700, color: balance >= 0 ? '#4ADE80' : '#FCA5A5' }}>
        ₹{Math.abs(balance).toLocaleString('en-IN')}
        <span style={{ fontSize: '0.65rem', opacity: 0.5, marginLeft: '0.25rem' }}>{balance >= 0 ? 'CR' : 'DR'}</span>
      </td>
      <td style={{ opacity: 0.6, fontSize: '0.82rem' }}>₹{customer.creditLimit?.toLocaleString('en-IN') || '—'}</td>
      <td><span className={`badge ${customer.isActive ? 'badge-green' : 'badge-red'}`}>{customer.isActive ? 'Active' : 'Inactive'}</span></td>
    </tr>
  );
}

export default function CustomersPage() {
  const qc = useQueryClient();
  const [modal, setModal] = useState(false);
  const [search, setSearch] = useState('');
  const { register, handleSubmit, reset } = useForm();

  const { data, isLoading } = useQuery({
    queryKey: ['customers'],
    queryFn: () => customersApi.list().then((r) => r.data),
  });

  const createMutation = useMutation({
    mutationFn: (d: any) => customersApi.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['customers'] }); setModal(false); reset(); },
  });

  const customers = (data || []).filter((c: any) =>
    !search || `${c.name} ${c.phone} ${c.city}`.toLowerCase().includes(search.toLowerCase())
  );

  const totalReceivable = customers.filter((c: any) => (c.balance ?? 0) < 0).reduce((s: number, c: any) => s + Math.abs(c.balance ?? 0), 0);
  const totalPayable    = customers.filter((c: any) => (c.balance ?? 0) >= 0).reduce((s: number, c: any) => s + (c.balance ?? 0), 0);

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1>🏢 Customers</h1>
            <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>Customer ledger · Credit limits · Balance tracking</p>
          </div>
          <button className="btn btn-primary-owner" onClick={() => setModal(true)}><Plus size={16} /> Add Customer</button>
        </div>
      </div>

      <div className="page-body">
        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.875rem', marginBottom: '1.25rem' }}>
          {[
            { label: 'Total Customers',      value: customers.length,                                         color: '#9FA8DA' },
            { label: 'Total Receivable (DR)', value: `₹${totalReceivable.toLocaleString('en-IN')}`,           color: '#FCA5A5' },
            { label: 'Total Paid Ahead (CR)', value: `₹${totalPayable.toLocaleString('en-IN')}`,              color: '#4ADE80' },
          ].map(({ label, value, color }) => (
            <div key={label} className="glass" style={{ padding: '1rem 1.25rem', borderColor: `${color}25` }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.25rem' }}>{label}</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, fontFamily: 'Plus Jakarta Sans', color }}>{value}</div>
            </div>
          ))}
        </div>

        {/* Search */}
        <div style={{ position: 'relative', marginBottom: '1rem', maxWidth: 380 }}>
          <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
          <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, phone, city..." style={{ paddingLeft: '2.25rem' }} />
        </div>

        {/* Table */}
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th>City</th>
                <th style={{ textAlign: 'right' }}>Balance</th>
                <th>Credit Limit</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {isLoading
                ? Array.from({ length: 6 }).map((_, i) => <tr key={i}><td colSpan={6}><div className="skeleton" style={{ height: 14, borderRadius: 4 }} /></td></tr>)
                : customers.length === 0
                  ? <tr><td colSpan={6} style={{ textAlign: 'center', padding: '3rem', opacity: 0.4 }}>No customers yet. Add your first customer.</td></tr>
                  : customers.map((c: any) => <CustomerRow key={c.id} customer={c} onClick={() => {}} />)
              }
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Customer Modal */}
      <AnimatePresence>
        {modal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => { setModal(false); reset(); }}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', backdropFilter: 'blur(4px)' }}>
            <motion.div initial={{ scale: 0.95, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              style={{ width: '100%', maxWidth: 440, background: 'var(--bg-raised)', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius-xl)', overflow: 'hidden', boxShadow: 'var(--shadow-xl)' }}>
              <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Add Customer</div>
                <button className="btn btn-ghost btn-icon btn-sm" onClick={() => { setModal(false); reset(); }}><X size={15} /></button>
              </div>
              <form onSubmit={handleSubmit((d) => createMutation.mutate({ ...d, creditLimit: parseFloat(d.creditLimit as string) || 0 }))}
                style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
                <div className="form-group">
                  <label className="input-label"><Building2 size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />Business / Customer Name *</label>
                  <input {...register('name', { required: true })} className="input" placeholder="ABC Traders" autoFocus />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="form-group">
                    <label className="input-label"><Phone size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />Phone</label>
                    <input {...register('phone')} className="input" type="tel" placeholder="+91 98765 43210" />
                  </div>
                  <div className="form-group">
                    <label className="input-label"><MapPin size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />City</label>
                    <input {...register('city')} className="input" placeholder="Hyderabad" />
                  </div>
                </div>
                <div className="form-group">
                  <label className="input-label">Address</label>
                  <input {...register('address')} className="input" placeholder="Full address" />
                </div>
                <div className="form-group">
                  <label className="input-label"><CreditCard size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />Credit Limit (₹)</label>
                  <input {...register('creditLimit')} className="input" type="number" min="0" step="1000" defaultValue={0} />
                </div>
                <button type="submit" disabled={createMutation.isPending} className="btn btn-primary-owner" style={{ justifyContent: 'center', marginTop: '0.25rem' }}>
                  {createMutation.isPending ? <><Loader2 size={16} className="animate-spin" /> Saving...</> : 'Add Customer'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
