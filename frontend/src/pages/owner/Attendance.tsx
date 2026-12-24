import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle, X, Loader2, ChevronDown,
  Search, Filter, Bell,
  UserPlus, IndianRupee, Phone, User, Calendar as CalendarIcon, Truck,
  Edit3, ShieldCheck, Check, Clock, SlidersHorizontal, Trash2, CheckCheck, Sparkles,
  ClipboardCheck, UserCheck, AlertCircle, RefreshCw,
} from 'lucide-react';
import { type DateRange } from 'react-day-picker';
import { Calendar as CalendarUI } from '@/components/ui/calendar';
import { attendanceApi, usersApi, getAllDepartments } from '@/lib';
import { useAuthStore, useNotificationStore } from '@/stores';
import { WorkingDaysPortal } from '@/components/owner/WorkingDaysPortal';

// ── Register New Staff Modal ──────────────────────────────────
function RegisterStaffModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: (staff: any) => void }) {
  const qc = useQueryClient();
  const [salaryType, setSalaryType] = useState<'DAILY' | 'MONTHLY'>('DAILY');
  const [selectedDept, setSelectedDept] = useState<string>('Delivery & Logistics');
  const [customDept, setCustomDept] = useState('');
  const allDepts = getAllDepartments();

  const [form, setForm] = useState({
    firstName: '',
    lastName:  '',
    wageOrSalary: '',
    phone:     '',
    email:     '',
    password:  'REDACTED_DEMO_STAFF_PW',
    assignedVehicle: '',
  });
  const [error, setError] = useState('');

  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const createMutation = useMutation({
    mutationFn: async () => {
      const phoneClean = form.phone.trim();
      const emailClean = form.email.trim();
      if (!phoneClean && !emailClean) {
        throw new Error('Please enter either a mobile number or email address for the staff account.');
      }

      const numVal = parseFloat(form.wageOrSalary) || 0;
      const dailyWageNum = salaryType === 'DAILY' ? numVal : Math.round(numVal / 26);
      const baseSalaryNum = salaryType === 'DAILY' ? numVal * 26 : numVal;
      const deptName = selectedDept === '__CUSTOM__' ? (customDept.trim() || 'General Staff') : selectedDept;

      const res = await usersApi.create({
        firstName:  form.firstName.trim(),
        lastName:   form.lastName.trim(),
        dailyWage:  dailyWageNum,
        baseSalary: baseSalaryNum,
        departmentName: deptName,
        phone:      phoneClean || undefined,
        email:      emailClean || undefined,
        password:   form.password.trim() || 'REDACTED_DEMO_STAFF_PW',
        assignedVehicle: form.assignedVehicle.trim() || undefined,
        role:       'STAFF',
      });
      const createdUser = res.data?.data || res.data?.user || res.data;
      return createdUser;
    },
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ['users'] });
      useNotificationStore.getState().triggerScreenPopup({
        title: 'Staff Account Created',
        message: `${form.firstName} ${form.lastName} is registered. Login: ${form.phone.trim() || form.email.trim()} | Password: ${form.password.trim() || 'REDACTED_DEMO_STAFF_PW'}`,
        type: 'success',
      });
      onSuccess(created);
      onClose();
    },
    onError: (err: any) =>
      setError(err.response?.data?.error || err.message || 'Failed to register staff'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.firstName.trim()) return setError('First name is required');
    if (!form.lastName.trim())  return setError('Last name is required');
    if (!form.wageOrSalary || isNaN(parseFloat(form.wageOrSalary)) || parseFloat(form.wageOrSalary) <= 0)
      return setError(`Enter a valid ${salaryType === 'DAILY' ? 'daily wage' : 'monthly salary'}`);
    createMutation.mutate();
  };

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 500,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '0.75rem',
      }}
    >
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
      />

      {/* Modal */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ type: 'spring', damping: 26, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'relative', zIndex: 1, width: '100%', maxWidth: 440, maxHeight: '92vh',
          display: 'flex', flexDirection: 'column',
          background: 'var(--bg-raised)',
          border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-xl)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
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
            <UserPlus size={16} style={{ color: 'var(--accent-light)' }} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.925rem' }}>Register New Staff</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Set department and salary structure</div>
          </div>
          <button onClick={onClose} className="btn btn-ghost btn-icon btn-sm" style={{ marginLeft: 'auto' }}>
            <X size={15} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ padding: '1rem 1.125rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>

          {/* Name row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.625rem' }}>
            <div className="form-group">
              <label className="input-label" style={{ fontSize: '0.75rem' }}>
                <User size={10} style={{ display: 'inline', marginRight: 4 }} />
                First Name <span style={{ color: 'var(--error)' }}>*</span>
              </label>
              <input className="input" value={form.firstName} onChange={set('firstName')}
                placeholder="e.g. Ravi" autoFocus style={{ height: 36, fontSize: '0.85rem' }} />
            </div>
            <div className="form-group">
              <label className="input-label" style={{ fontSize: '0.75rem' }}>
                Last Name <span style={{ color: 'var(--error)' }}>*</span>
              </label>
              <input className="input" value={form.lastName} onChange={set('lastName')}
                placeholder="e.g. Kumar" style={{ height: 36, fontSize: '0.85rem' }} />
            </div>
          </div>

          {/* Department Selection */}
          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.75rem' }}>Department *</label>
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

          {/* Salary Type Segmented Toggle */}
          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.75rem' }}>Salary Structure *</label>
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
                💼 Monthly Fixed (₹/mo)
              </button>
            </div>
          </div>

          {/* Wage / Salary Amount */}
          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.75rem' }}>
              <IndianRupee size={10} style={{ display: 'inline', marginRight: 4 }} />
              {salaryType === 'DAILY' ? 'Daily Wage (₹) *' : 'Monthly Salary (₹) *'}
            </label>
            <div style={{ position: 'relative' }}>
              <span style={{
                position: 'absolute', left: '0.75rem', top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)', fontSize: '0.85rem', fontWeight: 600,
              }}>₹</span>
              <input className="input" type="number" min="0" step="0.01"
                value={form.wageOrSalary} onChange={set('wageOrSalary')}
                placeholder={salaryType === 'DAILY' ? '600' : '18000'}
                style={{ paddingLeft: '1.75rem', height: 36, fontSize: '0.85rem' }} />
            </div>
            {form.wageOrSalary && !isNaN(parseFloat(form.wageOrSalary)) && (
              <div style={{ fontSize: '0.7rem', color: 'var(--success)', marginTop: '0.2rem', fontWeight: 500 }}>
                {salaryType === 'DAILY'
                  ? `≈ ₹${(parseFloat(form.wageOrSalary) * 26).toLocaleString('en-IN')} / month (26 working days)`
                  : `≈ ₹${Math.round(parseFloat(form.wageOrSalary) / 26).toLocaleString('en-IN')} / day (26-day basis)`}
              </div>
            )}
          </div>

          {/* Account Credentials */}
          <div style={{
            background: 'var(--bg-overlay)',
            border: '1px solid var(--border)',
            borderRadius: 8,
            padding: '0.625rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--accent)' }}>
                🔑 Staff Sign-in Credentials
              </span>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                Mobile or Email required
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <div className="form-group">
                <label className="input-label" style={{ fontSize: '0.7rem' }}>
                  Mobile Number {!form.email.trim() && <span style={{ color: 'var(--error)' }}>*</span>}
                </label>
                <input className="input" type="tel" value={form.phone} onChange={set('phone')}
                  placeholder="e.g. 9876543210" style={{ height: 34, fontSize: '0.85rem' }} />
              </div>

              <div className="form-group">
                <label className="input-label" style={{ fontSize: '0.7rem' }}>
                  Email Address {!form.phone.trim() && <span style={{ color: 'var(--error)' }}>*</span>}
                </label>
                <input className="input" type="email" value={form.email} onChange={set('email')}
                  placeholder="e.g. ravi@company.com" style={{ height: 34, fontSize: '0.85rem' }} />
              </div>
            </div>

            <div className="form-group">
              <label className="input-label" style={{ fontSize: '0.7rem' }}>
                Initial Password
              </label>
              <input className="input" type="text" value={form.password} onChange={set('password')}
                placeholder="REDACTED_DEMO_STAFF_PW" style={{ height: 34, fontSize: '0.85rem' }} />
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                Staff member will use this to log into the Staff Portal.
              </div>
            </div>
          </div>

          {/* Assigned Vehicle */}
          <div className="form-group">
            <label className="input-label" style={{ fontSize: '0.75rem' }}>
              <Truck size={10} style={{ display: 'inline', marginRight: 4, color: 'var(--accent)' }} />
              Assigned Vehicle <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span>
            </label>
            <input className="input" value={form.assignedVehicle} onChange={set('assignedVehicle')}
              placeholder="e.g. AP-05-TG-4421, Tata Ace" style={{ height: 36, fontSize: '0.85rem' }} />
          </div>

          {/* Error */}
          {error && (
            <div style={{ padding: '0.5rem 0.75rem', borderRadius: 6, background: 'var(--error-bg)', border: '1px solid var(--error-border)', color: 'var(--error)', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <X size={12} /> {error}
            </div>
          )}

          {/* Actions */}
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} style={{ flex: 1, height: 36 }}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary-owner btn-sm" style={{ flex: 2, justifyContent: 'center', height: 36 }}
              disabled={createMutation.isPending}>
              {createMutation.isPending
                ? <><Loader2 size={13} className="animate-spin" /> Registering...</>
                : <><UserPlus size={14} /> Register &amp; Select</>}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

// ── Owner Attendance Change / Manual Override Modal ─────────
function OwnerAttendanceModal({
  onClose,
  staffList,
  initialData,
  onSuccess,
}: {
  onClose: () => void;
  staffList: any[];
  initialData?: {
    id?: string;
    staffId?: string;
    staffName?: string;
    date?: string;
    status?: string;
    checkIn?: string;
    checkOut?: string;
    notes?: string;
  };
  onSuccess: () => void;
}) {
  const qc = useQueryClient();
  const [staffId, setStaffId] = useState(initialData?.staffId || staffList[0]?.id || '');
  const [date, setDate] = useState(() => {
    if (initialData?.date) {
      return new Date(initialData.date).toISOString().split('T')[0];
    }
    return new Date().toISOString().split('T')[0];
  });
  const [status, setStatus] = useState(initialData?.status || 'PRESENT');
  const [checkInTime, setCheckInTime] = useState(() => {
    if (initialData?.checkIn) {
      try {
        const d = new Date(initialData.checkIn);
        return d.toTimeString().substring(0, 5);
      } catch {
        return '09:00';
      }
    }
    return '09:00';
  });
  const [checkOutTime, setCheckOutTime] = useState(() => {
    if (initialData?.checkOut) {
      try {
        const d = new Date(initialData.checkOut);
        return d.toTimeString().substring(0, 5);
      } catch {
        return '18:00';
      }
    }
    return '18:00';
  });
  const [notes, setNotes] = useState(initialData?.notes || 'Authorized by business owner');
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: async (): Promise<any> => {
      let fullCheckIn: string | undefined;
      let fullCheckOut: string | undefined;
      if (checkInTime && date) {
        fullCheckIn = new Date(`${date}T${checkInTime}:00`).toISOString();
      }
      if (checkOutTime && date) {
        fullCheckOut = new Date(`${date}T${checkOutTime}:00`).toISOString();
      }

      if (initialData?.id) {
        return attendanceApi.updateStatus(initialData.id, {
          status,
          notes: notes.trim() || 'Updated by Business Owner',
          checkIn: fullCheckIn,
          checkOut: fullCheckOut,
        });
      } else {
        return attendanceApi.override({
          staffId,
          date,
          status,
          notes: notes.trim() || 'Manual entry by Business Owner',
          checkIn: fullCheckIn,
          checkOut: fullCheckOut,
        });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['attendance'] });
      onSuccess();
      onClose();
    },
    onError: (err: any) => {
      setError(err.response?.data?.error || 'Failed to update attendance');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!staffId) return setError('Please select a staff member');
    if (!date) return setError('Please choose a date');
    mutation.mutate();
  };

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 500,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ type: 'spring', damping: 26, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'relative', zIndex: 1, width: '100%', maxWidth: 460, maxHeight: '90vh',
          display: 'flex', flexDirection: 'column',
          background: 'var(--bg-raised)',
          border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-xl)',
          boxShadow: 'var(--shadow-xl)',
          overflow: 'hidden',
        }}
      >
        <div style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', gap: '0.75rem',
        }}>
          <div style={{
            width: 38, height: 38, borderRadius: 10,
            background: 'var(--accent-subtle)', border: '1px solid var(--accent-glow)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <ShieldCheck size={20} style={{ color: 'var(--accent)' }} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
              {initialData?.id ? 'Modify Staff Attendance' : 'Owner Attendance Override'}
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              Owner rights: update status, daily hours, and custom logs
            </div>
          </div>
          <button onClick={onClose} className="btn btn-ghost btn-icon" style={{ marginLeft: 'auto' }}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '1.25rem 1.5rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="form-group">
            <label className="input-label">Staff Member</label>
            {initialData?.staffName ? (
              <div style={{ padding: '0.55rem 0.75rem', borderRadius: 8, background: 'var(--bg-overlay)', border: '1px solid var(--border)', fontSize: '0.85rem', fontWeight: 600 }}>
                {initialData.staffName}
              </div>
            ) : (
              <select
                className="input"
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
              >
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.firstName} {s.lastName} ({s.phone || s.employeeCode || 'Staff'})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-group">
              <label className="input-label">Date</label>
              <input
                className="input"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="input-label">Attendance Status</label>
              <select
                className="input"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                style={{ fontWeight: 700 }}
              >
                <option value="PRESENT">✓ PRESENT</option>
                <option value="HALF_DAY">½ HALF DAY</option>
                <option value="LEAVE">🏖 LEAVE</option>
                <option value="LATE">⏱ LATE</option>
                <option value="ABSENT">✕ ABSENT</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-group">
              <label className="input-label">
                <Clock size={11} style={{ display: 'inline', marginRight: 4 }} />
                Check In Time
              </label>
              <input
                className="input"
                type="time"
                value={checkInTime}
                onChange={(e) => setCheckInTime(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="input-label">
                <Clock size={11} style={{ display: 'inline', marginRight: 4 }} />
                Check Out Time
              </label>
              <input
                className="input"
                type="time"
                value={checkOutTime}
                onChange={(e) => setCheckOutTime(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="input-label">Owner Notes / Reason</label>
            <input
              className="input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Authorized half-day by owner, manual entry"
            />
          </div>

          {error && (
            <div style={{ padding: '0.625rem 0.875rem', borderRadius: 8, background: 'var(--error-bg)', border: '1px solid var(--error-border)', color: 'var(--error)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <X size={13} /> {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: '0.625rem', marginTop: '0.25rem' }}>
            <button type="button" className="btn btn-ghost" onClick={onClose} style={{ flex: 1 }}
              disabled={mutation.isPending}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary-owner" style={{ flex: 2, justifyContent: 'center' }}
              disabled={mutation.isPending}>
              {mutation.isPending
                ? <><Loader2 size={15} className="animate-spin" /> Saving...</>
                : <><ShieldCheck size={15} /> Save &amp; Apply Override</>}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

type Filters = { status: string; from: string; to: string };

export default function AttendancePage() {
  const { user: ownerUser } = useAuthStore();
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const qc = useQueryClient();

  const [staffSearchQuery, setStaffSearchQuery] = useState('');
  const [rosterSearch, setRosterSearch]         = useState('');
  const [rosterDeptFilter, setRosterDeptFilter] = useState('ALL');
  const [staffDropdownOpen, setStaffDropdownOpen] = useState(false);
  const [activeTab, setActiveTab]               = useState<'mark' | 'dashboard' | 'calendar' | 'working-days'>('mark');
  const [rangeDate, setRangeDate]               = useState<DateRange | undefined>(() => {
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - 14);
    return { from, to };
  });
  const [filters, setFilters]                   = useState<Filters>({
    status: '',
    from: new Date().toISOString().split('T')[0],
    to:   new Date().toISOString().split('T')[0],
  });

  // Owner attendance control & override states
  const [ownerModalData, setOwnerModalData] = useState<any>(null);
  const [ownerNotice, setOwnerNotice]       = useState<string | null>(null);

  // Owner Manual Attendance Desk form state
  const todayIso = new Date().toISOString().split('T')[0];
  const [manualDate, setManualDate]         = useState<string>(todayIso);
  const [manualStatus, setManualStatus]     = useState<string>('PRESENT');
  const [manualCheckIn, setManualCheckIn]   = useState<string>('09:00');
  const [manualCheckOut, setManualCheckOut] = useState<string>('18:00');
  const [manualNotes, setManualNotes]       = useState<string>('Marked manually by business owner');
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');

  // ── Queries ──────────────────────────────────────────────────
  const { data: staffData } = useQuery({
    queryKey: ['users', 'staff-list'],
    queryFn: () => usersApi.list({ limit: 200, isActive: true }).then((r) => r.data),
  });

  // Never include OWNER in attendance staff list
  const staffList = (staffData?.data || []).filter((s: any) => s.role !== 'OWNER');
  const selectedStaff = staffList.find((s: any) => s.id === selectedStaffId) || staffList[0] || null;

  const { data: todayAttendance, refetch: refetchToday } = useQuery({
    queryKey: ['attendance', 'today', filters],
    queryFn: () => attendanceApi.list({ from: filters.from, to: filters.to, limit: 200 }).then((r) => r.data),
    refetchInterval: 15000,
  });

  const rangeFromStr = rangeDate?.from ? rangeDate.from.toISOString().split('T')[0] : filters.from;
  const rangeToStr   = rangeDate?.to   ? rangeDate.to.toISOString().split('T')[0]   : rangeFromStr;

  const { data: rangeAttendance } = useQuery({
    queryKey: ['attendance', 'range', rangeFromStr, rangeToStr],
    queryFn: () => attendanceApi.list({ from: rangeFromStr, to: rangeToStr, limit: 1000 }).then((r) => r.data),
    enabled: activeTab === 'calendar',
  });

  const rangeAttendanceRecords = rangeAttendance?.data || [];

  const { data: monthlySummary } = useQuery({
    queryKey: ['attendance', 'summary', selectedStaff?.id],
    queryFn: () => {
      const now = new Date();
      return attendanceApi.summary(selectedStaff.id, now.getMonth() + 1, now.getFullYear()).then((r) => r.data);
    },
    enabled: !!selectedStaff?.id,
  });

  // ── Mutations ─────────────────────────────────────────────────
  // Owner permission: modify status dropdown in Daily Logs
  const ownerStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      attendanceApi.updateStatus(id, { status, notes: `Status changed to ${status} by Owner` }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['attendance'] });
      setOwnerNotice(`Staff attendance status changed to ${vars.status} by Owner ✓`);
      setTimeout(() => setOwnerNotice(null), 4000);
    },
    onError: (err: any) => {
      alert(err.response?.data?.error || 'Failed to update attendance status');
    },
  });

  // Owner 1-click status override from daily roster
  const ownerQuickOverrideMutation = useMutation({
    mutationFn: ({ staffId, status }: { staffId: string; status: string }) => {
      const today = new Date().toISOString().split('T')[0];
      return attendanceApi.override({
        staffId,
        date: today,
        status,
        notes: `Quick mark by Business Owner (${status})`,
      });
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['attendance'] });
      const target = staffList.find((s: any) => s.id === vars.staffId);
      setOwnerNotice(`${target ? target.firstName : 'Staff'}'s attendance set to ${vars.status} ✓`);
      setTimeout(() => setOwnerNotice(null), 4000);
    },
    onError: (err: any) => {
      alert(err.response?.data?.error || 'Failed to apply owner override');
    },
  });

  // Owner Save Manual Attendance Desk mutation
  const ownerManualDeskMutation = useMutation({
    mutationFn: async () => {
      if (!selectedStaff) throw new Error('Please select a staff member');
      let fullCheckIn: string | undefined;
      let fullCheckOut: string | undefined;
      if (manualCheckIn && manualDate) {
        fullCheckIn = new Date(`${manualDate}T${manualCheckIn}:00`).toISOString();
      }
      if (manualCheckOut && manualDate) {
        fullCheckOut = new Date(`${manualDate}T${manualCheckOut}:00`).toISOString();
      }
      return attendanceApi.override({
        staffId: selectedStaff.id,
        date: manualDate,
        status: manualStatus,
        notes: manualNotes.trim() || 'Marked manually by business owner',
        checkIn: fullCheckIn,
        checkOut: fullCheckOut,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['attendance'] });
      setOwnerNotice(`Attendance for ${selectedStaff?.firstName} ${selectedStaff?.lastName} recorded as ${manualStatus} on ${manualDate} ✓`);
      setTimeout(() => setOwnerNotice(null), 4000);
    },
    onError: (err: any) => {
      alert(err.response?.data?.error || 'Failed to save attendance');
    },
  });

  // Owner Bulk Mark All Staff As Present
  const ownerBulkAllPresentMutation = useMutation({
    mutationFn: async () => {
      const today = new Date().toISOString().split('T')[0];
      const records = staffList.map((s: any) => ({
        staffId: s.id,
        status: 'PRESENT',
        notes: 'Marked all active staff PRESENT by Owner',
      }));
      return attendanceApi.bulkMark({ date: today, records });
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['attendance'] });
      setOwnerNotice(`All active staff marked as PRESENT today (${res.data?.count || staffList.length} staff) ✓`);
      setTimeout(() => setOwnerNotice(null), 4000);
    },
    onError: (err: any) => {
      alert(err.response?.data?.error || 'Failed to mark all as present');
    },
  });

  // Owner Delete Attendance Record
  const ownerDeleteMutation = useMutation({
    mutationFn: (id: string) => attendanceApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['attendance'] });
      setOwnerNotice('Attendance record deleted by owner ✓');
      setTimeout(() => setOwnerNotice(null), 3000);
    },
    onError: (err: any) => {
      alert(err.response?.data?.error || 'Failed to delete record');
    },
  });

  // ── Derived ───────────────────────────────────────────────────
  const filteredStaff = staffList.filter((s: any) =>
    `${s.firstName || ''} ${s.lastName || ''} ${s.phone || ''} ${s.assignedVehicle || ''} ${s.departmentName || s.department?.name || ''}`.toLowerCase().includes(staffSearchQuery.toLowerCase())
  );

  const rosterDeptCounts: Record<string, number> = {};
  staffList.forEach((s: any) => {
    const d = s.departmentName || s.department?.name || 'General Staff';
    rosterDeptCounts[d] = (rosterDeptCounts[d] || 0) + 1;
  });
  const rosterDepts = Object.keys(rosterDeptCounts);

  const filteredRoster = staffList.filter((s: any) => {
    const q = rosterSearch.toLowerCase();
    const fullName = `${s.firstName || ''} ${s.lastName || ''}`.toLowerCase();
    const phone = (s.phone || '').toLowerCase();
    const vehicle = (s.assignedVehicle || '').toLowerCase();
    const dept = (s.departmentName || s.department?.name || '').toLowerCase();
    const matchesSearch = fullName.includes(q) || phone.includes(q) || vehicle.includes(q) || dept.includes(q);
    const matchesDept = rosterDeptFilter === 'ALL' || (s.departmentName || s.department?.name) === rosterDeptFilter;
    return matchesSearch && matchesDept;
  });

  const todayRecords = todayAttendance?.data || [];
  const statusCounts = {
    PRESENT: todayRecords.filter((r: any) => r.status === 'PRESENT').length,
    ABSENT:  Math.max(0, staffList.length - todayRecords.filter((r: any) => r.status === 'PRESENT' || r.status === 'HALF_DAY').length),
    LEAVE:   todayRecords.filter((r: any) => r.status === 'LEAVE').length,
    HALF_DAY: todayRecords.filter((r: any) => r.status === 'HALF_DAY').length,
  };

  const STATUS_COLOR: Record<string, string> = {
    PRESENT: 'var(--success)', ABSENT: 'var(--error)', LEAVE: 'var(--plum)', HALF_DAY: 'var(--info)', LATE: 'var(--warning)',
  };

  const STATUS_BG: Record<string, string> = {
    PRESENT: 'var(--success-bg)',
    ABSENT: 'var(--error-bg)',
    LEAVE: 'var(--plum-subtle)',
    HALF_DAY: 'var(--info-bg)',
    LATE: 'var(--warning-bg)',
  };

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}>
      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%', maxWidth: '100%', minWidth: 0 }}>
        {/* Tab switcher */}
        <div className="scrollable-tabs-row" style={{ display: 'flex', background: 'var(--bg-overlay)', border: '1px solid var(--border)', borderRadius: 8, padding: '0.25rem', gap: '0.25rem', width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'auto', whiteSpace: 'nowrap' }}>
          {[
            { key: 'mark', label: '📋 Owner Attendance Desk' },
            { key: 'dashboard', label: '📊 Daily Logs' },
            { key: 'calendar', label: '📅 Date Range' },
            { key: 'working-days', label: '🏢 Working Days Portal' },
          ].map(({ key, label }) => (
            <button key={key} onClick={() => setActiveTab(key as any)}
              style={{ flexShrink: 0 }}
              className={activeTab === key ? 'btn btn-primary-owner btn-sm' : 'btn btn-ghost btn-sm'}>
              {label}
            </button>
          ))}
        </div>

        {/* Global Notice Toast */}
        <AnimatePresence>
          {ownerNotice && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              style={{
                padding: '0.75rem 1rem',
                borderRadius: 8,
                background: 'var(--accent-subtle)',
                border: '1.5px solid var(--accent)',
                color: 'var(--accent-dark)',
                fontSize: '0.85rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <CheckCircle size={16} style={{ color: 'var(--accent)' }} />
              <span>{ownerNotice}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── MARK TAB (OWNER MANUAL ATTENDANCE DESK) ── */}
        {activeTab === 'mark' && (
          <div className="responsive-split-grid" style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}>

            {/* Left: Staff Selector + Manual Entry Card + Monthly Summary */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%', maxWidth: '100%', minWidth: 0 }}>

              {/* Today summary chips */}
              <div className="responsive-chips-4" style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}>
                {Object.entries(statusCounts).map(([status, count]) => (
                  <div key={status} style={{
                    padding: '0.75rem 0.5rem', borderRadius: 10, textAlign: 'center',
                    background: STATUS_BG[status] || 'rgba(0,0,0,0.03)',
                    border: `1px solid ${STATUS_COLOR[status]}30`,
                    minWidth: 0,
                  }}>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: STATUS_COLOR[status] }}>{count as number}</div>
                    <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginTop: '0.2rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{status}</div>
                  </div>
                ))}
              </div>

              {/* Staff picker */}
              <div className="glass responsive-card-desk" style={{ width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <ShieldCheck size={16} style={{ color: 'var(--accent)' }} />
                    <h3 style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      Select Staff Member
                    </h3>
                  </div>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => { setStaffDropdownOpen(false); setShowRegisterModal(true); }}
                    style={{ fontSize: '0.72rem', gap: '0.35rem', padding: '0.3rem 0.625rem', color: 'var(--accent-light)', border: '1px solid var(--accent-subtle)' }}
                  >
                    <UserPlus size={13} /> Add Staff
                  </button>
                </div>

                <div style={{ position: 'relative' }}>
                  <button onClick={() => setStaffDropdownOpen(!staffDropdownOpen)}
                    style={{
                      width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '0.625rem 0.875rem', borderRadius: 8, cursor: 'pointer',
                      background: 'var(--bg-overlay)', border: '1px solid var(--border-strong)',
                      color: 'var(--text-primary)', fontSize: '0.875rem',
                    }}>
                    {selectedStaff
                      ? <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 700, color: '#fff' }}>
                            {selectedStaff.firstName?.[0]}{selectedStaff.lastName?.[0]}
                          </div>
                          <span style={{ fontWeight: 600 }}>{selectedStaff.firstName} {selectedStaff.lastName}</span>
                        </span>
                      : <span style={{ color: 'var(--text-disabled)' }}>Choose staff member...</span>
                    }
                    <ChevronDown size={14} style={{ color: 'var(--text-muted)' }} />
                  </button>

                  <AnimatePresence>
                    {staffDropdownOpen && (
                      <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 60,
                          background: 'var(--bg-overlay)', border: '1px solid var(--border-strong)', borderRadius: 10,
                          boxShadow: 'var(--shadow-lg)', overflow: 'hidden', maxHeight: 280, display: 'flex', flexDirection: 'column',
                        }}>
                        <div style={{ padding: '0.5rem', borderBottom: '1px solid var(--border)' }}>
                          <div style={{ position: 'relative' }}>
                            <Search size={13} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                            <input className="input" value={staffSearchQuery} onChange={(e) => setStaffSearchQuery(e.target.value)}
                              placeholder="Search staff by name, phone, vehicle..." style={{ paddingLeft: '1.875rem', fontSize: '0.8rem' }} autoFocus />
                          </div>
                        </div>
                        <div style={{ overflowY: 'auto', flex: 1 }}>
                          {filteredStaff.map((s: any) => {
                            const rec = todayRecords.find((a: any) => a.staffId === s.id);
                            const isSelected = selectedStaff?.id === s.id;
                            return (
                              <button key={s.id}
                                onClick={() => { setSelectedStaffId(s.id); setStaffDropdownOpen(false); setStaffSearchQuery(''); }}
                                style={{ width: '100%', padding: '0.625rem 0.875rem', display: 'flex', alignItems: 'center', gap: '0.625rem',
                                  cursor: 'pointer', background: isSelected ? 'var(--accent-subtle)' : 'transparent',
                                  border: 'none', color: 'var(--text-primary)', textAlign: 'left' }}>
                                <div style={{ width: 30, height: 30, borderRadius: '50%', flexShrink: 0, background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 700, color: '#fff' }}>
                                  {s.firstName?.[0]}{s.lastName?.[0]}
                                </div>
                                <div style={{ flex: 1 }}>
                                  <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{s.firstName} {s.lastName}</div>
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                    <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{s.departmentName || s.department?.name || 'Staff'}</span> · {s.salaryType === 'MONTHLY' ? `₹${(s.baseSalary || 0).toLocaleString('en-IN')}/mo` : `₹${s.dailyWage || 500}/day`}
                                  </div>
                                </div>
                                {rec && (
                                  <span style={{ fontSize: '0.62rem', padding: '0.15rem 0.45rem', borderRadius: 99,
                                    background: STATUS_BG[rec.status] || 'rgba(0,0,0,0.05)', color: STATUS_COLOR[rec.status],
                                    border: `1px solid ${STATUS_COLOR[rec.status]}40`, fontWeight: 700 }}>
                                    {rec.status}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Selected staff profile strip */}
                {selectedStaff && (
                  <div style={{
                    marginTop: '0.875rem', padding: '0.75rem', borderRadius: 8,
                    background: 'var(--bg-overlay)', border: '1px solid var(--border)',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                      <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: 700, color: '#fff' }}>
                        {selectedStaff.firstName?.[0]}{selectedStaff.lastName?.[0]}
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.875rem' }}>{selectedStaff.firstName} {selectedStaff.lastName}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{selectedStaff.departmentName || selectedStaff.department?.name || 'Staff'}</span>
                          {selectedStaff.phone && <span>📞 {selectedStaff.phone}</span>}
                          {selectedStaff.assignedVehicle && <span>🚚 {selectedStaff.assignedVehicle}</span>}
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                        {selectedStaff.salaryType === 'MONTHLY' ? 'Monthly Salary' : 'Daily Wage'}
                      </div>
                      <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '0.95rem', color: 'var(--success)' }}>
                        {selectedStaff.salaryType === 'MONTHLY'
                          ? `₹${(selectedStaff.baseSalary || 0).toLocaleString('en-IN')}`
                          : `₹${selectedStaff.dailyWage || 500}`}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Owner Manual Entry Desk */}
              <div className="glass responsive-card-desk" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', width: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--accent-subtle)', border: '1px solid var(--accent-glow)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <ClipboardCheck size={17} style={{ color: 'var(--accent-light)' }} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Owner Manual Entry Desk</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Owner rights: direct entry for any date</div>
                    </div>
                  </div>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: 99, background: 'var(--accent-subtle)', color: 'var(--accent)', border: '1px solid var(--accent-glow)', flexShrink: 0 }}>
                    Owner Exclusive
                  </span>
                </div>

                {/* Date Input */}
                <div className="form-group" style={{ width: '100%', minWidth: 0 }}>
                  <label className="input-label">Attendance Date</label>
                  <input
                    className="input"
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    style={{ width: '100%', minWidth: 0, boxSizing: 'border-box' }}
                  />
                </div>

                {/* Status Selection Cards */}
                <div className="form-group" style={{ width: '100%', minWidth: 0 }}>
                  <label className="input-label">Select Attendance Status</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '0.35rem', width: '100%' }}>
                    {[
                      { status: 'PRESENT', label: 'Present', icon: '✓', color: 'var(--success)', bg: 'var(--success-bg)' },
                      { status: 'HALF_DAY', label: 'Half', icon: '½', color: 'var(--info)', bg: 'var(--info-bg)' },
                      { status: 'LEAVE', label: 'Leave', icon: '🏖', color: 'var(--plum)', bg: 'var(--plum-subtle)' },
                      { status: 'LATE', label: 'Late', icon: '⏱', color: 'var(--warning)', bg: 'var(--warning-bg)' },
                      { status: 'ABSENT', label: 'Absent', icon: '✕', color: 'var(--error)', bg: 'var(--error-bg)' },
                    ].map((s) => {
                      const isSelected = manualStatus === s.status;
                      return (
                        <button
                          key={s.status}
                          type="button"
                          onClick={() => setManualStatus(s.status)}
                          style={{
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                            padding: '0.45rem 0.15rem', borderRadius: 8, cursor: 'pointer',
                            background: isSelected ? s.color : s.bg,
                            color: isSelected ? '#FFFFFF' : s.color,
                            border: `1.5px solid ${s.color}`,
                            boxShadow: isSelected ? '0 2px 6px rgba(0,0,0,0.15)' : 'none',
                            transition: 'all 0.15s ease',
                            minWidth: 0,
                            width: '100%',
                            boxSizing: 'border-box',
                          }}
                        >
                          <span style={{ fontSize: '0.9rem', fontWeight: 800, lineHeight: 1 }}>{s.icon}</span>
                          <span style={{ fontSize: '0.6rem', fontWeight: 700, marginTop: '0.15rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', textAlign: 'center' }}>{s.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Times Row */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.625rem', width: '100%', minWidth: 0 }}>
                  <div className="form-group" style={{ minWidth: 0, width: '100%' }}>
                    <label className="input-label" style={{ whiteSpace: 'nowrap' }}>
                      <Clock size={11} style={{ display: 'inline', marginRight: 4 }} />
                      Check-In Time
                    </label>
                    <input
                      className="input"
                      type="time"
                      value={manualCheckIn}
                      onChange={(e) => setManualCheckIn(e.target.value)}
                      style={{ width: '100%', minWidth: 0, boxSizing: 'border-box' }}
                    />
                  </div>
                  <div className="form-group" style={{ minWidth: 0, width: '100%' }}>
                    <label className="input-label" style={{ whiteSpace: 'nowrap' }}>
                      <Clock size={11} style={{ display: 'inline', marginRight: 4 }} />
                      Check-Out Time
                    </label>
                    <input
                      className="input"
                      type="time"
                      value={manualCheckOut}
                      onChange={(e) => setManualCheckOut(e.target.value)}
                      style={{ width: '100%', minWidth: 0, boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                {/* Notes Input */}
                <div className="form-group" style={{ width: '100%', minWidth: 0 }}>
                  <label className="input-label">Owner Note / Purpose</label>
                  <input
                    className="input"
                    value={manualNotes}
                    onChange={(e) => setManualNotes(e.target.value)}
                    placeholder="e.g. Regular duty, Authorized by Owner"
                    style={{ width: '100%', minWidth: 0, boxSizing: 'border-box' }}
                  />
                </div>

                {/* Save Button */}
                <button
                  type="button"
                  className="btn btn-primary-owner"
                  disabled={!selectedStaff || ownerManualDeskMutation.isPending}
                  onClick={() => ownerManualDeskMutation.mutate()}
                  style={{ width: '100%', justifyContent: 'center', padding: '0.75rem 0.5rem', fontSize: '0.88rem', whiteSpace: 'normal', textAlign: 'center', minHeight: 44, boxSizing: 'border-box' }}
                >
                  {ownerManualDeskMutation.isPending ? (
                    <><Loader2 size={16} className="animate-spin" /> Recording Attendance...</>
                  ) : (
                    <><CheckCheck size={16} /> Save Staff Attendance ({manualStatus})</>
                  )}
                </button>
              </div>

              {/* Monthly summary for selected staff */}
              {selectedStaff && monthlySummary && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="glass" style={{ padding: '1rem' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    {selectedStaff.firstName}'s Monthly Summary · {new Date().toLocaleDateString('en-IN', { month: 'long' })}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                    {[
                      { label: 'Present', value: monthlySummary.present, color: 'var(--success)', bg: 'var(--success-bg)' },
                      { label: 'Late',    value: monthlySummary.late,    color: 'var(--warning)', bg: 'var(--warning-bg)' },
                      { label: 'Absent',  value: monthlySummary.absent,  color: 'var(--error)', bg: 'var(--error-bg)' },
                    ].map(({ label, value, color, bg }) => (
                      <div key={label} style={{ textAlign: 'center', padding: '0.625rem 0.5rem', borderRadius: 8, background: bg, border: `1px solid ${color}25` }}>
                        <div style={{ fontSize: '1.375rem', fontWeight: 800, fontFamily: 'var(--font-display)', color }}>{value}</div>
                        <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>{label}</div>
                      </div>
                    ))}
                  </div>
                  {typeof monthlySummary.salaryDeduction === 'number' && monthlySummary.salaryDeduction > 0 && (
                    <div style={{ marginTop: '0.75rem', padding: '0.5rem 0.75rem', borderRadius: 8, background: 'var(--error-bg)', fontSize: '0.8rem', color: 'var(--error)', textAlign: 'center', border: '1px solid var(--error-border)' }}>
                      Salary deduction: ₹{monthlySummary.salaryDeduction?.toLocaleString('en-IN')}
                    </div>
                  )}
                </motion.div>
              )}
            </div>

            {/* Right: Daily Staff Roster & Fast 1-Click Operations */}
            <div className="glass responsive-card-desk" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--accent-subtle)', border: '1px solid var(--accent-glow)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <UserCheck size={18} style={{ color: 'var(--accent-light)' }} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>Daily Staff Attendance Roster</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        Today: {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 1-Click Mark All Active Staff as Present */}
                <button
                  type="button"
                  className="btn btn-primary-owner btn-sm"
                  disabled={ownerBulkAllPresentMutation.isPending || staffList.length === 0}
                  onClick={() => {
                    if (window.confirm('Mark ALL active staff members as PRESENT for today?')) {
                      ownerBulkAllPresentMutation.mutate();
                    }
                  }}
                  style={{ gap: '0.4rem', whiteSpace: 'nowrap' }}
                >
                  {ownerBulkAllPresentMutation.isPending ? (
                    <><Loader2 size={13} className="animate-spin" /> Marking All...</>
                  ) : (
                    <><Sparkles size={14} /> ⚡ Mark All as Present</>
                  )}
                </button>
              </div>

              {/* Department Filter Pills */}
              <div
                className="scrollable-tabs-row"
                style={{
                  display: 'flex',
                  gap: '0.3rem',
                  overflowX: 'auto',
                  whiteSpace: 'nowrap',
                  paddingBottom: '0.125rem',
                }}
              >
                <button
                  type="button"
                  onClick={() => setRosterDeptFilter('ALL')}
                  className={rosterDeptFilter === 'ALL' ? 'btn btn-primary-owner btn-sm' : 'btn btn-ghost btn-sm'}
                  style={{ fontSize: '0.7rem', height: 26, padding: '0 0.5rem', flexShrink: 0 }}
                >
                  All ({staffList.length})
                </button>
                {rosterDepts.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setRosterDeptFilter(d)}
                    className={rosterDeptFilter === d ? 'btn btn-primary-owner btn-sm' : 'btn btn-ghost btn-sm'}
                    style={{ fontSize: '0.7rem', height: 26, padding: '0 0.5rem', flexShrink: 0 }}
                  >
                    {d} ({rosterDeptCounts[d]})
                  </button>
                ))}
              </div>

              {/* Roster Search Bar */}
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  className="input"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder="Filter staff roster by name, vehicle, or phone..."
                  style={{ paddingLeft: '2rem', fontSize: '0.82rem', height: 36 }}
                />
              </div>

              {/* Interactive Roster Table */}
              <div className="table-container" style={{ margin: 0, maxHeight: '680px', overflowY: 'auto', overflowX: 'auto', width: '100%', maxWidth: '100%', minWidth: 0 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Staff Member</th>
                      <th style={{ textAlign: 'center' }}>Salary / Wage</th>
                      <th style={{ textAlign: 'center' }}>Today's Status</th>
                      <th style={{ textAlign: 'center' }}>Owner 1-Click Fast Mark</th>
                      <th style={{ textAlign: 'center' }}>Times</th>
                      <th style={{ textAlign: 'center' }}>Custom</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRoster.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
                          No staff found matching "{rosterSearch}"
                        </td>
                      </tr>
                    ) : (
                      filteredRoster.map((s: any) => {
                        const rec = todayRecords.find((a: any) => a.staffId === s.id);
                        const currentStatus = rec?.status;
                        const isPendingRow = ownerQuickOverrideMutation.isPending;
                        const deptName = s.departmentName || s.department?.name || 'General Staff';
                        const isDaily = (s.salaryType || 'DAILY') === 'DAILY';

                        return (
                          <tr key={s.id} style={{ background: selectedStaff?.id === s.id ? 'var(--accent-subtle)' : 'transparent' }}>
                            {/* Staff Info */}
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <div style={{
                                  width: 32, height: 32, borderRadius: '50%',
                                  background: 'var(--accent)', color: '#fff',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  fontWeight: 700, fontSize: '0.72rem', flexShrink: 0,
                                }}>
                                  {s.firstName?.[0]}{s.lastName?.[0]}
                                </div>
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                                    {s.firstName} {s.lastName}
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap', marginTop: 1 }}>
                                    <span style={{
                                      fontSize: '0.62rem', padding: '0.08rem 0.35rem', borderRadius: 4,
                                      background: 'var(--accent-subtle)', color: 'var(--accent-dark)', fontWeight: 600,
                                    }}>
                                      {deptName}
                                    </span>
                                    {s.assignedVehicle ? (
                                      <span style={{ fontSize: '0.65rem', color: 'var(--gold-dark)', fontWeight: 600 }}>🚚 {s.assignedVehicle}</span>
                                    ) : (
                                      <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>{s.phone || 'Staff'}</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Wage */}
                            <td style={{ textAlign: 'center', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '0.82rem' }}>
                              <div style={{ color: 'var(--text-primary)' }}>
                                {isDaily ? `₹${s.dailyWage || 500}` : `₹${(s.baseSalary || 0).toLocaleString('en-IN')}`}
                              </div>
                              <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                                {isDaily ? '/ day' : '/ month'}
                              </div>
                            </td>

                            {/* Today Status Badge */}
                            <td style={{ textAlign: 'center' }}>
                              {currentStatus ? (
                                <span style={{
                                  padding: '3px 8px', borderRadius: 99,
                                  fontSize: '0.72rem', fontWeight: 800,
                                  background: STATUS_BG[currentStatus] || 'rgba(0,0,0,0.05)',
                                  color: STATUS_COLOR[currentStatus] || 'var(--text-primary)',
                                  border: `1.5px solid ${STATUS_COLOR[currentStatus]}40`,
                                }}>
                                  {currentStatus === 'PRESENT' && '✓ PRESENT'}
                                  {currentStatus === 'HALF_DAY' && '½ HALF DAY'}
                                  {currentStatus === 'LEAVE' && '🏖 LEAVE'}
                                  {currentStatus === 'LATE' && '⏱ LATE'}
                                  {currentStatus === 'ABSENT' && '✕ ABSENT'}
                                </span>
                              ) : (
                                <span style={{
                                  padding: '3px 8px', borderRadius: 99,
                                  fontSize: '0.7rem', fontWeight: 600,
                                  background: 'var(--warning-bg)', color: 'var(--warning)',
                                  border: '1px solid var(--warning-border)',
                                }}>
                                  ⏳ Not Marked
                                </span>
                              )}
                            </td>

                            {/* 1-Click Fast Mark */}
                            <td style={{ textAlign: 'center' }}>
                              <div style={{ display: 'inline-flex', gap: '0.25rem', alignItems: 'center' }}>
                                {[
                                  { status: 'PRESENT', label: '✓', title: 'Mark Present', color: 'var(--success)', bg: 'var(--success-bg)' },
                                  { status: 'HALF_DAY', label: '½', title: 'Mark Half Day', color: 'var(--info)', bg: 'var(--info-bg)' },
                                  { status: 'LEAVE', label: '🏖', title: 'Mark Leave', color: 'var(--plum)', bg: 'var(--plum-subtle)' },
                                  { status: 'ABSENT', label: '✕', title: 'Mark Absent', color: 'var(--error)', bg: 'var(--error-bg)' },
                                ].map((btn) => {
                                  const isCurrent = currentStatus === btn.status;
                                  return (
                                    <button
                                      key={btn.status}
                                      type="button"
                                      title={`${btn.title} for ${s.firstName}`}
                                      disabled={isPendingRow}
                                      onClick={() => ownerQuickOverrideMutation.mutate({ staffId: s.id, status: btn.status })}
                                      style={{
                                        width: 28, height: 26, borderRadius: 6,
                                        fontSize: '0.78rem', fontWeight: 800,
                                        background: isCurrent ? btn.color : btn.bg,
                                        color: isCurrent ? '#FFFFFF' : btn.color,
                                        border: `1px solid ${btn.color}45`,
                                        cursor: 'pointer',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        transition: 'all 0.12s ease',
                                      }}
                                    >
                                      {btn.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>

                            {/* Check-In / Check-Out */}
                            <td style={{ textAlign: 'center', fontSize: '0.72rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                              {rec?.checkIn ? (
                                <div>
                                  <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                                    {new Date(rec.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                  {rec.checkOut && (
                                    <span> - {new Date(rec.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                  )}
                                </div>
                              ) : (
                                <span>—</span>
                              )}
                            </td>

                            {/* Custom Edit / Override */}
                            <td style={{ textAlign: 'center' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStaffId(s.id);
                                  setOwnerModalData({
                                    id: rec?.id,
                                    staffId: s.id,
                                    staffName: `${s.firstName} ${s.lastName}`,
                                    date: todayIso,
                                    status: currentStatus || 'PRESENT',
                                    checkIn: rec?.checkIn,
                                    checkOut: rec?.checkOut,
                                    notes: rec?.notes,
                                  });
                                }}
                                className="btn btn-ghost btn-sm"
                                style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem', gap: '0.25rem' }}
                                title="Edit times, status & notes"
                              >
                                <Edit3 size={12} /> Edit
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ── RECORDS TAB ──────────────────────────────── */}
        {activeTab === 'dashboard' && (
          <div>
            {/* Filters & Owner Override Trigger */}
            <div className="glass" style={{ padding: '0.875rem 1rem', marginBottom: '1.25rem', display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <Filter size={14} style={{ color: 'var(--text-muted)' }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <label className="input-label" style={{ margin: 0, whiteSpace: 'nowrap' }}>From</label>
                  <input className="input" type="date" value={filters.from} onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))} style={{ width: 145 }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <label className="input-label" style={{ margin: 0, whiteSpace: 'nowrap' }}>To</label>
                  <input className="input" type="date" value={filters.to} onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))} style={{ width: 145 }} />
                </div>
                <select className="input" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))} style={{ width: 140 }}>
                  <option value="">All Status</option>
                  {['PRESENT', 'ABSENT', 'LEAVE', 'HALF_DAY', 'LATE'].map((s) => <option key={s}>{s}</option>)}
                </select>
                <button className="btn btn-primary-owner btn-sm" onClick={() => refetchToday()}>Apply</button>
              </div>

              {/* Owner Action Trigger */}
              <button
                className="btn btn-primary-owner btn-sm"
                onClick={() => setOwnerModalData({ date: filters.from, status: 'PRESENT' })}
                style={{ gap: '0.4rem', whiteSpace: 'nowrap' }}
              >
                <ShieldCheck size={14} /> Owner Attendance Override
              </button>
            </div>



            {/* Records table */}
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Staff</th>
                    <th>Date</th>
                    <th>Check In</th>
                    <th>Check Out</th>
                    <th>Method / Notes</th>
                    <th>Status (Owner Control)</th>
                    <th>Late Alert</th>
                    <th style={{ textAlign: 'center' }}>Owner Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {todayRecords.length === 0
                    ? <tr><td colSpan={8} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-disabled)' }}>No records for selected range</td></tr>
                    : todayRecords.map((r: any) => (
                        <tr key={r.id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.62rem', flexShrink: 0, color: '#fff' }}>
                                {r.staff?.firstName?.[0]}{r.staff?.lastName?.[0]}
                              </div>
                              <span style={{ fontWeight: 600 }}>{r.staff?.firstName} {r.staff?.lastName}</span>
                            </div>
                          </td>
                          <td>{new Date(r.date).toLocaleDateString('en-IN')}</td>
                          <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}>{r.checkIn ? new Date(r.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                          <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}>{r.checkOut ? new Date(r.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                              <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                {r.method === 'MANUAL' ? '✍️ MANUAL (Owner)' : (r.method || 'MANUAL')}
                              </span>
                              {r.notes && (
                                <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.notes}>
                                  {r.notes}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <select
                              className="owner-status-dropdown"
                              value={r.status}
                              disabled={ownerStatusMutation.isPending}
                              onChange={(e) => ownerStatusMutation.mutate({ id: r.id, status: e.target.value })}
                              style={{
                                background: STATUS_BG[r.status] || 'rgba(0,0,0,0.05)',
                                color: STATUS_COLOR[r.status] || 'var(--text-primary)',
                                border: `1.5px solid ${STATUS_COLOR[r.status] || 'var(--accent)'}40`,
                                fontWeight: 700,
                              }}
                              title="Owner Permission: Click to change attendance status"
                            >
                              <option value="PRESENT">✓ PRESENT</option>
                              <option value="HALF_DAY">½ HALF DAY</option>
                              <option value="LEAVE">🏖 LEAVE</option>
                              <option value="LATE">⏱ LATE</option>
                              <option value="ABSENT">✕ ABSENT</option>
                            </select>
                          </td>
                          <td>
                            {r.lateAlertSent
                              ? <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', color: 'var(--warning)' }}>
                                  <Bell size={11} /> Sent
                                </span>
                              : <span style={{ color: 'var(--text-disabled)', fontSize: '0.72rem' }}>—</span>
                            }
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                              <button
                                onClick={() => setOwnerModalData({
                                  id: r.id,
                                  staffId: r.staffId,
                                  staffName: `${r.staff?.firstName} ${r.staff?.lastName}`,
                                  date: r.date,
                                  status: r.status,
                                  checkIn: r.checkIn,
                                  checkOut: r.checkOut,
                                  notes: r.notes,
                                })}
                                className="btn btn-ghost btn-sm"
                                style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem', gap: '0.25rem', color: 'var(--accent-light)', border: '1px solid var(--accent-subtle)' }}
                                title="Owner permission to modify times, status & notes"
                              >
                                <Edit3 size={12} /> Edit
                              </button>
                              <button
                                onClick={() => {
                                  if (window.confirm(`Delete attendance record for ${r.staff?.firstName || 'staff'} on ${new Date(r.date).toLocaleDateString('en-IN')}?`)) {
                                    ownerDeleteMutation.mutate(r.id);
                                  }
                                }}
                                disabled={ownerDeleteMutation.isPending}
                                className="btn btn-ghost btn-sm"
                                style={{ fontSize: '0.72rem', padding: '0.2rem 0.45rem', color: 'var(--error)', border: '1px solid var(--error-border)' }}
                                title="Owner permission: delete attendance record"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                  }
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── CALENDAR & DATE RANGE ANALYTICS TAB ─────── */}
        {activeTab === 'calendar' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Quick Presets Bar */}
            <div className="glass" style={{
              padding: '0.75rem 1rem', background: '#FFFFFF',
              border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              flexWrap: 'wrap', gap: '0.75rem',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Quick Range:
                </span>
                {[
                  { label: 'Today', getRange: () => ({ from: new Date(), to: new Date() }) },
                  {
                    label: 'Past 7 Days',
                    getRange: () => {
                      const to = new Date();
                      const from = new Date();
                      from.setDate(to.getDate() - 7);
                      return { from, to };
                    },
                  },
                  {
                    label: 'Past 14 Days',
                    getRange: () => {
                      const to = new Date();
                      const from = new Date();
                      from.setDate(to.getDate() - 14);
                      return { from, to };
                    },
                  },
                  {
                    label: 'This Month',
                    getRange: () => {
                      const now = new Date();
                      const from = new Date(now.getFullYear(), now.getMonth(), 1);
                      const to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                      return { from, to };
                    },
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    onClick={() => setRangeDate(preset.getRange())}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.75rem', padding: '0.25rem 0.6rem' }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div style={{
                display: 'flex', alignItems: 'center', gap: '0.5rem',
                fontSize: '0.8rem', fontWeight: 600, color: 'var(--accent)',
                background: 'var(--accent-subtle)', padding: '0.35rem 0.75rem',
                borderRadius: 6, border: '1px solid var(--accent-glow)',
              }}>
                <CalendarIcon size={14} />
                <span>
                  {rangeDate?.from ? rangeDate.from.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Today'}
                  {' → '}
                  {rangeDate?.to ? rangeDate.to.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : (rangeDate?.from ? rangeDate.from.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Today')}
                </span>
              </div>
            </div>

            {/* Split layout: Calendar on Left, Staff Range Attendance on Right */}
            <div className="calendar-split-grid">
              {/* Left Column: Calendar UI & KPI */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0 }}>
                <div style={{
                  background: '#FFFFFF',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-lg)',
                  boxShadow: 'var(--shadow-sm)',
                  overflow: 'hidden',
                  padding: '0.5rem',
                }}>
                  <CalendarUI
                    mode="range"
                    selected={rangeDate}
                    onSelect={setRangeDate}
                    className="rounded-md border-0 w-full"
                  />
                  <div style={{ textAlign: 'center', padding: '0.4rem', borderTop: '1px solid var(--border)', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Pick start and end date to analyze staff records
                  </div>
                </div>

                {/* Range KPI card */}
                <div style={{
                  background: '#FFFFFF',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-lg)',
                  boxShadow: 'var(--shadow-sm)',
                  padding: '1rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem',
                }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Staff Range Overview
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                    <div style={{ background: 'var(--success-bg)', padding: '0.625rem', borderRadius: 8, border: '1px solid var(--success-border)' }}>
                      <div style={{ fontSize: '0.65rem', color: 'var(--success)', fontWeight: 600 }}>Total Present</div>
                      <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--success)', fontFamily: 'var(--font-display)', marginTop: '0.15rem' }}>
                        {rangeAttendanceRecords.filter((r: any) => r.status === 'PRESENT').length}
                      </div>
                    </div>
                    <div style={{ background: 'var(--error-bg)', padding: '0.625rem', borderRadius: 8, border: '1px solid var(--error-border)' }}>
                      <div style={{ fontSize: '0.65rem', color: 'var(--error)', fontWeight: 600 }}>Total Absent</div>
                      <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--error)', fontFamily: 'var(--font-display)', marginTop: '0.15rem' }}>
                        {rangeAttendanceRecords.filter((r: any) => r.status === 'ABSENT').length}
                      </div>
                    </div>
                  </div>
                  <div style={{
                    padding: '0.625rem', borderRadius: 8,
                    background: 'var(--info-bg)', border: '1px solid var(--info-border)',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Attendance Rate:</span>
                    <span style={{ fontSize: '1.05rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--info)' }}>
                      {rangeAttendanceRecords.length > 0
                        ? `${Math.round((rangeAttendanceRecords.filter((r: any) => r.status === 'PRESENT').length / rangeAttendanceRecords.length) * 100)}%`
                        : '100%'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                    <span>Active Staff Members:</span>
                    <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{staffData?.data?.length || 0} registered</span>
                  </div>
                </div>
              </div>

              {/* Right Column: Staff Performance Matrix in Range */}
              <div style={{
                background: '#FFFFFF',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-sm)',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                minWidth: 0,
              }}>
                <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                      Staff Roster & Wage Tally (Selected Period)
                    </h3>
                    <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', margin: 0 }}>
                      Summary of attendance days and calculated payroll for the chosen date range
                    </p>
                  </div>
                </div>

                <div className="table-container" style={{ margin: 0 }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Staff Member</th>
                        <th style={{ textAlign: 'center' }}>Present Days</th>
                        <th style={{ textAlign: 'center' }}>Late / Half Days</th>
                        <th style={{ textAlign: 'center' }}>Daily Wage</th>
                        <th style={{ textAlign: 'right' }}>Period Earnings</th>
                        <th style={{ textAlign: 'center' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(staffData?.data || []).map((s: any) => {
                        const staffRecords = rangeAttendanceRecords.filter((r: any) => r.staffId === s.id);
                        const presentCount = staffRecords.filter((r: any) => r.status === 'PRESENT').length;
                        const halfCount = staffRecords.filter((r: any) => r.status === 'HALF_DAY').length;
                        const wage = s.dailyWage || 500;
                        const totalEarned = (presentCount + halfCount * 0.5) * wage;

                        return (
                          <tr key={s.id}>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                                <div style={{
                                  width: 32, height: 32, borderRadius: '50%',
                                  background: 'var(--accent)', color: '#fff',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  fontWeight: 700, fontSize: '0.75rem',
                                }}>
                                  {s.firstName?.[0]}{s.lastName?.[0]}
                                </div>
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>{s.firstName} {s.lastName}</div>
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{s.phone || s.employeeCode || 'Staff'}</div>
                                </div>
                              </div>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span style={{
                                padding: '2px 8px', borderRadius: 99, fontWeight: 700, fontSize: '0.75rem',
                                background: 'var(--success-bg)', color: 'var(--success)',
                              }}>
                                {presentCount} days
                              </span>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span style={{ fontSize: '0.78rem', color: halfCount > 0 ? 'var(--warning)' : 'var(--text-disabled)' }}>
                                {halfCount}
                              </span>
                            </td>
                            <td style={{ textAlign: 'center', fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '0.85rem' }}>
                              ₹{wage}
                            </td>
                            <td style={{ textAlign: 'right', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '0.95rem', color: 'var(--success)' }}>
                              ₹{totalEarned.toLocaleString('en-IN')}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <button
                                onClick={() => {
                                  setSelectedStaffId(s.id);
                                  setActiveTab('dashboard');
                                }}
                                className="btn btn-ghost btn-sm"
                                style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem' }}
                              >
                                View Logs
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── WORKING DAYS PORTAL TAB ──────────────────── */}
        {activeTab === 'working-days' && (
          <WorkingDaysPortal />
        )}
      </div>

      {/* ── Register Staff Modal ─────────────────────── */}
      <AnimatePresence>
        {showRegisterModal && (
          <RegisterStaffModal
            onClose={() => setShowRegisterModal(false)}
            onSuccess={(newStaff) => {
              if (newStaff?.id) setSelectedStaffId(newStaff.id);
              setShowRegisterModal(false);
            }}
          />
        )}
      </AnimatePresence>

      {/* ── Owner Attendance Override Modal ─────────── */}
      <AnimatePresence>
        {ownerModalData && (
          <OwnerAttendanceModal
            staffList={staffList}
            initialData={ownerModalData}
            onClose={() => setOwnerModalData(null)}
            onSuccess={() => {
              setOwnerNotice('Staff attendance record updated successfully ✓');
              setTimeout(() => setOwnerNotice(null), 4000);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
