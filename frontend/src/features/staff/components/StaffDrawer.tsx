import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Phone, Trash2, AlertTriangle, Truck, Hotel, ShoppingBag, Loader2 } from 'lucide-react';
import { attendanceApi, formatDate, permissionsApi, usersApi } from '@/lib';
import { StaffMember } from '@/types';
import { useAuthStore } from '@/stores';

export interface StaffDrawerProps {
  staff: StaffMember | any;
  isOpen?: boolean;
  onClose: () => void;
  onStaffDeleted?: (staffId: string) => void;
}

const S_COLOR: Record<string, string> = {
  PRESENT: 'var(--success)',
  ABSENT: 'var(--error)',
  LEAVE: 'var(--plum)',
  HALF_DAY: 'var(--info)',
};

export const StaffDrawer: React.FC<StaffDrawerProps> = ({ staff, isOpen = true, onClose, onStaffDeleted }) => {
  const qc = useQueryClient();
  const { user } = useAuthStore();
  // Role check: Only OWNER or ADMIN can delete staff members
  const isOwner = user?.role === 'OWNER' || user?.role === 'ADMIN';

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [savingModule, setSavingModule] = useState<string | null>(null);
  const [localPerms, setLocalPerms] = useState<string[] | null>(null);

  const staffPerms: string[] = localPerms ?? (Array.isArray(staff?.permissions) ? staff.permissions : []);

  const toggleAssignedModule = async (mod: 'hotels' | 'shops') => {
    if (!isOwner || !staff?.id) return;
    const nextPerms = staffPerms.includes(mod)
      ? staffPerms.filter((p) => p !== mod)
      : [...staffPerms, mod];
    setSavingModule(mod);
    setLocalPerms(nextPerms);
    try {
      await permissionsApi.setStaffPermissions(staff.id, nextPerms);
      qc.invalidateQueries({ queryKey: ['users'] });
      qc.invalidateQueries({ queryKey: ['permissions', staff.id] });
    } catch {
      setLocalPerms(null);
    } finally {
      setSavingModule(null);
    }
  };

  const now = new Date();

  const { data: attData } = useQuery({
    queryKey: ['attendance', 'staff', staff?.id],
    queryFn: () => attendanceApi.list({ staffId: staff!.id, limit: 30 }).then((r) => r.data),
    enabled: !!staff?.id && isOpen,
  });

  const { data: summary } = useQuery({
    queryKey: ['attendance', 'summary-drawer', staff?.id],
    queryFn: () =>
      attendanceApi.summary(staff!.id, now.getMonth() + 1, now.getFullYear()).then((r) => r.data),
    enabled: !!staff?.id && isOpen,
  });

  if (!isOpen || !staff) return null;

  const records = attData?.data || [];
  const initials = `${staff.firstName?.[0] ?? ''}${staff.lastName?.[0] ?? ''}`;
  const fullName = `${staff.firstName} ${staff.lastName}`;

  // Handle staff deletion (Owner only)
  const handleDeleteStaff = async () => {
    if (!isOwner) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await usersApi.delete(staff.id);
      qc.invalidateQueries({ queryKey: ['users'] });
      qc.invalidateQueries({ queryKey: ['attendance'] });
      qc.invalidateQueries({ queryKey: ['payroll-summary'] });
      qc.invalidateQueries({ queryKey: ['payroll-payments'] });
      setShowDeleteModal(false);
      if (onStaffDeleted) onStaffDeleted(staff.id);
      onClose();
    } catch (err: any) {
      setDeleteError(err?.response?.data?.error || 'Could not delete staff member. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <AnimatePresence>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.55)',
          zIndex: 300,
          backdropFilter: 'blur(4px)',
        }}
      />

      {/* Drawer */}
      <motion.aside
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 280 }}
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          width: '100%',
          maxWidth: '470px',
          background: 'var(--bg-raised)',
          zIndex: 301,
          boxShadow: '-8px 0 32px rgba(0,0,0,0.18)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          borderLeft: '1px solid var(--border)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg-subtle, rgba(0,0,0,0.02))',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem', minWidth: 0 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
                color: '#fff',
                fontWeight: 700,
                fontSize: '1rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {initials}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {fullName}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                {staff.designation || staff.role}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
            <button
              onClick={onClose}
              className="btn btn-ghost btn-sm"
              style={{ borderRadius: '50%', padding: '0.4rem', lineHeight: 0 }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1rem 1.125rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Quick Info */}
          <div
            style={{
              padding: '0.875rem',
              borderRadius: '0.75rem',
              background: 'rgba(0,0,0,0.02)',
              border: '1px solid var(--border)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
              gap: '0.625rem',
            }}
          >
            <div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', fontWeight: 600, letterSpacing: '0.04em' }}>DESIGNATION</div>
              <div style={{ fontSize: '0.825rem', fontWeight: 600, marginTop: '0.2rem', color: 'var(--accent)' }}>
                {staff.designation || staff.role || 'Staff'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', fontWeight: 600, letterSpacing: '0.04em' }}>
                {staff.salaryType === 'MONTHLY' ? 'MONTHLY SALARY' : 'DAILY WAGE'}
              </div>
              <div style={{ fontSize: '0.85rem', fontWeight: 700, marginTop: '0.2rem', fontFamily: 'var(--font-display)', color: 'var(--text-primary)' }}>
                {staff.salaryType === 'MONTHLY'
                  ? `₹${(staff.baseSalary || 0).toLocaleString('en-IN')} / mo`
                  : `₹${(staff.dailyWage || Math.round((staff.baseSalary || 0) / 26)).toLocaleString('en-IN')} / day`}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                {staff.salaryType === 'MONTHLY'
                  ? `≈ ₹${Math.round((staff.baseSalary || 0) / 26).toLocaleString('en-IN')} / day`
                  : `≈ ₹${((staff.dailyWage || 0) * 26).toLocaleString('en-IN')} / mo (26d)`}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', fontWeight: 600, letterSpacing: '0.04em' }}>PHONE</div>
              <div style={{ fontSize: '0.825rem', fontWeight: 600, marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Phone size={12} /> {staff.phone || '—'}
              </div>
            </div>

            {staff.assignedVehicle && (
              <div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', fontWeight: 600, letterSpacing: '0.04em' }}>ASSIGNED VEHICLE</div>
                <div style={{ fontSize: '0.825rem', fontWeight: 600, marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--gold-dark)' }}>
                  <Truck size={12} style={{ flexShrink: 0 }} /> {staff.assignedVehicle}
                </div>
              </div>
            )}
          </div>

          {/* Owner-Assigned Modules: Hotels & Shops */}
          {isOwner && (
            <div
              style={{
                padding: '0.875rem',
                borderRadius: '0.75rem',
                background: 'var(--bg-base)',
                border: '1px solid var(--border)',
              }}
            >
              <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: '0.55rem' }}>
                ASSIGNED MODULES
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                {[
                  { key: 'hotels' as const, label: 'Hotels', icon: Hotel, activeColor: 'var(--accent)', activeBg: 'var(--accent-subtle)' },
                  { key: 'shops' as const, label: 'Shops', icon: ShoppingBag, activeColor: 'var(--gold-dark)', activeBg: 'var(--gold-subtle)' },
                ].map(({ key, label, icon: Icon, activeColor, activeBg }) => {
                  const enabled = staffPerms.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={savingModule !== null}
                      onClick={() => toggleAssignedModule(key)}
                      style={{
                        height: 38,
                        borderRadius: 8,
                        border: `1.5px solid ${enabled ? activeColor : 'var(--border)'}`,
                        background: enabled ? activeBg : '#fff',
                        color: enabled ? activeColor : 'var(--text-muted)',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.4rem',
                        cursor: 'pointer',
                      }}
                    >
                      {savingModule === key ? <Loader2 size={14} className="animate-spin" /> : <Icon size={15} />}
                      {label}
                    </button>
                  );
                })}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>
                {staffPerms.includes('hotels') && staffPerms.includes('shops')
                  ? 'Has access to both Hotels and Shops.'
                  : staffPerms.includes('hotels')
                    ? 'Only Hotels module assigned.'
                    : staffPerms.includes('shops')
                      ? 'Only Shops module assigned.'
                      : 'No module assigned yet.'}
              </div>
            </div>
          )}

          {/* Monthly Attendance Summary */}
          {summary && (
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                THIS MONTH ATTENDANCE
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem' }}>
                {[
                  { label: 'Present', val: summary.present ?? 0, color: 'var(--success)' },
                  { label: 'Absent', val: summary.absent ?? 0, color: 'var(--error)' },
                  { label: 'Leave', val: summary.leave ?? 0, color: 'var(--plum)' },
                  { label: 'Half Day', val: summary.halfDay ?? 0, color: 'var(--info)' },
                ].map((s) => (
                  <div
                    key={s.label}
                    style={{
                      padding: '0.625rem',
                      borderRadius: '0.5rem',
                      background: 'var(--bg-overlay)',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: '1.125rem', fontWeight: 700, color: s.color, fontFamily: 'var(--font-display)' }}>{s.val}</div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{s.label}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Records */}
          <div>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
              RECENT LOGS
            </div>
            {records.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', padding: '1rem 0' }}>
                No attendance logs found.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                {records.slice(0, 10).map((r: any) => (
                  <div
                    key={r.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '0.5rem',
                      background: 'rgba(0,0,0,0.02)',
                      fontSize: '0.82rem',
                    }}
                  >
                    <span>{formatDate(r.date)}</span>
                    <span
                      style={{
                        padding: '0.15rem 0.5rem',
                        borderRadius: '0.375rem',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        background: r.status === 'PRESENT' ? 'var(--success-bg)' : r.status === 'ABSENT' ? 'var(--error-bg)' : r.status === 'LEAVE' ? 'var(--plum-subtle)' : 'var(--info-bg)',
                        color: S_COLOR[r.status] || 'var(--text-muted)',
                      }}
                    >
                      {r.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Owner Staff Administration */}
          {isOwner && (
            <div style={{ marginTop: 'auto', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
              <button
                type="button"
                onClick={() => setShowDeleteModal(true)}
                className="btn btn-sm"
                style={{
                  width: '100%',
                  justifyContent: 'center',
                  background: 'rgba(220, 38, 38, 0.08)',
                  color: '#dc2626',
                  border: '1px solid rgba(220, 38, 38, 0.22)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  gap: '0.4rem',
                  borderRadius: 99,
                  minHeight: 42,
                }}
              >
                <Trash2 size={15} /> Remove Staff
              </button>
            </div>
          )}
        </div>

        {/* ── DELETE STAFF CONFIRMATION MODAL ─────────────────── */}
        <AnimatePresence>
          {showDeleteModal && (
            <div
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 400,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1rem',
              }}
            >
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowDeleteModal(false)}
                style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(3px)' }}
              />
              <motion.div
                initial={{ scale: 0.95, opacity: 0, y: 12 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.95, opacity: 0, y: 12 }}
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'relative',
                  zIndex: 1,
                  width: '100%',
                  maxWidth: 420,
                  background: '#FFFFFF',
                  borderRadius: 14,
                  boxShadow: '0 20px 40px rgba(0,0,0,0.25)',
                  padding: '1.5rem',
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: '50%',
                      background: 'rgba(239, 68, 68, 0.12)',
                      color: '#dc2626',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <AlertTriangle size={22} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#111827' }}>
                      Delete Staff Member?
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      Owner Rights Verification: Confirmed
                    </p>
                  </div>
                </div>

                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '1rem' }}>
                  Are you sure you want to delete <strong style={{ color: '#111827' }}>{fullName}</strong>?
                  Their app access will be revoked immediately, and all attendance, salary payout, and payroll records will be permanently removed.
                </p>

                {deleteError && (
                  <div style={{ padding: '0.55rem 0.75rem', borderRadius: 8, marginBottom: '1rem', background: 'var(--error-bg)', border: '1px solid var(--error-border)', color: 'var(--error)', fontSize: '0.8rem' }}>
                    {deleteError}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                  <button
                    onClick={() => setShowDeleteModal(false)}
                    className="btn btn-ghost btn-sm"
                    disabled={isDeleting}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeleteStaff}
                    className="btn btn-sm"
                    disabled={isDeleting}
                    style={{
                      background: '#dc2626',
                      color: '#fff',
                      border: 'none',
                      fontWeight: 700,
                      gap: '0.35rem',
                      padding: '0.5rem 1rem',
                      borderRadius: 6,
                    }}
                  >
                    {isDeleting ? 'Deleting...' : 'Yes, Delete Staff'}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </motion.aside>
    </AnimatePresence>
  );
};
