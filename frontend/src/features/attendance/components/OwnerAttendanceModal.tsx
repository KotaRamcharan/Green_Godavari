import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { X, Loader2 } from 'lucide-react';
import Choice from '@/components/ui/Choice';
import { attendanceApi, toLocalDateStr, useScrollLock } from '@/lib';

const STATUS_OPTIONS = [
  { key: 'PRESENT',  label: 'Present', color: 'var(--success)', bg: 'var(--success-bg)' },
  { key: 'HALF_DAY', label: 'Half',    color: 'var(--info)',    bg: 'var(--info-bg)' },
  { key: 'LEAVE',    label: 'Leave',   color: 'var(--plum)',    bg: 'var(--plum-subtle)' },
  { key: 'LATE',     label: 'Late',    color: 'var(--warning)', bg: 'var(--warning-bg)' },
  { key: 'ABSENT',   label: 'Absent',  color: 'var(--error)',   bg: 'var(--error-bg)' },
] as const;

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
  useScrollLock(true);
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
  const [notes, setNotes] = useState(initialData?.notes || '');
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: async (): Promise<any> => {
      const fullCheckIn = checkInTime && date ? new Date(`${date}T${checkInTime}:00`).toISOString() : undefined;
      const fullCheckOut = checkOutTime && date ? new Date(`${date}T${checkOutTime}:00`).toISOString() : undefined;

      if (initialData?.id) {
        return attendanceApi.updateStatus(initialData.id, {
          status,
          notes: notes.trim() || 'Updated by Owner',
          checkIn: fullCheckIn,
          checkOut: fullCheckOut,
        });
      }
      return attendanceApi.override({
        staffId,
        date,
        status,
        notes: notes.trim() || 'Marked by Owner',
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
    <div style={{ position: 'fixed', inset: 0, zIndex: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0.85rem' }}>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ type: 'spring', damping: 28, stiffness: 340 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'relative', zIndex: 1, width: '100%', maxWidth: 400, maxHeight: '90dvh',
          display: 'flex', flexDirection: 'column',
          background: 'var(--bg-raised)', border: '1px solid var(--border-strong)',
          borderRadius: 18, boxShadow: 'var(--shadow-xl)', overflow: 'hidden',
        }}
      >
        {/* Compact Header */}
        <div style={{ padding: '0.85rem 1rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--text-primary)', lineHeight: 1.2 }}>
              {initialData?.id ? 'Edit Attendance' : 'Mark Attendance'}
            </div>
            {initialData?.staffName && (
              <div style={{ fontSize: '0.78rem', color: 'var(--accent)', fontWeight: 600, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {initialData.staffName}
              </div>
            )}
          </div>
          <button type="button" onClick={onClose} className="gg-icon-btn" style={{ width: 32, height: 32 }} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{
            flex: 1, minHeight: 0, padding: '0.85rem 1rem 1rem',
            overflowY: 'auto', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch',
            display: 'flex', flexDirection: 'column', gap: '0.68rem',
          }}
        >
          {/* Staff selector only when not pre-filled */}
          {!initialData?.staffName && (
            <div className="form-group">
              <label className="input-label" style={{ marginBottom: 3, fontSize: '0.74rem' }}>Staff Member</label>
              <Choice className="input" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.firstName} {s.lastName}
                  </option>
                ))}
              </Choice>
            </div>
          )}

          {/* Date (full width so DD-MM-YYYY never clips) */}
          <div className="form-group">
            <label className="input-label" style={{ marginBottom: 3, fontSize: '0.74rem' }}>Date</label>
            <input
              className="input"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              style={{ width: '100%', height: 38 }}
            />
          </div>

          {/* Single-row Status Selector */}
          <div className="form-group">
            <label className="input-label" style={{ marginBottom: 3, fontSize: '0.74rem' }}>Status</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '0.32rem' }}>
              {STATUS_OPTIONS.map((opt) => {
                const active = status === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStatus(opt.key)}
                    style={{
                      height: 36,
                      padding: '0 0.15rem',
                      borderRadius: 9,
                      border: `${opt.key === 'LEAVE' && !active ? '1.5px dashed' : '1.5px solid'} ${active ? opt.color : 'var(--border)'}`,
                      background: active ? opt.color : opt.bg,
                      color: active ? '#FFFFFF' : opt.color,
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      transition: 'all 0.12s ease',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Check In / Check Out side-by-side */}
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.55rem' }}>
            <div className="form-group">
              <label className="input-label" style={{ marginBottom: 3, fontSize: '0.74rem' }}>Check In</label>
              <input className="input" type="time" value={checkInTime} onChange={(e) => setCheckInTime(e.target.value)} style={{ height: 38 }} />
            </div>
            <div className="form-group">
              <label className="input-label" style={{ marginBottom: 3, fontSize: '0.74rem' }}>Check Out</label>
              <input className="input" type="time" value={checkOutTime} onChange={(e) => setCheckOutTime(e.target.value)} style={{ height: 38 }} />
            </div>
          </div>

          {/* Optional Note */}
          <div className="form-group">
            <label className="input-label" style={{ marginBottom: 3, fontSize: '0.74rem' }}>Note</label>
            <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional note..." style={{ height: 38 }} />
          </div>

          {error && (
            <div style={{ padding: '0.5rem 0.7rem', borderRadius: 8, background: 'var(--error-bg)', border: '1px solid var(--error-border)', color: 'var(--error)', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <X size={13} /> {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.15rem' }}>
            <button type="button" className="btn btn-outline" onClick={onClose} style={{ flex: 1, justifyContent: 'center' }} disabled={mutation.isPending}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary-owner" style={{ flex: 1.5, justifyContent: 'center' }} disabled={mutation.isPending}>
              {mutation.isPending ? <><Loader2 size={15} className="animate-spin" /> Saving...</> : 'Save'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
