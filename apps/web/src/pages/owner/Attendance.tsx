import { useState, useRef, useCallback, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import CalendarHeatmap from 'react-calendar-heatmap';
import 'react-calendar-heatmap/dist/styles.css';
import {
  Camera, Fingerprint, CheckCircle, X, Loader2, ChevronDown,
  Search, Shield, Wifi, WifiOff, Clock, Bell, Filter,
} from 'lucide-react';
import { attendanceApi, usersApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import api from '@/lib/api';

type Method = 'FACE' | 'BIOMETRIC' | 'WEBAUTHN' | 'MANUAL';

// ── WebAuthn helper ───────────────────────────────────────────
async function doWebAuthn(staffId: string): Promise<{ verified: boolean; credentialId: string }> {
  if (!window.PublicKeyCredential) throw new Error('WebAuthn not supported on this device');
  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const credential = await navigator.credentials.get({
    publicKey: {
      challenge,
      timeout: 30000,
      userVerification: 'required',
      rpId: window.location.hostname,
    },
  }) as PublicKeyCredential;
  const response = credential.response as AuthenticatorAssertionResponse;
  return { verified: true, credentialId: credential.id };
}

// ── ZKTeco device status card ─────────────────────────────────
function BiometricDeviceStatus() {
  const { data: status } = useQuery({
    queryKey: ['biometric-device-status'],
    queryFn: () => api.get('/attendance/device-status').then((r) => r.data).catch(() => ({ connected: false, deviceSN: '', lastSync: null, pendingRecords: 0 })),
    refetchInterval: 15000,
  });

  const isConnected = status?.connected;
  return (
    <div className="glass-owner" style={{ padding: '1rem 1.25rem', borderColor: isConnected ? 'rgba(74,222,128,0.3)' : 'rgba(252,165,165,0.25)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '0.5rem' }}>
        {isConnected ? <Wifi size={16} color="#4ADE80" /> : <WifiOff size={16} color="#FCA5A5" />}
        <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>ZKTeco / Suprema Device</span>
        <span style={{ marginLeft: 'auto', fontSize: '0.7rem', padding: '0.15rem 0.5rem', borderRadius: 99,
          background: isConnected ? 'rgba(74,222,128,0.12)' : 'rgba(252,165,165,0.1)',
          color: isConnected ? '#4ADE80' : '#FCA5A5',
          border: `1px solid ${isConnected ? 'rgba(74,222,128,0.25)' : 'rgba(252,165,165,0.2)'}`,
        }}>
          {isConnected ? 'CONNECTED' : 'OFFLINE'}
        </span>
      </div>
      {isConnected && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.375rem' }}>
          {[
            { label: 'Device SN', value: status?.deviceSN || '—' },
            { label: 'Pending Sync', value: `${status?.pendingRecords || 0} records` },
            { label: 'Last Sync', value: status?.lastSync ? new Date(status.lastSync).toLocaleTimeString() : '—' },
            { label: 'IP Bridge', value: status?.host || import.meta.env.VITE_ZKTECO_HOST || '192.168.1.201' },
          ].map(({ label, value }) => (
            <div key={label}>
              <div style={{ fontSize: '0.65rem', opacity: 0.45, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</div>
              <div style={{ fontSize: '0.8rem', fontFamily: 'monospace' }}>{value}</div>
            </div>
          ))}
        </div>
      )}
      {!isConnected && (
        <p style={{ fontSize: '0.78rem', opacity: 0.5 }}>
          Configure TCP-IP bridge at <code style={{ background: 'rgba(255,255,255,0.08)', padding: '0 4px', borderRadius: 4 }}>
            {import.meta.env.VITE_ZKTECO_HOST || '192.168.1.201'}:4370
          </code>
        </p>
      )}
    </div>
  );
}

// ── Attendance filters ────────────────────────────────────────
type Filters = { department: string; status: string; method: string; from: string; to: string };

export default function AttendancePage() {
  const { user: ownerUser } = useAuthStore();
  const qc = useQueryClient();

  // State
  const [selectedStaff, setSelectedStaff] = useState<any>(null);
  const [markMethod, setMarkMethod] = useState<Method>('FACE');
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<{ success: boolean; message: string; confidence?: number } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [staffDropdownOpen, setStaffDropdownOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'mark' | 'dashboard'>('mark');
  const [filters, setFilters] = useState<Filters>({ department: '', status: '', method: '', from: new Date().toISOString().split('T')[0], to: new Date().toISOString().split('T')[0] });

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Queries
  const { data: staffData } = useQuery({
    queryKey: ['users', 'staff-list'],
    queryFn: () => usersApi.list({ limit: 200, isActive: true }).then((r) => r.data),
  });

  const { data: todayAttendance, refetch: refetchToday } = useQuery({
    queryKey: ['attendance', 'today'],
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

  // Mutations
  const markMutation = useMutation({
    mutationFn: (data: any) => attendanceApi.mark(data),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['attendance'] });
      const lateMsg = res.data?.isLate ? ' ⚠ Marked as LATE — staff notified via push.' : '';
      setVerifyResult({ success: true, message: `Attendance marked! ${lateMsg}` });
      stopCamera();
      setCapturedImage(null);
      setTimeout(() => setVerifyResult(null), 5000);
    },
    onError: (err: any) => setVerifyResult({ success: false, message: err.response?.data?.error || 'Failed' }),
  });

  const faceVerifyMutation = useMutation({
    mutationFn: (data: { staffId: string; imageBase64: string }) => attendanceApi.faceVerify(data),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['attendance'] });
      const { confidence, isLate } = res.data;
      setVerifyResult({
        success: true,
        message: `Face verified ✓ Confidence: ${(confidence * 100).toFixed(1)}%${isLate ? ' · Marked LATE' : ''}`,
        confidence,
      });
      stopCamera();
      setCapturedImage(null);
      setTimeout(() => setVerifyResult(null), 6000);
    },
    onError: (err: any) => setVerifyResult({ success: false, message: err.response?.data?.error || 'Verification failed. Liveness check may have failed.' }),
  });

  // Camera
  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      setIsCameraOn(true);
      setCapturedImage(null);
      setVerifyResult(null);
    } catch { alert('Camera access denied or unavailable.'); }
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setIsCameraOn(false);
  }, []);

  const captureFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')!.drawImage(video, 0, 0);
    setCapturedImage(canvas.toDataURL('image/jpeg', 0.85));
    stopCamera();
  }, [stopCamera]);

  const handleMarkAttendance = async () => {
    if (!selectedStaff) return alert('Select a staff member first');
    if (markMethod === 'FACE') {
      if (!capturedImage) return alert('Capture face image first');
      faceVerifyMutation.mutate({ staffId: selectedStaff.id, imageBase64: capturedImage.split(',')[1] });
    } else if (markMethod === 'WEBAUTHN') {
      try {
        const result = await doWebAuthn(selectedStaff.id);
        if (result.verified) markMutation.mutate({ staffId: selectedStaff.id, method: 'WEBAUTHN', credentialId: result.credentialId });
      } catch (err: any) { setVerifyResult({ success: false, message: err.message }); }
    } else if (markMethod === 'BIOMETRIC') {
      markMutation.mutate({ staffId: selectedStaff.id, method: 'BIOMETRIC' });
    } else {
      markMutation.mutate({ staffId: selectedStaff.id, method: 'MANUAL' });
    }
  };

  useEffect(() => () => stopCamera(), [stopCamera]);

  const filteredStaff = staffData?.data?.filter((s: any) =>
    `${s.firstName} ${s.lastName} ${s.employeeCode}`.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  const todayRecords = todayAttendance?.data || [];
  const statusCounts = {
    PRESENT: todayRecords.filter((r: any) => r.status === 'PRESENT').length,
    LATE: todayRecords.filter((r: any) => r.status === 'LATE').length,
    ABSENT: (staffData?.data?.length || 0) - todayRecords.length,
    LEAVE: todayRecords.filter((r: any) => r.status === 'LEAVE').length,
  };

  const isProcessing = markMutation.isPending || faceVerifyMutation.isPending;

  const STATUS_COLOR: Record<string, string> = {
    PRESENT: '#4ADE80', LATE: '#FCD34D', ABSENT: '#FCA5A5', LEAVE: '#C084FC', HALF_DAY: '#60A5FA',
  };

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1>Biometric Attendance</h1>
            <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>
              Owner-only gate · Face / Biometric / WebAuthn / Manual
            </p>
          </div>
          {/* Tab switcher */}
          <div style={{ display: 'flex', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, padding: '0.25rem', gap: '0.25rem' }}>
            {[{ key: 'mark', label: '✋ Mark' }, { key: 'dashboard', label: '📊 Dashboard' }].map(({ key, label }) => (
              <button key={key} onClick={() => setActiveTab(key as any)}
                className={activeTab === key ? 'btn btn-primary-owner btn-sm' : 'btn btn-ghost btn-sm'}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="page-body">

        {/* ── MARK TAB ────────────────────────────────── */}
        {activeTab === 'mark' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '1.25rem' }}>

            {/* Left: Controls */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>

              {/* Today summary chips */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem' }}>
                {Object.entries(statusCounts).map(([status, count]) => (
                  <div key={status} style={{
                    padding: '0.625rem 0.5rem', borderRadius: 10, textAlign: 'center',
                    background: `${STATUS_COLOR[status]}12`,
                    border: `1px solid ${STATUS_COLOR[status]}30`,
                  }}>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, fontFamily: 'Outfit', color: STATUS_COLOR[status] }}>{count as number}</div>
                    <div style={{ fontSize: '0.65rem', opacity: 0.6, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{status}</div>
                  </div>
                ))}
              </div>

              {/* ZKTeco status */}
              <BiometricDeviceStatus />

              {/* Staff picker */}
              <div className="glass-owner" style={{ padding: '1.125rem' }}>
                <h3 style={{ fontSize: '0.875rem', marginBottom: '0.75rem', opacity: 0.8 }}>Select Staff Member</h3>
                <div style={{ position: 'relative' }}>
                  <button onClick={() => setStaffDropdownOpen(!staffDropdownOpen)}
                    style={{
                      width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '0.625rem 0.875rem', borderRadius: 8, cursor: 'pointer',
                      background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff', fontSize: '0.875rem',
                    }}>
                    {selectedStaff
                      ? <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <div style={{ width: 24, height: 24, borderRadius: '50%', background: 'linear-gradient(135deg,#5C6BC0,#1A237E)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.6rem', fontWeight: 700 }}>
                            {selectedStaff.firstName?.[0]}{selectedStaff.lastName?.[0]}
                          </div>
                          {selectedStaff.firstName} {selectedStaff.lastName}
                        </span>
                      : <span style={{ opacity: 0.4 }}>Choose staff member...</span>
                    }
                    <ChevronDown size={14} style={{ opacity: 0.5 }} />
                  </button>

                  <AnimatePresence>
                    {staffDropdownOpen && (
                      <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 60,
                          background: 'rgba(8,16,64,0.98)', border: '1px solid rgba(92,107,192,0.3)', borderRadius: 10,
                          boxShadow: '0 16px 48px rgba(0,0,0,0.5)', overflow: 'hidden', maxHeight: 280, display: 'flex', flexDirection: 'column',
                        }}>
                        <div style={{ padding: '0.5rem', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                          <div style={{ position: 'relative' }}>
                            <Search size={13} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
                            <input className="input" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                              placeholder="Search staff..." style={{ paddingLeft: '1.875rem', fontSize: '0.8rem' }} autoFocus />
                          </div>
                        </div>
                        <div style={{ overflowY: 'auto', flex: 1 }}>
                          {filteredStaff.map((s: any) => {
                            const alreadyMarked = todayRecords.some((a: any) => a.staffId === s.id);
                            const rec = todayRecords.find((a: any) => a.staffId === s.id);
                            return (
                              <button key={s.id} onClick={() => { setSelectedStaff(s); setStaffDropdownOpen(false); setSearchQuery(''); }}
                                style={{ width: '100%', padding: '0.625rem 0.875rem', display: 'flex', alignItems: 'center', gap: '0.625rem',
                                  cursor: 'pointer', background: selectedStaff?.id === s.id ? 'rgba(92,107,192,0.15)' : 'transparent',
                                  border: 'none', color: '#fff', textAlign: 'left' }}>
                                <div style={{ width: 28, height: 28, borderRadius: '50%', flexShrink: 0, background: 'linear-gradient(135deg,#5C6BC0,#1A237E)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.6rem', fontWeight: 700 }}>
                                  {s.firstName?.[0]}{s.lastName?.[0]}
                                </div>
                                <div style={{ flex: 1 }}>
                                  <div style={{ fontSize: '0.85rem', fontWeight: 500 }}>{s.firstName} {s.lastName}</div>
                                  <div style={{ fontSize: '0.7rem', opacity: 0.4 }}>{s.designation || 'Staff'} · {s.department?.name || 'No dept'}</div>
                                </div>
                                {alreadyMarked && (
                                  <span style={{ fontSize: '0.65rem', padding: '0.1rem 0.45rem', borderRadius: 99, background: `${STATUS_COLOR[rec?.status]}15`, color: STATUS_COLOR[rec?.status], border: `1px solid ${STATUS_COLOR[rec?.status]}30` }}>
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

              {/* Monthly summary (if staff selected) */}
              {selectedStaff && monthlySummary && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass-owner" style={{ padding: '1rem' }}>
                  <div style={{ fontSize: '0.8rem', opacity: 0.6, marginBottom: '0.625rem' }}>
                    {selectedStaff.firstName}'s Summary · {new Date().toLocaleDateString('en-IN', { month: 'long' })}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                    {[
                      { label: 'Present', value: monthlySummary.present, color: '#4ADE80' },
                      { label: 'Late', value: monthlySummary.late, color: '#FCD34D' },
                      { label: 'Absent', value: monthlySummary.absent, color: '#FCA5A5' },
                    ].map(({ label, value, color }) => (
                      <div key={label} style={{ textAlign: 'center', padding: '0.5rem', borderRadius: 8, background: `${color}10`, border: `1px solid ${color}20` }}>
                        <div style={{ fontSize: '1.25rem', fontWeight: 800, fontFamily: 'Outfit', color }}>{value}</div>
                        <div style={{ fontSize: '0.65rem', opacity: 0.5 }}>{label}</div>
                      </div>
                    ))}
                  </div>
                  {typeof monthlySummary.salaryDeduction === 'number' && (
                    <div style={{ marginTop: '0.625rem', padding: '0.5rem 0.75rem', borderRadius: 8, background: 'rgba(252,165,165,0.08)', fontSize: '0.8rem', color: '#FCA5A5', textAlign: 'center' }}>
                      Salary deduction: ₹{monthlySummary.salaryDeduction?.toLocaleString('en-IN')}
                    </div>
                  )}
                </motion.div>
              )}
            </div>

            {/* Right: Camera + method */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>

              {/* Method selector */}
              <div className="glass-owner" style={{ padding: '1.125rem' }}>
                <h3 style={{ fontSize: '0.875rem', marginBottom: '0.75rem', opacity: 0.8 }}>Attendance Method</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem' }}>
                  {([
                    { key: 'FACE', icon: Camera, label: 'Face Scan', desc: 'DeepFace + liveness' },
                    { key: 'BIOMETRIC', icon: Fingerprint, label: 'Biometric', desc: 'ZKTeco device' },
                    { key: 'WEBAUTHN', icon: Shield, label: 'WebAuthn', desc: 'Browser native' },
                    { key: 'MANUAL', icon: CheckCircle, label: 'Manual', desc: 'Override' },
                  ] as const).map(({ key, icon: Icon, label, desc }) => (
                    <button key={key} onClick={() => { setMarkMethod(key as Method); stopCamera(); setCapturedImage(null); }}
                      style={{
                        padding: '0.75rem 0.375rem', borderRadius: 8, cursor: 'pointer',
                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem',
                        border: `1px solid ${markMethod === key ? 'rgba(92,107,192,0.5)' : 'rgba(255,255,255,0.08)'}`,
                        background: markMethod === key ? 'rgba(92,107,192,0.15)' : 'rgba(255,255,255,0.03)',
                        transition: 'all 0.2s',
                      }}>
                      <Icon size={18} color={markMethod === key ? '#5C6BC0' : 'rgba(255,255,255,0.4)'} />
                      <span style={{ fontSize: '0.72rem', fontWeight: 600, color: markMethod === key ? '#9FA8DA' : 'rgba(255,255,255,0.45)' }}>{label}</span>
                      <span style={{ fontSize: '0.6rem', opacity: 0.4, textAlign: 'center', lineHeight: 1.3 }}>{desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Camera panel */}
              <div className="glass-owner" style={{ padding: '1.125rem' }}>
                {markMethod === 'FACE' && (
                  <>
                    <div style={{
                      width: '100%', aspectRatio: '4/3', borderRadius: 10, overflow: 'hidden',
                      background: 'rgba(0,0,0,0.45)', border: '1px solid rgba(92,107,192,0.2)',
                      marginBottom: '0.875rem', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {capturedImage
                        ? <img src={capturedImage} alt="captured" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        : isCameraOn
                          ? <video ref={videoRef} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} muted playsInline />
                          : <div style={{ textAlign: 'center', opacity: 0.3 }}>
                              <Camera size={44} style={{ margin: '0 auto 0.5rem', display: 'block' }} />
                              <p style={{ fontSize: '0.8rem' }}>Click Start Camera</p>
                              <p style={{ fontSize: '0.7rem', marginTop: '0.25rem' }}>DeepFace liveness check: blink detection</p>
                            </div>
                      }
                      {isCameraOn && (
                        <>
                          {/* Scanning overlay */}
                          <div style={{ position: 'absolute', inset: 12, border: '2px solid rgba(92,107,192,0.7)', borderRadius: 8, pointerEvents: 'none' }} />
                          <div style={{ position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)', fontSize: '0.7rem', background: 'rgba(0,0,0,0.6)', padding: '0.2rem 0.6rem', borderRadius: 99, color: '#9FA8DA', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                            <span className="presence-dot online" style={{ width: 6, height: 6 }} /> Liveness detection active
                          </div>
                          {/* Corner markers */}
                          {[{ top: 20, left: 20 }, { top: 20, right: 20 }, { bottom: 20, left: 20 }, { bottom: 20, right: 20 }].map((pos, i) => (
                            <div key={i} style={{ position: 'absolute', ...pos, width: 18, height: 18,
                              borderTop: i < 2 ? '2px solid #5C6BC0' : 'none',
                              borderBottom: i >= 2 ? '2px solid #5C6BC0' : 'none',
                              borderLeft: [0, 2].includes(i) ? '2px solid #5C6BC0' : 'none',
                              borderRight: [1, 3].includes(i) ? '2px solid #5C6BC0' : 'none',
                            }} />
                          ))}
                        </>
                      )}
                      <canvas ref={canvasRef} style={{ display: 'none' }} />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.75rem' }}>
                      <button className="btn btn-ghost" onClick={isCameraOn ? stopCamera : startCamera} disabled={!!capturedImage}>
                        {isCameraOn ? <><X size={14} /> Stop</> : <><Camera size={14} /> Start Camera</>}
                      </button>
                      <button className="btn btn-ghost" onClick={captureFrame} disabled={!isCameraOn || !!capturedImage}>
                        📸 Capture
                      </button>
                    </div>
                    {capturedImage && (
                      <button className="btn btn-ghost btn-sm" style={{ width: '100%', marginBottom: '0.5rem' }} onClick={() => { setCapturedImage(null); startCamera(); }}>
                        🔄 Retake Photo
                      </button>
                    )}
                  </>
                )}

                {markMethod === 'BIOMETRIC' && (
                  <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
                    <div style={{ width: 72, height: 72, borderRadius: '50%', margin: '0 auto 1rem', background: 'rgba(92,107,192,0.15)', border: '1px solid rgba(92,107,192,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Fingerprint size={36} color="#5C6BC0" />
                    </div>
                    <p style={{ fontSize: '0.85rem', opacity: 0.7 }}>Place finger on ZKTeco / Suprema device.</p>
                    <p style={{ fontSize: '0.75rem', opacity: 0.4, marginTop: '0.375rem' }}>TCP-IP bridge will push record automatically, or click below to manually confirm device scan.</p>
                  </div>
                )}

                {markMethod === 'WEBAUTHN' && (
                  <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
                    <div style={{ width: 72, height: 72, borderRadius: '50%', margin: '0 auto 1rem', background: 'rgba(92,107,192,0.15)', border: '1px solid rgba(92,107,192,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Shield size={36} color="#5C6BC0" />
                    </div>
                    <p style={{ fontSize: '0.85rem', opacity: 0.7 }}>Browser native fingerprint / Face ID.</p>
                    <p style={{ fontSize: '0.75rem', opacity: 0.4, marginTop: '0.375rem' }}>Works on laptops with fingerprint readers and phones with biometric hardware. Falls back to PIN.</p>
                  </div>
                )}

                {markMethod === 'MANUAL' && (
                  <div style={{ textAlign: 'center', padding: '1rem 0' }}>
                    <p style={{ opacity: 0.6, fontSize: '0.875rem' }}>Manually override attendance for selected staff.</p>
                    <p style={{ opacity: 0.4, fontSize: '0.75rem', marginTop: '0.375rem' }}>This creates an audit trail with your ID as approver.</p>
                  </div>
                )}

                {/* Result */}
                <AnimatePresence>
                  {verifyResult && (
                    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                      style={{ padding: '0.625rem 0.875rem', borderRadius: 8, marginBottom: '0.75rem',
                        background: verifyResult.success ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
                        border: `1px solid ${verifyResult.success ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`,
                        color: verifyResult.success ? '#4ADE80' : '#FCA5A5', fontSize: '0.83rem',
                        display: 'flex', alignItems: 'center', gap: '0.5rem',
                      }}>
                      {verifyResult.success ? <CheckCircle size={15} /> : <X size={15} />}
                      <span>{verifyResult.message}</span>
                      {verifyResult.confidence !== undefined && (
                        <div style={{ marginLeft: 'auto', fontSize: '0.7rem', opacity: 0.7 }}>
                          <div style={{ height: 4, width: 60, borderRadius: 99, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${verifyResult.confidence * 100}%`, background: verifyResult.confidence > 0.85 ? '#4ADE80' : '#FCD34D', borderRadius: 99 }} />
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                <button className="btn btn-primary-owner" onClick={handleMarkAttendance}
                  disabled={isProcessing || !selectedStaff || (markMethod === 'FACE' && !capturedImage)}
                  style={{ width: '100%', justifyContent: 'center' }}>
                  {isProcessing
                    ? <><Loader2 size={16} className="animate-spin" /> Processing...</>
                    : <><CheckCircle size={16} /> Mark Attendance</>
                  }
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── DASHBOARD TAB ────────────────────────────── */}
        {activeTab === 'dashboard' && (
          <div>
            {/* Date filters */}
            <div className="glass-owner" style={{ padding: '1rem', marginBottom: '1.25rem', display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <Filter size={15} style={{ opacity: 0.5 }} />
              <div className="form-group" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '0.5rem', marginBottom: 0 }}>
                <label className="input-label" style={{ margin: 0, whiteSpace: 'nowrap' }}>From</label>
                <input className="input" type="date" value={filters.from} onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))} style={{ width: 150 }} />
              </div>
              <div className="form-group" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '0.5rem', marginBottom: 0 }}>
                <label className="input-label" style={{ margin: 0, whiteSpace: 'nowrap' }}>To</label>
                <input className="input" type="date" value={filters.to} onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))} style={{ width: 150 }} />
              </div>
              <select className="input" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))} style={{ width: 140 }}>
                <option value="">All Status</option>
                {['PRESENT', 'LATE', 'ABSENT', 'LEAVE', 'HALF_DAY'].map((s) => <option key={s}>{s}</option>)}
              </select>
              <select className="input" value={filters.method} onChange={(e) => setFilters((f) => ({ ...f, method: e.target.value }))} style={{ width: 140 }}>
                <option value="">All Methods</option>
                {['FACE', 'BIOMETRIC', 'WEBAUTHN', 'MANUAL'].map((m) => <option key={m}>{m}</option>)}
              </select>
              <button className="btn btn-primary-owner btn-sm" onClick={() => refetchToday()}>Apply</button>
            </div>

            {/* Heatmap for selected staff */}
            {selectedStaff && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass-owner" style={{ padding: '1.25rem', marginBottom: '1.25rem' }}>
                <h3 style={{ fontSize: '0.9rem', marginBottom: '1rem' }}>{selectedStaff.firstName} {selectedStaff.lastName} — Past Year</h3>
                <CalendarHeatmap
                  startDate={new Date(new Date().setFullYear(new Date().getFullYear() - 1))}
                  endDate={new Date()}
                  values={heatmap || []}
                  classForValue={(v: any) => v ? `color-scale-${Math.min(v.value, 4)}` : 'color-scale-0'}
                  tooltipDataAttrs={(v: any) => v?.date ? { title: `${v.date}: ${v.status || ''}` } : {}}
                />
                <div style={{ display: 'flex', gap: '1.25rem', marginTop: '0.625rem', fontSize: '0.7rem', opacity: 0.45, flexWrap: 'wrap' }}>
                  {[['Absent', '#15192b'], ['Leave', '#2d2a4d'], ['Late', '#3949AB'], ['Half', '#5C6BC0'], ['Present', '#7986CB']].map(([l, c]) => (
                    <div key={l} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <div style={{ width: 10, height: 10, borderRadius: 2, background: c }} />{l}
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {/* Attendance list */}
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Staff</th>
                    <th>Date</th>
                    <th>Check In</th>
                    <th>Check Out</th>
                    <th>Method</th>
                    <th>Confidence</th>
                    <th>Device ID</th>
                    <th>Status</th>
                    <th>Late Alert</th>
                  </tr>
                </thead>
                <tbody>
                  {todayRecords.length === 0
                    ? <tr><td colSpan={9} style={{ textAlign: 'center', padding: '3rem', opacity: 0.4 }}>No records for selected range</td></tr>
                    : todayRecords.map((r: any) => (
                        <tr key={r.id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg,#5C6BC0,#1A237E)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.65rem', flexShrink: 0 }}>
                                {r.staff?.firstName?.[0]}{r.staff?.lastName?.[0]}
                              </div>
                              {r.staff?.firstName} {r.staff?.lastName}
                            </div>
                          </td>
                          <td style={{ opacity: 0.7, fontSize: '0.82rem' }}>{new Date(r.date).toLocaleDateString('en-IN')}</td>
                          <td style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}>{r.checkIn ? new Date(r.checkIn).toLocaleTimeString() : '—'}</td>
                          <td style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}>{r.checkOut ? new Date(r.checkOut).toLocaleTimeString() : '—'}</td>
                          <td><span className="badge badge-blue" style={{ fontSize: '0.62rem' }}>{r.method}</span></td>
                          <td style={{ opacity: 0.7, fontSize: '0.82rem' }}>
                            {r.confidence ? `${(r.confidence * 100).toFixed(0)}%` : '—'}
                          </td>
                          <td style={{ opacity: 0.5, fontSize: '0.75rem', fontFamily: 'monospace' }}>{r.deviceId || '—'}</td>
                          <td>
                            <span style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem', borderRadius: 99,
                              background: `${STATUS_COLOR[r.status] || '#9FA8DA'}15`,
                              color: STATUS_COLOR[r.status] || '#9FA8DA',
                              border: `1px solid ${STATUS_COLOR[r.status] || '#9FA8DA'}30`,
                              fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em',
                            }}>
                              {r.status}
                            </span>
                          </td>
                          <td>
                            {r.lateAlertSent
                              ? <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', color: '#FCD34D' }}>
                                  <Bell size={11} /> Sent
                                </span>
                              : <span style={{ opacity: 0.3, fontSize: '0.72rem' }}>—</span>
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
    </div>
  );
}
