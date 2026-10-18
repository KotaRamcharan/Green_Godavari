import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users, Plus, Search, Phone, X, Loader2,
  CheckCircle, XCircle, Calendar, IndianRupee,
  ScanFace, Clock, TrendingUp, TrendingDown,
  ChevronRight, Briefcase, Edit2, UserCheck,
} from 'lucide-react';
import { usersApi, attendanceApi, payrollApi } from '@/lib/api';
import { useForm } from 'react-hook-form';

// ── Status colours ─────────────────────────────────────────────
const S_COLOR: Record<string, string> = {
  PRESENT: '#4ADE80', ABSENT: '#FCA5A5', LEAVE: '#C084FC', HALF_DAY: '#60A5FA',
};

// ── Staff Detail Drawer ────────────────────────────────────────
function StaffDrawer({ staff, onClose }: { staff: any; onClose: () => void }) {
  const now = new Date();

  const { data: attData } = useQuery({
    queryKey: ['attendance', 'staff', staff.id],
    queryFn: () => attendanceApi.list({ staffId: staff.id, limit: 30 }).then((r) => r.data),
  });

  const { data: summary } = useQuery({
    queryKey: ['attendance', 'summary-drawer', staff.id],
    queryFn: () =>
      attendanceApi.summary(staff.id, now.getMonth() + 1, now.getFullYear()).then((r) => r.data),
  });

  const { data: payrollData } = useQuery({
    queryKey: ['payroll', 'staff', staff.id],
    queryFn: () => payrollApi.list({ staffId: staff.id, limit: 6 }).then((r) => r.data),
  });

  const records   = attData?.data  || [];
  const payrolls  = payrollData?.data || [];
  const initials  = `${staff.firstName?.[0] ?? ''}${staff.lastName?.[0] ?? ''}`;
  const fullName  = `${staff.firstName} ${staff.lastName}`;

  return (
    <>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 300, backdropFilter: 'blur(4px)' }}
      />

      {/* Drawer */}
      <motion.div
        initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 280 }}
        style={{
          position: 'fixed', top: 0, right: 0, bottom: 0,
          width: 480, zIndex: 301, overflowY: 'auto',
          background: 'var(--bg-raised)', borderLeft: '1px solid var(--border-strong)',
          boxShadow: '-16px 0 48px rgba(0,0,0,0.35)',
        }}
      >
        {/* Header */}
        <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border)', position: 'sticky', top: 0, background: 'var(--bg-raised)', zIndex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem' }}>
            <div style={{
              width: 52, height: 52, borderRadius: 14,
              background: 'var(--accent)', flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontWeight: 800, fontSize: '1.1rem', color: '#fff',
            }}>
              {initials}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>{fullName}</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                {staff.designation || 'Staff'} · {staff.department?.name || 'No Department'}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                <span className={`badge ${staff.isActive ? 'badge-green' : 'badge-red'}`}>
                  {staff.isActive ? 'Active' : 'Inactive'}
                </span>
                {staff.employeeCode && (
                  <span className="badge badge-blue" style={{ fontFamily: 'monospace', fontSize: '0.65rem' }}>
                    {staff.employeeCode}
                  </span>
                )}
              </div>
            </div>
            <button onClick={onClose} className="btn btn-ghost btn-icon btn-sm">
              <X size={16} />
            </button>
          </div>
        </div>

        <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

          {/* Quick info */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.625rem' }}>
            {[
              { icon: Phone,       label: 'Phone',      value: staff.phone      || '—' },
              { icon: IndianRupee, label: 'Daily Wage', value: staff.dailyWage  ? `₹${staff.dailyWage.toLocaleString('en-IN')}` : '—' },
              { icon: IndianRupee, label: 'Base Salary',value: staff.baseSalary ? `₹${staff.baseSalary.toLocaleString('en-IN')}/mo` : '—' },
              { icon: Briefcase,   label: 'Join Date',  value: staff.joiningDate ? new Date(staff.joiningDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—' },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} style={{ padding: '0.75rem', borderRadius: 10, background: 'var(--bg-overlay)', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', marginBottom: '0.25rem' }}>
                  <Icon size={12} style={{ color: 'var(--text-muted)' }} />
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 600 }}>{label}</span>
                </div>
                <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{value}</div>
              </div>
            ))}
          </div>

          {/* This month attendance summary */}
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: '0.625rem' }}>
              {now.toLocaleDateString('en-IN', { month: 'long' })} — Attendance
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              {[
                { label: 'Present', value: summary?.present ?? '—', color: '#16A34A' },
                { label: 'Absent',  value: summary?.absent  ?? '—', color: '#DC2626' },
              ].map(({ label, value, color }) => (
                <div key={label} style={{ padding: '0.75rem', borderRadius: 10, textAlign: 'center', background: `${color}0d`, border: `1px solid ${color}20` }}>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color, fontFamily: 'Outfit' }}>{value}</div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>{label}</div>
                </div>
              ))}
            </div>
            {typeof summary?.salaryDeduction === 'number' && summary.salaryDeduction > 0 && (
              <div style={{ marginTop: '0.625rem', padding: '0.5rem 0.75rem', borderRadius: 8, background: 'rgba(252,165,165,0.07)', fontSize: '0.8rem', color: '#FCA5A5', border: '1px solid rgba(252,165,165,0.15)' }}>
                Deduction this month: ₹{summary.salaryDeduction.toLocaleString('en-IN')}
              </div>
            )}
          </div>

          {/* Recent attendance records */}
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: '0.625rem' }}>
              Recent Attendance
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
              {records.length === 0 ? (
                <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-disabled)', fontSize: '0.82rem' }}>No records yet</div>
              ) : records.slice(0, 10).map((r: any) => (
                <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', padding: '0.5rem 0.625rem', borderRadius: 8, background: 'var(--bg-overlay)' }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: S_COLOR[r.status] || 'var(--border)', flexShrink: 0 }} />
                  <span style={{ fontSize: '0.82rem', flex: 1 }}>
                    {new Date(r.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', weekday: 'short' })}
                  </span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                    {r.checkIn ? new Date(r.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                  </span>
                  <span style={{
                    fontSize: '0.65rem', padding: '0.1rem 0.45rem', borderRadius: 99, fontWeight: 700,
                    background: `${S_COLOR[r.status] || 'var(--border)'}15`,
                    color: S_COLOR[r.status] || 'var(--text-muted)',
                    border: `1px solid ${S_COLOR[r.status] || 'var(--border)'}25`,
                  }}>
                    {r.status}
                  </span>
                  {r.method === 'FACE' && <ScanFace size={11} style={{ color: 'var(--text-disabled)' }} />}
                </div>
              ))}
            </div>
          </div>

          {/* Payroll history */}
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: '0.625rem' }}>
              Payroll History
            </div>
            {payrolls.length === 0 ? (
              <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-disabled)', fontSize: '0.82rem' }}>No payroll records</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
                {payrolls.slice(0, 6).map((p: any) => (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', padding: '0.625rem 0.75rem', borderRadius: 8, background: 'var(--bg-overlay)' }}>
                    <Calendar size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                    <span style={{ fontSize: '0.82rem', flex: 1 }}>
                      {new Date(p.year, p.month - 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
                    </span>
                    <span style={{ fontWeight: 700, fontSize: '0.875rem', color: '#4ADE80', fontFamily: 'Outfit' }}>
                      ₹{(p.netSalary ?? p.amount ?? 0).toLocaleString('en-IN')}
                    </span>
                    <span className={`badge ${p.status === 'PAID' ? 'badge-green' : p.status === 'PROCESSING' ? 'badge-yellow' : 'badge-blue'}`} style={{ fontSize: '0.6rem' }}>
                      {p.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </>
  );
}

// ── Add Staff Modal ────────────────────────────────────────────
function AddStaffModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const { register, handleSubmit, watch, formState: { errors } } = useForm<any>({
    defaultValues: { dailyWage: '' },
  });
  const dailyWage = watch('dailyWage');

  const createMutation = useMutation({
    mutationFn: (d: any) => usersApi.create({
      ...d,
      dailyWage: parseFloat(d.dailyWage) || 0,
      baseSalary: parseFloat(d.dailyWage) * 26 || 0,
      role: 'STAFF',
      password: 'Welcome@123',
      email: `${d.firstName.toLowerCase()}.${d.lastName.toLowerCase()}@staff.local`,
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); onClose(); },
  });

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 500,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }} />
      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 12 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 12 }}
        transition={{ type: 'spring', damping: 26, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'relative', zIndex: 1, width: '100%', maxWidth: 440, maxHeight: '90vh',
          display: 'flex', flexDirection: 'column',
          background: 'var(--bg-raised)', border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-xl)', overflow: 'hidden', boxShadow: 'var(--shadow-xl)',
        }}
      >
        <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Add New Staff</div>
          <button onClick={onClose} className="btn btn-ghost btn-icon btn-sm"><X size={15} /></button>
        </div>
        <form onSubmit={handleSubmit((d) => createMutation.mutate(d))}
          style={{ padding: '1.25rem 1.5rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-group">
              <label className="input-label">First Name *</label>
              <input {...register('firstName', { required: true })} className="input" placeholder="Ravi" autoFocus />
              {errors.firstName && <span className="input-error">Required</span>}
            </div>
            <div className="form-group">
              <label className="input-label">Last Name *</label>
              <input {...register('lastName', { required: true })} className="input" placeholder="Kumar" />
              {errors.lastName && <span className="input-error">Required</span>}
            </div>
          </div>
          <div className="form-group">
            <label className="input-label">Designation</label>
            <input {...register('designation')} className="input" placeholder="e.g. Waiter, Cook, Driver" />
          </div>
          <div className="form-group">
            <label className="input-label">Phone</label>
            <input {...register('phone')} className="input" type="tel" placeholder="+91 98765 43210" />
          </div>
          <div className="form-group">
            <label className="input-label">Daily Wage (₹) *</label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontWeight: 600 }}>₹</span>
              <input {...register('dailyWage', { required: true, min: 1 })} className="input" type="number" step="0.01" placeholder="500" style={{ paddingLeft: '1.75rem' }} />
            </div>
            {dailyWage && !isNaN(parseFloat(dailyWage)) && (
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                ≈ ₹{(parseFloat(dailyWage) * 26).toLocaleString('en-IN')} / month
              </div>
            )}
            {errors.dailyWage && <span className="input-error">Required</span>}
          </div>
          <div style={{ padding: '0.5rem 0.75rem', borderRadius: 8, background: 'rgba(99,102,241,0.07)', border: '1px solid var(--accent-subtle)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            🔑 Temp password: <strong style={{ color: 'var(--accent-light)' }}>Welcome@123</strong>
          </div>
          <button type="submit" className="btn btn-primary-owner" style={{ justifyContent: 'center', marginTop: '0.25rem' }} disabled={createMutation.isPending}>
            {createMutation.isPending ? <><Loader2 size={15} className="animate-spin" /> Adding...</> : <><Plus size={15} /> Add Staff</>}
          </button>
        </form>
      </motion.div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────
export default function StaffPage() {
  const [search, setSearch]           = useState('');
  const [selectedStaff, setSelected]  = useState<any>(null);
  const [showAdd, setShowAdd]         = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['users', 'list'],
    queryFn: () => usersApi.list({ limit: 200 }).then((r) => r.data),
  });

  const staff = (data?.data || []).filter((u: any) =>
    !search || `${u.firstName} ${u.lastName} ${u.phone} ${u.designation}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Users size={24} style={{ color: 'var(--accent)' }} /> Staff
            </h1>
          </div>
          <button className="btn btn-primary-owner" onClick={() => setShowAdd(true)}>
            <Plus size={16} /> Add Staff
          </button>
        </div>
      </div>

      <div className="page-body">
        {/* Search */}
        <div style={{ position: 'relative', marginBottom: '1.25rem', maxWidth: 380 }}>
          <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input className="input" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, designation..." style={{ paddingLeft: '2.25rem' }} />
        </div>

        {isLoading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.75rem' }}>
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 120, borderRadius: 12 }} />)}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.75rem' }}>
            {staff.map((u: any) => (
              <motion.div
                key={u.id}
                whileHover={{ scale: 1.02, y: -2 }}
                whileTap={{ scale: 0.99 }}
                onClick={() => setSelected(u)}
                className="glass"
                style={{ padding: '1.125rem', cursor: 'pointer', transition: 'border-color 0.15s', position: 'relative' }}
              >
                {/* Active dot */}
                <div style={{
                  position: 'absolute', top: 12, right: 12,
                  width: 8, height: 8, borderRadius: '50%',
                  background: u.isActive ? '#4ADE80' : '#FCA5A5',
                  boxShadow: `0 0 0 2px ${u.isActive ? 'rgba(74,222,128,0.25)' : 'rgba(252,165,165,0.25)'}`,
                }} />

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.875rem' }}>
                  <div style={{
                    width: 44, height: 44, borderRadius: 12,
                    background: 'var(--accent)', flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontWeight: 800, fontSize: '0.95rem', color: '#fff',
                  }}>
                    {u.firstName?.[0]}{u.lastName?.[0]}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {u.firstName} {u.lastName}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {u.designation || 'Staff'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', marginBottom: '0.875rem' }}>
                  {u.phone && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      <Phone size={11} /> {u.phone}
                    </div>
                  )}
                  {u.department?.name && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      <Briefcase size={11} /> {u.department.name}
                    </div>
                  )}
                </div>

                {/* Salary bar */}
                <div style={{ padding: '0.5rem 0.625rem', background: 'var(--bg-overlay)', borderRadius: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', marginBottom: '0.3rem' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Daily Wage</span>
                    <span style={{ fontWeight: 700, color: 'var(--accent-light)' }}>
                      ₹{(u.dailyWage || 0).toLocaleString('en-IN')} / day
                    </span>
                  </div>
                  <div style={{ height: 3, background: 'var(--bg-subtle)', borderRadius: 99, overflow: 'hidden' }}>
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(((u.dailyWage || 0) / 2000) * 100, 100)}%` }}
                      transition={{ duration: 0.8, ease: 'easeOut' }}
                      style={{ height: '100%', background: 'var(--accent)', borderRadius: 99 }}
                    />
                  </div>
                </div>

                {/* View details hint */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.25rem', marginTop: '0.625rem', fontSize: '0.72rem', color: 'var(--accent-light)', opacity: 0.7 }}>
                  View details <ChevronRight size={12} />
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {/* Staff Detail Drawer */}
      <AnimatePresence>
        {selectedStaff && (
          <StaffDrawer staff={selectedStaff} onClose={() => setSelected(null)} />
        )}
      </AnimatePresence>

      {/* Add Staff Modal */}
      <AnimatePresence>
        {showAdd && <AddStaffModal onClose={() => setShowAdd(false)} />}
      </AnimatePresence>
    </div>
  );
}
