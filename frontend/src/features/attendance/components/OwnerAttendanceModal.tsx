import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { X, Loader2, ShieldCheck, Clock } from 'lucide-react';
import Choice from '@/components/ui/Choice';
import { attendanceApi, toLocalDateStr } from '@/lib';

export interface OwnerAttendanceModalProps {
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
}

export function OwnerAttendanceModal({
  onClose,
  staffList,
  initialData,
  onSuccess,
}: OwnerAttendanceModalProps) {
  const qc = useQueryClient();
  const [staffId, setStaffId] = useState(initialData?.staffId || staffList[0]?.id || '');
  const [date, setDate] = useState(() =>
    initialData?.date ? String(initialData.date).slice(0, 10) : toLocalDateStr()
  );
  const [status, setStatus] = useState(initialData?.status || 'PRESENT');
  const [checkInTime, setCheckInTime] = useState(() => {
    if (initialData?.checkIn) {
      try { return new Date(initialData.checkIn).toTimeString().substring(0, 5); } catch { return '09:00'; }
    }
    return '09:00';
  });
  const [checkOutTime, setCheckOutTime] = useState(() => {
    if (initialData?.checkOut) {
      try { return new Date(initialData.checkOut).toTimeString().substring(0, 5); } catch { return '18:00'; }
    }
    return '18:00';
  });
  const [notes, setNotes] = useState(initialData?.notes || 'Authorized by business owner');
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: async (): Promise<any> => {
      const fullCheckIn = checkInTime && date ? new Date(`${date}T${checkInTime}:00`).toISOString() : undefined;
      const fullCheckOut = checkOutTime && date ? new Date(`${date}T${checkOutTime}:00`).toISOString() : undefined;

      if (initialData?.id) {
        return attendanceApi.updateStatus(initialData.id, {
          status,
          notes: notes.trim() || 'Updated by Business Owner',
          checkIn: fullCheckIn,
          checkOut: fullCheckOut,
        });
      }
      return attendanceApi.override({
        staffId,
        date,
        status,
        notes: notes.trim() || 'Manual entry by Business Owner',
        checkIn: fullCheckIn,
        checkOut: fullCheckOut,
      });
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
    <div style={{ position: 'fixed', inset: 0, zIndex: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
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
          background: 'var(--bg-raised)', border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-xl)', boxShadow: 'var(--shadow-xl)', overflow: 'hidden',
        }}
      >
        <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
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
          <button type="button" onClick={onClose} className="gg-icon-btn" style={{ marginLeft: 'auto' }} aria-label="Close">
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
              <Choice className="input" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.firstName} {s.lastName} ({s.phone || s.employeeCode || 'Staff'})
                  </option>
                ))}
              </Choice>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-group">
              <label className="input-label">Date</label>
              <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="input-label">Attendance Status</label>
              <Choice className="input" value={status} onChange={(e) => setStatus(e.target.value)} style={{ fontWeight: 700 }}>
                <option value="PRESENT">✓ PRESENT</option>
                <option value="HALF_DAY">½ HALF DAY</option>
                <option value="LEAVE">🏖 LEAVE</option>
                <option value="LATE">⏱ LATE</option>
                <option value="ABSENT">✕ ABSENT</option>
              </Choice>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-group">
              <label className="input-label"><Clock size={11} style={{ display: 'inline', marginRight: 4 }} />Check In Time</label>
              <input className="input" type="time" value={checkInTime} onChange={(e) => setCheckInTime(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="input-label"><Clock size={11} style={{ display: 'inline', marginRight: 4 }} />Check Out Time</label>
              <input className="input" type="time" value={checkOutTime} onChange={(e) => setCheckOutTime(e.target.value)} />
            </div>
          </div>

          <div className="form-group">
            <label className="input-label">Owner Notes / Reason</label>
            <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Authorized half-day by owner, manual entry" />
          </div>

          {error && (
            <div style={{ padding: '0.625rem 0.875rem', borderRadius: 8, background: 'var(--error-bg)', border: '1px solid var(--error-border)', color: 'var(--error)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <X size={13} /> {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: '0.625rem', marginTop: '0.25rem' }}>
            <button type="button" className="btn btn-ghost" onClick={onClose} style={{ flex: 1 }} disabled={mutation.isPending}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary-owner" style={{ flex: 2, justifyContent: 'center' }} disabled={mutation.isPending}>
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
