import { StubPage } from '@/components/StubPage';
import { useQuery } from '@tanstack/react-query';
import { usersApi } from '@/lib/api';
import { motion } from 'framer-motion';
import { Users, Plus, Search, Mail, Phone, Edit2 } from 'lucide-react';
import { useState } from 'react';

export default function StaffPage() {
  const [search, setSearch] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['users', 'list'],
    queryFn: () => usersApi.list({ limit: 50 }).then((r) => r.data),
  });

  const staff = (data?.data || []).filter((u: any) =>
    !search || `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1>Staff Management</h1>
            <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>Manage employees, roles, and permissions</p>
          </div>
          <button className="btn btn-primary-owner"><Plus size={16} /> Add Staff</button>
        </div>
      </div>
      <div className="page-body">
        <div style={{ marginBottom: '1rem', position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
          <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, email..." style={{ paddingLeft: '2.25rem', maxWidth: 360 }} />
        </div>
        {isLoading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.75rem' }}>
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 100, borderRadius: 10 }} />)}
          </div>
        ) : (
          <div className="stagger-children" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '0.75rem' }}>
            {staff.map((u: any) => (
              <motion.div key={u.id} whileHover={{ scale: 1.01 }} className="glass-owner" style={{ padding: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div style={{
                    width: 40, height: 40, borderRadius: '50%',
                    background: 'linear-gradient(135deg, #5C6BC0, #1A237E)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontWeight: 700, fontSize: '0.875rem', flexShrink: 0,
                  }}>
                    {u.firstName?.[0]}{u.lastName?.[0]}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{u.firstName} {u.lastName}</div>
                    <div style={{ fontSize: '0.75rem', opacity: 0.5 }}>{u.designation || 'Staff'}</div>
                  </div>
                  <span className={`badge ${u.isActive ? 'badge-green' : 'badge-red'}`}>
                    {u.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.78rem', opacity: 0.6 }}>
                    <Mail size={12} /> {u.email}
                  </div>
                  {u.phone && <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.78rem', opacity: 0.6 }}>
                    <Phone size={12} /> {u.phone}
                  </div>}
                </div>

                {/* Employment Salary Bar */}
                <div style={{ marginBottom: '1rem', padding: '0.5rem', background: 'rgba(0,0,0,0.15)', borderRadius: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '0.375rem' }}>
                    <span style={{ opacity: 0.6 }}>Base Salary</span>
                    <span style={{ fontWeight: 600, color: '#818CF8' }}>₹{(u.baseSalary || 0).toLocaleString('en-IN')} / mo</span>
                  </div>
                  <div style={{ height: 4, background: 'rgba(255,255,255,0.06)', borderRadius: 99, overflow: 'hidden' }}>
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(((u.baseSalary || 0) / 100000) * 100, 100)}%` }}
                      transition={{ duration: 1, delay: 0.2 }}
                      style={{ height: '100%', background: 'linear-gradient(90deg, #5C6BC0, #818CF8)' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', opacity: 0.5 }}>{u.department?.name || 'No dept'}</span>
                  <button className="btn btn-ghost btn-sm"><Edit2 size={12} /> Edit</button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
