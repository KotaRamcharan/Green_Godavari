import { useState, useRef, useCallback, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import CalendarHeatmap from 'react-calendar-heatmap';
import 'react-calendar-heatmap/dist/styles.css';
import {
  Camera, CheckCircle, X, Loader2, ChevronDown,
  Search, Filter, Bell, ScanFace, RefreshCw,
  UserPlus, IndianRupee, Phone, User,
} from 'lucide-react';
import { attendanceApi, usersApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

// ── Register New Staff Modal ──────────────────────────────────
function RegisterStaffModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: (staff: any) => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    firstName: '',
    lastName:  '',
    dailyWage: '',
    phone:     '',
  });
  const [error, setError] = useState('');

  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const createMutation = useMutation({
    mutationFn: () => usersApi.create({
      firstName:  form.firstName.trim(),
      lastName:   form.lastName.trim(),
      dailyWage:  parseFloat(form.dailyWage),
      phone:      form.phone.trim() || undefined,
      email:      `${form.firstName.toLowerCase()}.${form.lastName.toLowerCase()}@staff.local`,
      role:       'STAFF',
      password:   'Welcome@123',   // temporary — they reset on first login
    }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['users'] });
      onSuccess(res.data?.data || res.data);
      onClose();
    },
    onError: (err: any) =>
      setError(err.response?.data?.error || 'Failed to register staff'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.firstName.trim()) return setError('First name is required');
    if (!form.lastName.trim())  return setError('Last name is required');
    if (!form.dailyWage || isNaN(parseFloat(form.dailyWage)) || parseFloat(form.dailyWage) <= 0)
      return setError('Enter a valid daily wage');
    createMutation.mutate();
  };

  return (
    <>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 200, backdropFilter: 'blur(4px)' }}
      />

      {/* Modal */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 16 }}
        transition={{ type: 'spring', damping: 28, stiffness: 340 }}
        style={{
          position: 'fixed', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 201, width: '100%', maxWidth: 460,
          background: 'var(--bg-raised)',
          border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-xl)',
          boxShadow: 'var(--shadow-xl)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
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
            <UserPlus size={18} style={{ color: 'var(--accent-light)' }} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Register New Staff</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>They'll be ready for face scan immediately after</div>
          </div>
          <button onClick={onClose} className="btn btn-ghost btn-icon" style={{ marginLeft: 'auto' }}>
            <X size={16} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

          {/* Name row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-group">
              <label className="input-label">
                <User size={11} style={{ display: 'inline', marginRight: 4 }} />
                First Name <span style={{ color: 'var(--error)' }}>*</span>
              </label>
              <input className="input" value={form.firstName} onChange={set('firstName')}
                placeholder="e.g. Ravi" autoFocus />
            </div>
            <div className="form-group">
              <label className="input-label">
                Last Name <span style={{ color: 'var(--error)' }}>*</span>
              </label>
              <input className="input" value={form.lastName} onChange={set('lastName')}
                placeholder="e.g. Kumar" />
            </div>
          </div>

          {/* Daily wage */}
          <div className="form-group">
            <label className="input-label">
              <IndianRupee size={11} style={{ display: 'inline', marginRight: 4 }} />
              Daily Wage (₹) <span style={{ color: 'var(--error)' }}>*</span>
            </label>
            <div style={{ position: 'relative' }}>
              <span style={{
                position: 'absolute', left: '0.75rem', top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)', fontSize: '0.875rem', fontWeight: 600,
              }}>₹</span>
              <input className="input" type="number" min="0" step="0.01"
                value={form.dailyWage} onChange={set('dailyWage')}
                placeholder="500" style={{ paddingLeft: '1.75rem' }} />
            </div>
            {form.dailyWage && !isNaN(parseFloat(form.dailyWage)) && (
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                ≈ ₹{(parseFloat(form.dailyWage) * 26).toLocaleString('en-IN')} / month (26 working days)
              </div>
            )}
          </div>

          {/* Phone only - no email */}
          <div className="form-group">
            <label className="input-label">
              <Phone size={11} style={{ display: 'inline', marginRight: 4 }} />
              Phone Number <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span>
            </label>
            <input className="input" type="tel" value={form.phone} onChange={set('phone')}
              placeholder="+91 98765 43210" />
          </div>

          {/* Temp password note */}
          <div style={{
            padding: '0.625rem 0.875rem', borderRadius: 8,
            background: 'rgba(99,102,241,0.07)', border: '1px solid var(--accent-subtle)',
            fontSize: '0.75rem', color: 'var(--text-muted)',
            display: 'flex', alignItems: 'flex-start', gap: '0.5rem',
          }}>
            <span style={{ fontSize: '0.85rem' }}>🔑</span>
            <span>Temporary password: <strong style={{ color: 'var(--accent-light)' }}>Welcome@123</strong> — staff should change on first login.</span>
          </div>

          {/* Error */}
          {error && (
            <div style={{ padding: '0.625rem 0.875rem', borderRadius: 8, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: '#fca5a5', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <X size={13} /> {error}
            </div>
          )}

          {/* Actions */}
          <div style={{ display: 'flex', gap: '0.625rem', marginTop: '0.25rem' }}>
            <button type="button" className="btn btn-ghost" onClick={onClose} style={{ flex: 1 }}
              disabled={createMutation.isPending}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary-owner" style={{ flex: 2, justifyContent: 'center' }}
              disabled={createMutation.isPending}>
              {createMutation.isPending
                ? <><Loader2 size={15} className="animate-spin" /> Registering...</>
                : <><UserPlus size={15} /> Register &amp; Select</>}
            </button>
          </div>
        </form>
      </motion.div>
    </>
  );
}

type Filters = { status: string; from: string; to: string };

export default function AttendancePage() {
  const { user: ownerUser } = useAuthStore();
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const qc = useQueryClient();

  const [selectedStaff, setSelectedStaff] = useState<any>(null);
  const [isCameraOn, setIsCameraOn]       = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [verifyResult, setVerifyResult]   = useState<{ success: boolean; message: string; confidence?: number } | null>(null);
  const [searchQuery, setSearchQuery]     = useState('');
  const [staffDropdownOpen, setStaffDropdownOpen] = useState(false);
  const [activeTab, setActiveTab]         = useState<'mark' | 'dashboard'>('mark');
  const [filters, setFilters]             = useState<Filters>({
    status: '',
    from: new Date().toISOString().split('T')[0],
    to:   new Date().toISOString().split('T')[0],
  });

  const videoRef  = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // ── Queries ──────────────────────────────────────────────────
  const { data: staffData } = useQuery({
    queryKey: ['users', 'staff-list'],
    queryFn: () => usersApi.list({ limit: 200, isActive: true }).then((r) => r.data),
  });

  const { data: todayAttendance, refetch: refetchToday } = useQuery({
    queryKey: ['attendance', 'today', filters],
    queryFn: () => attendanceApi.list({ from: filters.from, to: filters.to, limit: 200 }).then((r) => r.data),
    refetchInterval: 20000,
  });

  const { data: heatmap } = useQuery({
    queryKey: ['attendance', 'heatmap', selectedStaff?.id],
    queryFn: () => attendanceApi.heatmap(selectedStaff.id).then((r) => r.data),
    enabled: !!selectedStaff?.id,
  });

  const { data: monthlySummary } = useQuery({
    queryKey: ['attendance', 'summary', selectedStaff?.id],
    queryFn: () => {
      const now = new Date();
      return attendanceApi.summary(selectedStaff.id, now.getMonth() + 1, now.getFullYear()).then((r) => r.data);
    },
    enabled: !!selectedStaff?.id,
  });

  // ── Mutations ─────────────────────────────────────────────────
  const faceVerifyMutation = useMutation({
    mutationFn: (data: { staffId: string; imageBase64: string }) => attendanceApi.faceVerify(data),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['attendance'] });
      const { confidence, isLate } = res.data;
      setVerifyResult({
        success: true,
        message: `Face verified ✓  Confidence: ${(confidence * 100).toFixed(1)}%${isLate ? '  ·  Marked LATE' : ''}`,
        confidence,
      });
      stopCamera();
      setCapturedImage(null);
      setTimeout(() => setVerifyResult(null), 6000);
    },
    onError: (err: any) =>
      setVerifyResult({ success: false, message: err.response?.data?.error || 'Verification failed. Please retake.' }),
  });

  // ── Camera helpers ────────────────────────────────────────────
  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsCameraOn(true);
      setCapturedImage(null);
      setVerifyResult(null);
    } catch {
      alert('Camera access denied or unavailable.');
    }
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setIsCameraOn(false);
  }, []);

  const captureFrame = useCallback(() => {
    const video  = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width  = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')!.drawImage(video, 0, 0);
    setCapturedImage(canvas.toDataURL('image/jpeg', 0.85));
    stopCamera();
  }, [stopCamera]);

  const handleMarkAttendance = () => {
    if (!selectedStaff) return alert('Select a staff member first');
    if (!capturedImage)  return alert('Capture face image first');
    faceVerifyMutation.mutate({ staffId: selectedStaff.id, imageBase64: capturedImage.split(',')[1] });
  };

  useEffect(() => () => stopCamera(), [stopCamera]);

  // ── Derived ───────────────────────────────────────────────────
  const filteredStaff = staffData?.data?.filter((s: any) =>
    `${s.firstName} ${s.lastName} ${s.employeeCode}`.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  const todayRecords = todayAttendance?.data || [];
  const statusCounts = {
    PRESENT: todayRecords.filter((r: any) => r.status === 'PRESENT').length,
    ABSENT:  (staffData?.data?.length || 0) - todayRecords.length,
    LEAVE:   todayRecords.filter((r: any) => r.status === 'LEAVE').length,
  };

  const isProcessing = faceVerifyMutation.isPending;

  const STATUS_COLOR: Record<string, string> = {
    PRESENT: '#4ADE80', ABSENT: '#FCA5A5', LEAVE: '#C084FC', HALF_DAY: '#60A5FA',
  };

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <ScanFace size={26} style={{ color: 'var(--accent)' }} />
              Face Attendance
            </h1>
            <p style={{ marginTop: '0.3rem', fontSize: '0.825rem', color: 'var(--text-muted)' }}>
              Attendance is recorded exclusively via facial recognition
            </p>
          </div>

          {/* Tab switcher */}
          <div style={{ display: 'flex', background: 'var(--bg-overlay)', border: '1px solid var(--border)', borderRadius: 8, padding: '0.25rem', gap: '0.25rem' }}>
            {[{ key: 'mark', label: '📷 Mark' }, { key: 'dashboard', label: '📊 Records' }].map(({ key, label }) => (
              <button key={key} onClick={() => setActiveTab(key as any)}
                className={activeTab === key ? 'btn btn-primary-owner btn-sm' : 'btn btn-ghost btn-sm'}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="page-body">

        {/* ── MARK TAB ─────────────────────────────────── */}
        {activeTab === 'mark' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '1.25rem' }}>

            {/* Left: staff picker + summary */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

              {/* Today summary chips */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem' }}>
                {Object.entries(statusCounts).map(([status, count]) => (
                  <div key={status} style={{
                    padding: '0.75rem 0.5rem', borderRadius: 10, textAlign: 'center',
                    background: `${STATUS_COLOR[status]}10`,
                    border: `1px solid ${STATUS_COLOR[status]}25`,
                  }}>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, fontFamily: 'Plus Jakarta Sans', color: STATUS_COLOR[status] }}>{count as number}</div>
                    <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginTop: '0.2rem' }}>{status}</div>
                  </div>
                ))}
              </div>

              {/* Staff picker */}
              <div className="glass" style={{ padding: '1.125rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                  <h3 style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Select Staff Member
                  </h3>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => { setStaffDropdownOpen(false); setShowRegisterModal(true); }}
                    style={{ fontSize: '0.72rem', gap: '0.35rem', padding: '0.3rem 0.625rem', color: 'var(--accent-light)', border: '1px solid var(--accent-subtle)' }}
                  >
                    <UserPlus size={13} /> New Staff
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
                          <div style={{ width: 26, height: 26, borderRadius: '50%', background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.62rem', fontWeight: 700, color: '#fff' }}>
                            {selectedStaff.firstName?.[0]}{selectedStaff.lastName?.[0]}
                          </div>
                          {selectedStaff.firstName} {selectedStaff.lastName}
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
                            <input className="input" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                              placeholder="Search staff..." style={{ paddingLeft: '1.875rem', fontSize: '0.8rem' }} autoFocus />
                          </div>
                        </div>
                        <div style={{ overflowY: 'auto', flex: 1 }}>
                          {filteredStaff.map((s: any) => {
                            const rec = todayRecords.find((a: any) => a.staffId === s.id);
                            const alreadyMarked = !!rec;
                            return (
                              <button key={s.id}
                                onClick={() => { setSelectedStaff(s); setStaffDropdownOpen(false); setSearchQuery(''); }}
                                style={{ width: '100%', padding: '0.625rem 0.875rem', display: 'flex', alignItems: 'center', gap: '0.625rem',
                                  cursor: 'pointer', background: selectedStaff?.id === s.id ? 'var(--accent-subtle)' : 'transparent',
                                  border: 'none', color: 'var(--text-primary)', textAlign: 'left' }}>
                                <div style={{ width: 30, height: 30, borderRadius: '50%', flexShrink: 0, background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.62rem', fontWeight: 700, color: '#fff' }}>
                                  {s.firstName?.[0]}{s.lastName?.[0]}
                                </div>
                                <div style={{ flex: 1 }}>
                                  <div style={{ fontSize: '0.85rem', fontWeight: 500 }}>{s.firstName} {s.lastName}</div>
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{s.designation || 'Staff'} · {s.department?.name || 'No dept'}</div>
                                </div>
                                {alreadyMarked && (
                                  <span style={{ fontSize: '0.62rem', padding: '0.12rem 0.45rem', borderRadius: 99,
                                    background: `${STATUS_COLOR[rec?.status]}12`, color: STATUS_COLOR[rec?.status],
                                    border: `1px solid ${STATUS_COLOR[rec?.status]}28`, fontWeight: 700 }}>
                                    {rec?.status}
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
              </div>

              {/* Monthly summary */}
              {selectedStaff && monthlySummary && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="glass" style={{ padding: '1rem' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    {selectedStaff.firstName}'s Summary · {new Date().toLocaleDateString('en-IN', { month: 'long' })}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                    {[
                      { label: 'Present', value: monthlySummary.present, color: '#4ADE80' },
                      { label: 'Late',    value: monthlySummary.late,    color: '#FCD34D' },
                      { label: 'Absent',  value: monthlySummary.absent,  color: '#FCA5A5' },
                    ].map(({ label, value, color }) => (
                      <div key={label} style={{ textAlign: 'center', padding: '0.625rem 0.5rem', borderRadius: 8, background: `${color}0d`, border: `1px solid ${color}20` }}>
                        <div style={{ fontSize: '1.375rem', fontWeight: 800, fontFamily: 'Plus Jakarta Sans', color }}>{value}</div>
                        <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>{label}</div>
                      </div>
                    ))}
                  </div>
                  {typeof monthlySummary.salaryDeduction === 'number' && monthlySummary.salaryDeduction > 0 && (
                    <div style={{ marginTop: '0.75rem', padding: '0.5rem 0.75rem', borderRadius: 8, background: 'rgba(252,165,165,0.07)', fontSize: '0.8rem', color: '#FCA5A5', textAlign: 'center', border: '1px solid rgba(252,165,165,0.15)' }}>
                      Salary deduction: ₹{monthlySummary.salaryDeduction?.toLocaleString('en-IN')}
                    </div>
                  )}
                </motion.div>
              )}
            </div>

            {/* Right: Face scan panel */}
            <div className="glass" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--accent-subtle)', border: '1px solid var(--accent-glow)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <ScanFace size={18} style={{ color: 'var(--accent-light)' }} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Facial Recognition</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>DeepFace · Liveness detection · Facenet512</div>
                </div>
                {isCameraOn && (
                  <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.7rem', color: '#4ADE80', background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.2)', padding: '0.2rem 0.6rem', borderRadius: 99 }}>
                    <span className="presence-dot online" style={{ width: 6, height: 6 }} />
                    Live
                  </span>
                )}
              </div>

              {/* Camera viewport */}
              <div style={{
                width: '100%', aspectRatio: '4/3', borderRadius: 12, overflow: 'hidden',
                background: 'var(--bg-base)', border: '1px solid var(--border)',
                position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                {capturedImage ? (
                  <img src={capturedImage} alt="captured face" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : isCameraOn ? (
                  <video ref={videoRef} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} muted playsInline />
                ) : (
                  <div style={{ textAlign: 'center', color: 'var(--text-disabled)' }}>
                    <Camera size={48} style={{ margin: '0 auto 0.75rem', display: 'block', opacity: 0.3 }} />
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>Camera is off</p>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-disabled)', marginTop: '0.25rem' }}>Click Start Camera below</p>
                  </div>
                )}

                {/* Scanning overlay when camera active */}
                {isCameraOn && (
                  <>
                    {/* Face guide oval */}
                    <div style={{
                      position: 'absolute', top: '50%', left: '50%',
                      transform: 'translate(-50%, -55%)',
                      width: '48%', height: '62%',
                      border: '2px solid rgba(99,102,241,0.6)',
                      borderRadius: '50%', pointerEvents: 'none',
                    }} />
                    {/* Scanning line */}
                    <motion.div
                      animate={{ top: ['28%', '68%', '28%'] }}
                      transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                      style={{
                        position: 'absolute', left: '26%', right: '26%',
                        height: 2, background: 'linear-gradient(90deg, transparent, rgba(99,102,241,0.8), transparent)',
                        pointerEvents: 'none', borderRadius: 99,
                      }}
                    />
                    {/* Status badge */}
                    <div style={{
                      position: 'absolute', bottom: 12, left: '50%', transform: 'translateX(-50%)',
                      fontSize: '0.7rem', background: 'rgba(0,0,0,0.7)', padding: '0.25rem 0.75rem',
                      borderRadius: 99, color: 'var(--accent-light)', display: 'flex', alignItems: 'center', gap: '0.35rem',
                      backdropFilter: 'blur(8px)', border: '1px solid var(--accent-subtle)',
                    }}>
                      <span className="presence-dot online" style={{ width: 5, height: 5 }} />
                      Liveness detection active
                    </div>
                  </>
                )}

                {/* Captured overlay */}
                {capturedImage && (
                  <div style={{
                    position: 'absolute', top: 10, right: 10,
                    background: 'rgba(34,197,94,0.9)', borderRadius: 6, padding: '0.25rem 0.6rem',
                    fontSize: '0.7rem', fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: '0.3rem',
                  }}>
                    <CheckCircle size={11} /> Photo ready
                  </div>
                )}

                <canvas ref={canvasRef} style={{ display: 'none' }} />
              </div>

              {/* Camera controls */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.625rem' }}>
                {!capturedImage ? (
                  <>
                    <button className={`btn ${isCameraOn ? 'btn-danger' : 'btn-ghost'}`}
                      onClick={isCameraOn ? stopCamera : startCamera}>
                      {isCameraOn ? <><X size={14} /> Stop</> : <><Camera size={14} /> Start Camera</>}
                    </button>
                    <button className="btn btn-ghost" onClick={captureFrame} disabled={!isCameraOn}>
                      📸 Capture
                    </button>
                  </>
                ) : (
                  <>
                    <button className="btn btn-ghost" onClick={() => { setCapturedImage(null); startCamera(); }}>
                      <RefreshCw size={14} /> Retake
                    </button>
                    <button className="btn btn-ghost" onClick={() => setCapturedImage(null)}>
                      <X size={14} /> Clear
                    </button>
                  </>
                )}
              </div>

              {/* Result banner */}
              <AnimatePresence>
                {verifyResult && (
                  <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                    style={{
                      padding: '0.75rem 1rem', borderRadius: 8,
                      background: verifyResult.success ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)',
                      border: `1px solid ${verifyResult.success ? 'rgba(34,197,94,0.25)' : 'rgba(239,68,68,0.25)'}`,
                      color: verifyResult.success ? '#4ADE80' : '#FCA5A5',
                      fontSize: '0.83rem', display: 'flex', alignItems: 'center', gap: '0.5rem',
                    }}>
                    {verifyResult.success ? <CheckCircle size={15} /> : <X size={15} />}
                    <span style={{ flex: 1 }}>{verifyResult.message}</span>
                    {verifyResult.confidence !== undefined && (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.2rem', flexShrink: 0 }}>
                        <span style={{ fontSize: '0.65rem', opacity: 0.7 }}>{(verifyResult.confidence * 100).toFixed(1)}%</span>
                        <div style={{ height: 3, width: 56, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${verifyResult.confidence * 100}%`, background: verifyResult.confidence > 0.85 ? '#4ADE80' : '#FCD34D', borderRadius: 99 }} />
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Mark button */}
              <button className="btn btn-primary-owner"
                onClick={handleMarkAttendance}
                disabled={isProcessing || !selectedStaff || !capturedImage}
                style={{ width: '100%', justifyContent: 'center', padding: '0.75rem', fontSize: '0.9rem' }}>
                {isProcessing
                  ? <><Loader2 size={16} className="animate-spin" /> Verifying face...</>
                  : <><ScanFace size={16} /> Mark Attendance</>
                }
              </button>

              {!selectedStaff && (
                <p style={{ fontSize: '0.75rem', color: 'var(--text-disabled)', textAlign: 'center', marginTop: '-0.5rem' }}>
                  ← Select a staff member first
                </p>
              )}
            </div>
          </div>
        )}

        {/* ── RECORDS TAB ──────────────────────────────── */}
        {activeTab === 'dashboard' && (
          <div>
            {/* Filters */}
            <div className="glass" style={{ padding: '1rem', marginBottom: '1.25rem', display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <Filter size={14} style={{ color: 'var(--text-muted)' }} />
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <label className="input-label" style={{ margin: 0, whiteSpace: 'nowrap' }}>From</label>
                <input className="input" type="date" value={filters.from} onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))} style={{ width: 150 }} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <label className="input-label" style={{ margin: 0, whiteSpace: 'nowrap' }}>To</label>
                <input className="input" type="date" value={filters.to} onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))} style={{ width: 150 }} />
              </div>
              <select className="input" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))} style={{ width: 140 }}>
                <option value="">All Status</option>
                {['PRESENT', 'ABSENT', 'LEAVE', 'HALF_DAY'].map((s) => <option key={s}>{s}</option>)}
              </select>
              <button className="btn btn-primary-owner btn-sm" onClick={() => refetchToday()}>Apply</button>
            </div>

            {/* Heatmap */}
            {selectedStaff && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass" style={{ padding: '1.25rem', marginBottom: '1.25rem' }}>
                <h3 style={{ fontSize: '0.875rem', marginBottom: '1rem' }}>{selectedStaff.firstName} {selectedStaff.lastName} — Past Year</h3>
                <CalendarHeatmap
                  startDate={new Date(new Date().setFullYear(new Date().getFullYear() - 1))}
                  endDate={new Date()}
                  values={heatmap || []}
                  classForValue={(v: any) => v ? `color-scale-${Math.min(v.value, 4)}` : 'color-scale-0'}
                  tooltipDataAttrs={(v: any) => v?.date ? { title: `${v.date}: ${v.status || ''}` } : {}}
                />
                <div style={{ display: 'flex', gap: '1.25rem', marginTop: '0.75rem', fontSize: '0.7rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                  {[['Absent', 'var(--bg-subtle)'], ['Late', 'rgba(99,102,241,0.35)'], ['Present', 'var(--accent)']].map(([l, c]) => (
                    <div key={l} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <div style={{ width: 10, height: 10, borderRadius: 2, background: c }} />{l}
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {/* Records table */}
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Staff</th>
                    <th>Date</th>
                    <th>Check In</th>
                    <th>Check Out</th>
                    <th>Confidence</th>
                    <th>Status</th>
                    <th>Late Alert</th>
                  </tr>
                </thead>
                <tbody>
                  {todayRecords.length === 0
                    ? <tr><td colSpan={7} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-disabled)' }}>No records for selected range</td></tr>
                    : todayRecords.map((r: any) => (
                        <tr key={r.id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.62rem', flexShrink: 0, color: '#fff' }}>
                                {r.staff?.firstName?.[0]}{r.staff?.lastName?.[0]}
                              </div>
                              {r.staff?.firstName} {r.staff?.lastName}
                            </div>
                          </td>
                          <td>{new Date(r.date).toLocaleDateString('en-IN')}</td>
                          <td style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}>{r.checkIn ? new Date(r.checkIn).toLocaleTimeString() : '—'}</td>
                          <td style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}>{r.checkOut ? new Date(r.checkOut).toLocaleTimeString() : '—'}</td>
                          <td>
                            {r.confidence
                              ? <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                  <div style={{ height: 4, width: 48, borderRadius: 99, background: 'var(--bg-subtle)', overflow: 'hidden' }}>
                                    <div style={{ height: '100%', width: `${r.confidence * 100}%`, background: r.confidence > 0.85 ? '#4ADE80' : '#FCD34D', borderRadius: 99 }} />
                                  </div>
                                  <span style={{ fontSize: '0.75rem' }}>{(r.confidence * 100).toFixed(0)}%</span>
                                </div>
                              : <span style={{ color: 'var(--text-disabled)' }}>—</span>
                            }
                          </td>
                          <td>
                            <span style={{ fontSize: '0.68rem', padding: '0.15rem 0.5rem', borderRadius: 99,
                              background: `${STATUS_COLOR[r.status] || 'var(--accent)'}12`,
                              color: STATUS_COLOR[r.status] || 'var(--accent-light)',
                              border: `1px solid ${STATUS_COLOR[r.status] || 'var(--accent)'}25`,
                              fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em',
                            }}>
                              {r.status}
                            </span>
                          </td>
                          <td>
                            {r.lateAlertSent
                              ? <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', color: '#FCD34D' }}>
                                  <Bell size={11} /> Sent
                                </span>
                              : <span style={{ color: 'var(--text-disabled)', fontSize: '0.72rem' }}>—</span>
                            }
                          </td>
                        </tr>
                      ))
                  }
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ── Register Staff Modal ─────────────────────── */}
      <AnimatePresence>
        {showRegisterModal && (
          <RegisterStaffModal
            onClose={() => setShowRegisterModal(false)}
            onSuccess={(newStaff) => {
              setSelectedStaff(newStaff);
              setShowRegisterModal(false);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
