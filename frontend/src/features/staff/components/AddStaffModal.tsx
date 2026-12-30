import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { X, Loader2, UserPlus, Wallet, Truck, CheckCircle2, Hotel, ShoppingBag } from 'lucide-react';
import { usersApi, useScrollLock } from '@/lib';

export interface AddStaffModalProps {
  onClose: () => void;
  onSuccess?: (staff: any) => void;
  title?: string;
  submitLabel?: string;
}

export function AddStaffModal({
  onClose,
  onSuccess,
  title = 'Add New Staff',
  submitLabel = 'Create Staff Account',
}: AddStaffModalProps) {
  useScrollLock(true);
  const qc = useQueryClient();
  const [salaryType, setSalaryType] = useState<'DAILY' | 'MONTHLY'>('DAILY');
  const [assignedModules, setAssignedModules] = useState<string[]>([]);
  const toggleModule = (mod: 'hotels' | 'shops') =>
    setAssignedModules((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod],
    );
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [createdInfo, setCreatedInfo] = useState<{ name: string; loginId: string; password: string; staff: any } | null>(null);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    password: '',
    designation: '',
    wageOrSalary: '',
    assignedVehicle: '',
  });

  const set = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const createMutation = useMutation({
    mutationFn: async () => {
      const phoneClean = form.phone.trim();
      const emailClean = form.email.trim();
      if (!phoneClean && !emailClean) {
        throw new Error('Please provide either a mobile number or email address for the staff login account.');
      }

      const numVal = parseFloat(form.wageOrSalary) || 0;
      const dailyWage = salaryType === 'DAILY' ? numVal : Math.round(numVal / 26);
      const baseSalary = salaryType === 'DAILY' ? numVal * 26 : numVal;

      const res = await usersApi.create({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phone: phoneClean || undefined,
        email: emailClean || undefined,
        password: form.password.trim() || undefined,
        designation: form.designation.trim() || 'Staff',
        dailyWage,
        baseSalary,
        assignedVehicle: form.assignedVehicle.trim() || undefined,
        permissions: assignedModules,
        role: 'STAFF',
      });
      return res.data;
    },
    onSuccess: (payload: any) => {
      const created = payload?.data || payload?.user || payload;
      const loginId = form.phone.trim() || form.email.trim() || `${form.firstName} (Staff)`;
      const pwd = payload?.credentials?.password || form.password.trim() || '(auto-generated)';
      qc.invalidateQueries({ queryKey: ['users'] });
      setCreatedInfo({
        name: `${form.firstName.trim()} ${form.lastName.trim()}`,
        loginId,
        password: pwd,
        staff: created,
      });
    },
    onError: (err: any) => {
      setError(err.response?.data?.error || err.message || 'Failed to add staff member');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.firstName.trim()) return setError('First name is required');
    if (!form.lastName.trim()) return setError('Last name is required');
    if (!form.phone.trim() && !form.email.trim()) {
      return setError('Enter at least a mobile number or an email address');
    }
    const amount = parseFloat(form.wageOrSalary);
    if (!form.wageOrSalary || isNaN(amount) || amount <= 0) {
      return setError(`Enter a valid ${salaryType === 'DAILY' ? 'daily wage' : 'monthly salary'}`);
    }
    createMutation.mutate();
  };

  const parsedWage = parseFloat(form.wageOrSalary);

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 500,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '0.75rem',
      }}
    >
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
      />
      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 12 }}
        transition={{ type: 'spring', damping: 26, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'relative', zIndex: 1, width: '100%', maxWidth: 440, maxHeight: '92dvh',
          display: 'flex', flexDirection: 'column',
          background: 'var(--bg-raised)', border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-lg)', overflow: 'hidden', boxShadow: 'var(--shadow-xl)',
        }}
      >
        <div style={{
          padding: '0.875rem 1.125rem',
          borderBottom: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', gap: '0.625rem',
        }}>
          <div style={{
            width: 34, height: 34, borderRadius: 8,
            background: 'var(--accent-subtle)', border: '1px solid var(--accent-glow)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <UserPlus size={16} style={{ color: 'var(--accent)' }} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.925rem' }}>{title}</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Set role and salary structure</div>
          </div>
          <button type="button" onClick={onClose} className="gg-icon-btn" style={{ marginLeft: 'auto' }} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        {createdInfo ? (
          <div style={{ padding: '1.25rem 1.125rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: 'var(--success)' }}>
              <CheckCircle2 size={22} />
              <div style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--text-primary)' }}>
                {createdInfo.name} added
              </div>
            </div>
            <div style={{
              background: 'var(--bg-overlay)',
              border: '1px solid var(--border)',
              borderRadius: 10,
              padding: '0.85rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.45rem',
              fontSize: '0.84rem',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>Login ID</span>
                <strong style={{ color: 'var(--text-primary)' }}>{createdInfo.loginId}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>Default Password</span>
                <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent)' }}>{createdInfo.password}</strong>
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>
                Staff must change this password after logging in.
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary-owner btn-sm"
              style={{ justifyContent: 'center', height: 38 }}
              onClick={() => {
                onSuccess?.(createdInfo.staff);
                onClose();
              }}
            >
              Done
            </button>
          </div>
        ) : (
        <form onSubmit={handleSubmit} style={{ flex: 1, minHeight: 0, padding: '1rem 1.125rem', overflowY: 'auto', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {error && (
            <div style={{
              padding: '0.625rem 0.75rem', borderRadius: 8,
              background: 'var(--error-bg)', border: '1px solid var(--error-border)',
              color: 'var(--error)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.35rem',
            }}>
              <X size={12} /> {error}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.625rem' }}>
            <div className="form-group">
              <label className="input-label" style={{ fontSize: '0.75rem' }}>First Name *</label>
              <input className="input" value={form.firstName} onChange={set('firstName')} placeholder="e.g. Ravi" autoFocus style={{ height: 36, fontSize: '0.85rem' }} />
            </div>
            <div className="form-group">
              <label className="input-label" style={{ fontSize: '0.75rem' }}>Last Name *</label>
              <input className="input" value={form.lastName} onChange={set('lastName')} placeholder="e.g. Kumar" style={{ height: 36, fontSize: '0.85rem' }} />
            </div>
          </div>

          <div style={{
            background: 'var(--bg-overlay)', border: '1px solid var(--border)',
            borderRadius: 8, padding: '0.75rem',
            display: 'flex', flexDirection: 'column', gap: '0.625rem',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.25rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--accent)' }}>
                Staff Sign-in Credentials
              </span>
              <span style={{ fontSize: '0.68rem', color: (!form.phone.trim() && !form.email.trim()) ? 'var(--text-muted)' : 'var(--success)', fontWeight: 600 }}>
                {(!form.phone.trim() && !form.email.trim()) ? (
                  <>At least one required <span style={{ color: 'var(--error)' }}>*</span></>
                ) : (
                  '✓ Ready'
                )}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.625rem' }}>
              <div className="form-group">
                <label className="input-label" style={{ fontSize: '0.72rem' }}>
                  Mobile Number {form.email.trim() && !form.phone.trim() && <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span>}
                </label>
                <input className="input" type="tel" value={form.phone} onChange={set('phone')} placeholder="10-digit mobile" style={{ height: 36, fontSize: '0.85rem' }} />
              </div>

              <div className="form-group">
                <label className="input-label" style={{ fontSize: '0.72rem' }}>
                  Email Address {form.phone.trim() && !form.email.trim() && <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span>}
                </label>
                <input className="input" type="email" value={form.email} onChange={set('email')} placeholder="name@email.com" style={{ height: 36, fontSize: '0.85rem' }} />
              </div>
            </div>

            <div className="form-group">
              <label className="input-label" style={{ fontSize: '0.72rem' }}>Default Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={set('password')}
                  placeholder="Set default password (or leave blank to auto-generate)"
                  style={{ height: 36, fontSize: '0.85rem', paddingRight: '4.5rem' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  style={{
                    position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.7rem', color: 'var(--text-muted)',
                  }}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                Staff will sign in with this default password and be asked to change it on first login.
              </div>
            </div>
          </div>

          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.75rem' }}>Role / Designation</label>
            <input className="input" value={form.designation} onChange={set('designation')} placeholder="e.g. Delivery Driver, Helper, Cook, Manager" style={{ height: 36, fontSize: '0.85rem' }} />
          </div>

          <div className="form-group">
            <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem' }}>
              <Wallet size={12} style={{ color: 'var(--accent)' }} /> Salary Type *
            </label>
            <div style={{
              display: 'grid', gridTemplateColumns: '1fr 1fr',
              background: 'var(--bg-overlay)', padding: '0.2rem',
              borderRadius: 8, border: '1px solid var(--border)', gap: '0.25rem',
            }}>
              {([
                { key: 'DAILY' as const, label: 'Daily Wage (₹/day)' },
                { key: 'MONTHLY' as const, label: 'Monthly Fixed (₹/mo)' },
              ]).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSalaryType(opt.key)}
                  style={{
                    padding: '0.4rem 0.5rem', borderRadius: 6, fontSize: '0.75rem', fontWeight: 600,
                    border: 'none', cursor: 'pointer', transition: 'all 0.15s ease',
                    background: salaryType === opt.key ? 'var(--bg-raised)' : 'transparent',
                    color: salaryType === opt.key ? 'var(--accent)' : 'var(--text-muted)',
                    boxShadow: salaryType === opt.key ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.75rem' }}>
              {salaryType === 'DAILY' ? 'Daily Wage Amount (₹) *' : 'Monthly Fixed Salary (₹) *'}
            </label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.85rem' }}>₹</span>
              <input
                className="input"
                type="number"
                min="0"
                step="0.01"
                value={form.wageOrSalary}
                onChange={set('wageOrSalary')}
                placeholder={salaryType === 'DAILY' ? '600' : '18000'}
                style={{ paddingLeft: '1.75rem', height: 36, fontSize: '0.85rem' }}
              />
            </div>
            {form.wageOrSalary && !isNaN(parsedWage) && parsedWage > 0 && (
              <div style={{ fontSize: '0.7rem', color: 'var(--success)', marginTop: '0.2rem', fontWeight: 500 }}>
                {salaryType === 'DAILY'
                  ? `≈ ₹${(parsedWage * 26).toLocaleString('en-IN')} / month (calculated @ 26 working days)`
                  : `≈ ₹${Math.round(parsedWage / 26).toLocaleString('en-IN')} / day (standard 26-day basis)`}
              </div>
            )}
          </div>

          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.75rem' }}>
              Assign Modules <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(Hotels &amp; Shops)</span>
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              {[
                { key: 'hotels' as const, label: 'Hotels', icon: Hotel, activeColor: 'var(--accent)', activeBg: 'var(--accent-subtle)' },
                { key: 'shops' as const, label: 'Shops', icon: ShoppingBag, activeColor: 'var(--gold-dark)', activeBg: 'var(--gold-subtle)' },
              ].map(({ key, label, icon: Icon, activeColor, activeBg }) => {
                const selected = assignedModules.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleModule(key)}
                    style={{
                      height: 38,
                      borderRadius: 8,
                      border: `1.5px solid ${selected ? activeColor : 'var(--border)'}`,
                      background: selected ? activeBg : 'transparent',
                      color: selected ? activeColor : 'var(--text-secondary)',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.4rem',
                      cursor: 'pointer',
                    }}
                  >
                    <Icon size={15} /> {label}
                  </button>
                );
              })}
            </div>
            {assignedModules.length === 0 && (
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                No module assigned yet — staff won’t see Hotels or Shops until assigned.
              </div>
            )}
          </div>

          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.75rem' }}>
              <Truck size={11} style={{ display: 'inline', marginRight: 4, color: 'var(--accent)' }} />
              Assigned Vehicle <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span>
            </label>
            <input className="input" value={form.assignedVehicle} onChange={set('assignedVehicle')} placeholder="e.g. AP-05-TG-4421, Tata Ace" style={{ height: 36, fontSize: '0.85rem' }} />
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} style={{ flex: 1, height: 38 }}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary-owner btn-sm" style={{ flex: 2, justifyContent: 'center', height: 38 }} disabled={createMutation.isPending}>
              {createMutation.isPending
                ? <><Loader2 size={14} className="animate-spin" /> Creating Account...</>
                : <><UserPlus size={15} /> {submitLabel}</>}
            </button>
          </div>
        </form>
        )}
      </motion.div>
    </div>
  );
}
