import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users, Plus, Search, Phone, X, Loader2,
  Calendar, IndianRupee,
  ChevronRight, Briefcase, Truck, Wallet,
} from 'lucide-react';
import { usersApi, STANDARD_DEPARTMENTS } from '@/lib';
import { useForm } from 'react-hook-form';
import { StaffDrawer } from '@/features/staff';
import { useNotificationStore } from '@/stores';

// ── Add Staff Modal ────────────────────────────────────────────
function AddStaffModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [salaryType, setSalaryType] = useState<'DAILY' | 'MONTHLY'>('DAILY');
  const [selectedDept, setSelectedDept] = useState<string>('Delivery & Logistics');
  const [customDept, setCustomDept] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const allDepts = STANDARD_DEPARTMENTS;

  const { register, handleSubmit, watch, formState: { errors } } = useForm<any>({
    defaultValues: { wageOrSalary: '', password: 'REDACTED_DEMO_STAFF_PW' },
  });
  const wageOrSalary = watch('wageOrSalary');
  const enteredPhone = watch('phone');
  const enteredEmail = watch('email');

  const createMutation = useMutation({
    mutationFn: async (d: any) => {
      setSubmitError('');
      const phoneClean = d.phone?.trim() || '';
      const emailClean = d.email?.trim() || '';

      if (!phoneClean && !emailClean) {
        throw new Error('Please provide either a mobile number or email address for the staff login account.');
      }

      const numVal = parseFloat(d.wageOrSalary) || 0;
      const dailyWage = salaryType === 'DAILY' ? numVal : Math.round(numVal / 26);
      const baseSalary = salaryType === 'DAILY' ? numVal * 26 : numVal;
      const deptName = selectedDept === '__CUSTOM__' ? (customDept.trim() || 'General Staff') : selectedDept;

      return usersApi.create({
        firstName: d.firstName.trim(),
        lastName: d.lastName.trim(),
        phone: phoneClean || undefined,
        email: emailClean || undefined,
        password: d.password?.trim() || 'REDACTED_DEMO_STAFF_PW',
        designation: d.designation?.trim() || deptName,
        dailyWage,
        baseSalary,
        departmentName: deptName,
        assignedVehicle: d.assignedVehicle?.trim() || undefined,
        role: 'STAFF',
      });
    },
    onSuccess: (_, d: any) => {
      qc.invalidateQueries({ queryKey: ['users'] });
      const loginId = d.phone?.trim() || d.email?.trim() || `${d.firstName} (Staff)`;
      const pwd = d.password?.trim() || 'REDACTED_DEMO_STAFF_PW';
      useNotificationStore.getState().triggerScreenPopup({
        title: 'Staff Account Created',
        message: `${d.firstName} ${d.lastName} is registered. Login ID: "${loginId}" | Password: "${pwd}"`,
        type: 'success',
      });
      onClose();
    },
    onError: (err: any) => {
      setSubmitError(err.response?.data?.error || err.message || 'Failed to add staff member');
    },
  });

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 500,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '0.75rem',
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
          position: 'relative', zIndex: 1, width: '100%', maxWidth: 440, maxHeight: '92vh',
          display: 'flex', flexDirection: 'column',
          background: 'var(--bg-raised)', border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-lg)', overflow: 'hidden', boxShadow: 'var(--shadow-xl)',
        }}
      >
        <div style={{ padding: '0.875rem 1.125rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.925rem' }}>Add New Staff</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Choose department and salary structure</div>
          </div>
          <button onClick={onClose} className="btn btn-ghost btn-icon btn-sm"><X size={15} /></button>
        </div>

        <form onSubmit={handleSubmit((d) => createMutation.mutate(d))}
          style={{ padding: '1rem 1.125rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          
          {submitError && (
            <div style={{
              padding: '0.625rem 0.75rem', borderRadius: 8,
              background: 'var(--error-bg)', border: '1px solid var(--error-border)',
              color: 'var(--error)', fontSize: '0.8rem',
            }}>
              {submitError}
            </div>
          )}

          {/* First & Last Name */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.625rem' }}>
            <div className="form-group">
              <label className="input-label" style={{ fontSize: '0.75rem' }}>First Name *</label>
              <input {...register('firstName', { required: true })} className="input" placeholder="e.g. Ravi" autoFocus style={{ height: 36, fontSize: '0.85rem' }} />
              {errors.firstName && <span className="input-error">Required</span>}
            </div>
            <div className="form-group">
              <label className="input-label" style={{ fontSize: '0.75rem' }}>Last Name *</label>
              <input {...register('lastName', { required: true })} className="input" placeholder="e.g. Kumar" style={{ height: 36, fontSize: '0.85rem' }} />
              {errors.lastName && <span className="input-error">Required</span>}
            </div>
          </div>

          {/* Account Login Credentials */}
          <div style={{
            background: 'var(--bg-overlay)',
            border: '1px solid var(--border)',
            borderRadius: 8,
            padding: '0.75rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.625rem',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--accent)' }}>
                🔑 Staff Sign-in Credentials
              </span>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                Mobile or Email required
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.625rem' }}>
              <div className="form-group">
                <label className="input-label" style={{ fontSize: '0.72rem' }}>
                  Mobile Number {!enteredEmail && <span style={{ color: 'var(--error)' }}>*</span>}
                </label>
                <input
                  {...register('phone')}
                  className="input"
                  type="tel"
                  placeholder="e.g. 9876543210"
                  style={{ height: 36, fontSize: '0.85rem' }}
                />
              </div>

              <div className="form-group">
                <label className="input-label" style={{ fontSize: '0.72rem' }}>
                  Email Address {!enteredPhone && <span style={{ color: 'var(--error)' }}>*</span>}
                </label>
                <input
                  {...register('email')}
                  className="input"
                  type="email"
                  placeholder="e.g. ravi@company.com"
                  style={{ height: 36, fontSize: '0.85rem' }}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="input-label" style={{ fontSize: '0.72rem' }}>
                Initial Password
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  {...register('password')}
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="REDACTED_DEMO_STAFF_PW"
                  style={{ height: 36, fontSize: '0.85rem', paddingRight: '4.5rem' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.7rem', color: 'var(--text-muted)',
                  }}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                Staff can use this password with their mobile number or email to sign in.
              </div>
            </div>
          </div>

          {/* Department Selection */}
          <div className="form-group">
            <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem' }}>
              <Briefcase size={12} style={{ color: 'var(--accent)' }} /> Department *
            </label>
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="input"
              style={{ height: 36, fontSize: '0.85rem' }}
            >
              {allDepts.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
              <option value="__CUSTOM__">+ Add Custom Department...</option>
            </select>
            {selectedDept === '__CUSTOM__' && (
              <input
                className="input"
                placeholder="Enter new department name"
                value={customDept}
                onChange={(e) => setCustomDept(e.target.value)}
                style={{ marginTop: '0.35rem', height: 36, fontSize: '0.85rem' }}
                autoFocus
              />
            )}
          </div>

          {/* Designation */}
          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.75rem' }}>Role / Designation</label>
            <input {...register('designation')} className="input" placeholder="e.g. Delivery Driver, Helper, Cook, Manager" style={{ height: 36, fontSize: '0.85rem' }} />
          </div>

          {/* Salary Structure Segmented Toggle */}
          <div className="form-group">
            <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem' }}>
              <Wallet size={12} style={{ color: 'var(--accent)' }} /> Salary Type *
            </label>
            <div style={{
              display: 'grid', gridTemplateColumns: '1fr 1fr',
              background: 'var(--bg-overlay)', padding: '0.2rem',
              borderRadius: 8, border: '1px solid var(--border)', gap: '0.25rem',
            }}>
              <button
                type="button"
                onClick={() => setSalaryType('DAILY')}
                style={{
                  padding: '0.4rem 0.5rem', borderRadius: 6, fontSize: '0.75rem', fontWeight: 600,
                  border: 'none', cursor: 'pointer', transition: 'all 0.15s ease',
                  background: salaryType === 'DAILY' ? 'var(--bg-raised)' : 'transparent',
                  color: salaryType === 'DAILY' ? 'var(--accent)' : 'var(--text-muted)',
                  boxShadow: salaryType === 'DAILY' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                }}
              >
                💰 Daily Wage (₹/day)
              </button>
              <button
                type="button"
                onClick={() => setSalaryType('MONTHLY')}
                style={{
                  padding: '0.4rem 0.5rem', borderRadius: 6, fontSize: '0.75rem', fontWeight: 600,
                  border: 'none', cursor: 'pointer', transition: 'all 0.15s ease',
                  background: salaryType === 'MONTHLY' ? 'var(--bg-raised)' : 'transparent',
                  color: salaryType === 'MONTHLY' ? 'var(--accent)' : 'var(--text-muted)',
                  boxShadow: salaryType === 'MONTHLY' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                }}
              >
                💼 Monthly Salary (₹/mo)
              </button>
            </div>
          </div>

          {/* Wage / Salary Amount Input */}
          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.75rem' }}>
              {salaryType === 'DAILY' ? 'Daily Wage Amount (₹) *' : 'Monthly Fixed Salary (₹) *'}
            </label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.85rem' }}>₹</span>
              <input
                {...register('wageOrSalary', { required: true, min: 1 })}
                className="input"
                type="number"
                step="0.01"
                placeholder={salaryType === 'DAILY' ? '600' : '18000'}
                style={{ paddingLeft: '1.75rem', height: 36, fontSize: '0.85rem' }}
              />
            </div>
            {wageOrSalary && !isNaN(parseFloat(wageOrSalary)) && (
              <div style={{ fontSize: '0.7rem', color: 'var(--success)', marginTop: '0.2rem', fontWeight: 500 }}>
                {salaryType === 'DAILY'
                  ? `≈ ₹${(parseFloat(wageOrSalary) * 26).toLocaleString('en-IN')} / month (calculated @ 26 working days)`
                  : `≈ ₹${Math.round(parseFloat(wageOrSalary) / 26).toLocaleString('en-IN')} / day (standard 26-day basis)`}
              </div>
            )}
            {errors.wageOrSalary && <span className="input-error">Required</span>}
          </div>

          {/* Optional Assigned Vehicle */}
          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.75rem' }}>Assigned Vehicle (Optional)</label>
            <input {...register('assignedVehicle')} className="input" placeholder="e.g. AP-05-TG-4421, Tata Ace" style={{ height: 36, fontSize: '0.85rem' }} />
          </div>

          <button type="submit" className="btn btn-primary-owner" style={{ justifyContent: 'center', marginTop: '0.25rem', height: 38 }} disabled={createMutation.isPending}>
            {createMutation.isPending ? <><Loader2 size={15} className="animate-spin" /> Creating Account...</> : <><Plus size={15} /> Create Staff Account</>}
          </button>
        </form>
      </motion.div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────
export default function StaffPage() {
  const [search, setSearch]             = useState('');
  const [deptFilter, setDeptFilter]     = useState('ALL');
  const [salaryFilter, setSalaryFilter] = useState<'ALL' | 'DAILY' | 'MONTHLY'>('ALL');
  const [selectedStaff, setSelected]    = useState<any>(null);
  const [showAdd, setShowAdd]           = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['users', 'list'],
    queryFn: () => usersApi.list({ limit: 200 }).then((r) => r.data).catch(() => ({ data: [] })),
  });

  // NEVER include OWNER in the staff directory
  const allStaff: any[] = (data?.data || [])
    .filter((s: any) => s.role !== 'OWNER')
    .map((s: any) => ({
      ...s,
      salaryType: s.salaryType || (s.dailyWage && s.dailyWage > 0 ? 'DAILY' : 'MONTHLY'),
      departmentName: s.departmentName || s.department?.name || 'General Staff',
    }));

  // Collect available departments with counts
  const departmentCounts: Record<string, number> = {};
  allStaff.forEach((s: any) => {
    const d = s.departmentName || s.department?.name || 'General Staff';
    departmentCounts[d] = (departmentCounts[d] || 0) + 1;
  });
  const availableDepts = Object.keys(departmentCounts);

  const filteredStaff = allStaff.filter((u: any) => {
    const matchesSearch = !search || `${u.firstName} ${u.lastName} ${u.phone || ''} ${u.designation || ''} ${u.assignedVehicle || ''} ${u.departmentName || u.department?.name || ''}`.toLowerCase().includes(search.toLowerCase());
    const matchesDept = deptFilter === 'ALL' || (u.departmentName || u.department?.name) === deptFilter;
    const matchesSalary = salaryFilter === 'ALL' || (u.salaryType || 'DAILY') === salaryFilter;
    return matchesSearch && matchesDept && matchesSalary;
  });

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}>
      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem', width: '100%', maxWidth: '100%', minWidth: 0 }}>
        
        {/* Controls Bar: Search & Add button */}
        <div style={{ display: 'flex', gap: '0.625rem', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 200, maxWidth: 360 }}>
            <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, phone, dept, vehicle..."
              style={{ paddingLeft: '2.25rem', height: 36, fontSize: '0.85rem' }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {/* Salary Type quick toggle */}
            <div style={{ display: 'flex', background: 'var(--bg-overlay)', border: '1px solid var(--border)', borderRadius: 8, padding: '0.15rem' }}>
              {(['ALL', 'DAILY', 'MONTHLY'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setSalaryFilter(st)}
                  style={{
                    padding: '0.25rem 0.5rem', borderRadius: 6, fontSize: '0.7rem', fontWeight: 600,
                    border: 'none', cursor: 'pointer',
                    background: salaryFilter === st ? 'var(--accent)' : 'transparent',
                    color: salaryFilter === st ? '#ffffff' : 'var(--text-muted)',
                  }}
                >
                  {st === 'ALL' ? 'All' : st === 'DAILY' ? 'Daily' : 'Monthly'}
                </button>
              ))}
            </div>

            <button className="btn btn-primary-owner" onClick={() => setShowAdd(true)} style={{ height: 36, fontSize: '0.825rem', gap: '0.35rem' }}>
              <Plus size={15} /> Add Staff
            </button>
          </div>
        </div>

        {/* Department Filter Pills (Horizontally Scrollable) */}
        <div
          className="scrollable-tabs-row"
          style={{
            display: 'flex',
            gap: '0.35rem',
            overflowX: 'auto',
            paddingBottom: '0.125rem',
            whiteSpace: 'nowrap',
          }}
        >
          <button
            onClick={() => setDeptFilter('ALL')}
            className={deptFilter === 'ALL' ? 'btn btn-primary-owner btn-sm' : 'btn btn-ghost btn-sm'}
            style={{ fontSize: '0.72rem', height: 28, padding: '0 0.625rem', flexShrink: 0 }}
          >
            All Departments ({allStaff.length})
          </button>
          {availableDepts.map((d) => (
            <button
              key={d}
              onClick={() => setDeptFilter(d)}
              className={deptFilter === d ? 'btn btn-primary-owner btn-sm' : 'btn btn-ghost btn-sm'}
              style={{ fontSize: '0.72rem', height: 28, padding: '0 0.625rem', flexShrink: 0 }}
            >
              {d} ({departmentCounts[d]})
            </button>
          ))}
        </div>

        {/* Staff Grid */}
        {isLoading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '0.625rem' }}>
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 110, borderRadius: 10 }} />)}
          </div>
        ) : filteredStaff.length === 0 ? (
          <div className="glass" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', borderRadius: 10 }}>
            No staff members match the selected filter.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '0.625rem' }}>
            {filteredStaff.map((u: any) => {
              const dept = u.departmentName || u.department?.name || 'General Staff';
              const isDaily = (u.salaryType || 'DAILY') === 'DAILY';

              return (
                <motion.div
                  key={u.id}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setSelected(u)}
                  className="glass"
                  style={{
                    padding: '0.875rem',
                    cursor: 'pointer',
                    transition: 'border-color 0.15s',
                    position: 'relative',
                    borderRadius: 10,
                  }}
                >
                  {/* Status Indicator */}
                  <div style={{
                    position: 'absolute', top: 10, right: 10,
                    width: 7, height: 7, borderRadius: '50%',
                    background: u.isActive ? 'var(--success)' : 'var(--error)',
                    boxShadow: `0 0 0 2px ${u.isActive ? 'var(--success-bg)' : 'var(--error-bg)'}`,
                  }} />

                  {/* Header: Avatar, Name & Designation */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '0.625rem' }}>
                    <div style={{
                      width: 38, height: 38, borderRadius: 10,
                      background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)', flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 800, fontSize: '0.85rem', color: '#fff',
                    }}>
                      {u.firstName?.[0]}{u.lastName?.[0]}
                    </div>
                    <div style={{ minWidth: 0, flex: 1, paddingRight: '0.8rem' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {u.firstName} {u.lastName}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {u.designation || 'Staff'}
                      </div>
                    </div>
                  </div>

                  {/* Badges: Department & Vehicle */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginBottom: '0.625rem' }}>
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
                      padding: '0.15rem 0.45rem', borderRadius: 6,
                      background: 'var(--accent-subtle)', color: 'var(--accent-dark)',
                      fontSize: '0.68rem', fontWeight: 600,
                    }}>
                      <Briefcase size={10} /> {dept}
                    </span>

                    {u.assignedVehicle && (
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
                        padding: '0.15rem 0.45rem', borderRadius: 6,
                        background: 'var(--gold-subtle)', color: 'var(--gold-dark)',
                        fontSize: '0.68rem', fontWeight: 600,
                      }}>
                        <Truck size={10} /> {u.assignedVehicle}
                      </span>
                    )}

                    {u.phone && (
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
                        padding: '0.15rem 0.45rem', borderRadius: 6,
                        background: 'var(--bg-overlay)', color: 'var(--text-muted)',
                        fontSize: '0.68rem',
                      }}>
                        <Phone size={9} /> {u.phone}
                      </span>
                    )}
                  </div>

                  {/* Salary Summary Pill */}
                  <div style={{
                    padding: '0.4rem 0.55rem',
                    background: 'var(--bg-overlay)',
                    borderRadius: 6,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '0.72rem',
                  }}>
                    <span style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Wallet size={11} /> {isDaily ? 'Daily Wage' : 'Monthly Salary'}
                    </span>
                    <span style={{ fontWeight: 700, color: 'var(--accent)', fontFamily: 'var(--font-display)' }}>
                      {isDaily
                        ? `₹${(u.dailyWage || 0).toLocaleString('en-IN')}/day`
                        : `₹${(u.baseSalary || 0).toLocaleString('en-IN')}/mo`}
                    </span>
                  </div>

                  {/* View Details hint */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.2rem', marginTop: '0.45rem', fontSize: '0.68rem', color: 'var(--accent)', opacity: 0.85 }}>
                    Details <ChevronRight size={11} />
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Staff Detail Drawer */}
      <AnimatePresence>
        {selectedStaff && (
          <StaffDrawer
            staff={selectedStaff}
            onClose={() => setSelected(null)}
            onStaffDeleted={() => setSelected(null)}
          />
        )}
      </AnimatePresence>

      {/* Add Staff Modal */}
      <AnimatePresence>
        {showAdd && <AddStaffModal onClose={() => setShowAdd(false)} />}
      </AnimatePresence>
    </div>
  );
}
