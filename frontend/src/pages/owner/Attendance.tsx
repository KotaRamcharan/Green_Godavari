import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft, ChevronRight, Search, UserPlus, CheckCheck,
  Edit3, Trash2, CheckCircle, X, Clock, CalendarDays,
  ClipboardCheck, History,
} from 'lucide-react';
import Choice from '@/components/ui/Choice';
import {
  attendanceApi, usersApi, formatCurrency, toLocalDateStr,
  ATTENDANCE_STATUS_COLOR, ATTENDANCE_STATUS_BG,
} from '@/lib';
import { AddStaffModal } from '@/features/staff';
import { WorkingDaysPortal, OwnerAttendanceModal } from '@/features/attendance';

type Tab = 'mark' | 'history' | 'working-days';
type HistoryView = 'summary' | 'logs';
type FilterStatus = 'ALL' | 'PRESENT' | 'HALF_DAY' | 'LEAVE' | 'ABSENT' | 'UNMARKED';

const QUICK_STATUSES = [
  { key: 'PRESENT', short: 'P', label: 'Present', color: 'var(--success)', bg: 'var(--success-bg)' },
  { key: 'HALF_DAY', short: 'H', label: 'Half', color: 'var(--info)', bg: 'var(--info-bg)' },
  { key: 'LEAVE', short: 'L', label: 'Leave', color: 'var(--plum)', bg: 'var(--plum-subtle)' },
  { key: 'ABSENT', short: 'A', label: 'Absent', color: 'var(--error)', bg: 'var(--error-bg)' },
] as const;

function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return toLocalDateStr(dt);
}

function formatDayLabel(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return 'Today';
  if (dateStr === shiftDate(todayStr, -1)) return 'Yesterday';
  if (dateStr === shiftDate(todayStr, 1)) return 'Tomorrow';
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short' });
}

function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatRecordDate(raw: string): string {
  const key = raw.slice(0, 10);
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

function getDailyRate(staff: any): number {
  const daily = Number(staff?.dailyWage) || 0;
  if (staff?.salaryType === 'MONTHLY') {
    const monthly = Number(staff?.baseSalary) || 0;
    return monthly > 0 ? Math.round(monthly / 26) : daily;
  }
  if (daily > 0) return daily;
  const monthly = Number(staff?.baseSalary) || 0;
  return monthly > 0 ? Math.round(monthly / 26) : 0;
}

export default function AttendancePage() {
  const qc = useQueryClient();
  const todayStr = toLocalDateStr(new Date());

  const [activeTab, setActiveTab] = useState<Tab>('mark');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('ALL');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modals
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [editModalData, setEditModalData] = useState<any>(null);

  // History tab state
  const [historyView, setHistoryView] = useState<HistoryView>('summary');
  const [historyFrom, setHistoryFrom] = useState<string>(() => {
    const d = new Date();
    return toLocalDateStr(new Date(d.getFullYear(), d.getMonth(), 1));
  });
  const [historyTo, setHistoryTo] = useState<string>(todayStr);
  const [historyStatus, setHistoryStatus] = useState<string>('');

  const showToast = (msg: string) => {
    setErrorMsg(null);
    setNotice(msg);
    setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  const showError = (msg: string) => {
    setNotice(null);
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg((cur) => (cur === msg ? null : cur)), 4500);
  };

  // ── Queries ──────────────────────────────────────────────────
  const { data: staffData, isLoading: staffLoading } = useQuery({
    queryKey: ['users', 'staff-list'],
    queryFn: () => usersApi.list({ limit: 200, isActive: true }).then((r) => r.data),
  });

  const staffList: any[] = useMemo(
    () => (staffData?.data || []).filter((s: any) => s.role !== 'OWNER'),
    [staffData]
  );

  const { data: dayData, isLoading: dayLoading } = useQuery({
    queryKey: ['attendance', 'day', selectedDate],
    queryFn: () =>
      attendanceApi.list({ from: selectedDate, to: selectedDate, limit: 500 }).then((r) => r.data),
    enabled: activeTab === 'mark',
  });

  const dayRecords: any[] = dayData?.data || [];
  const dayRecordByStaff = useMemo(() => {
    const map = new Map<string, any>();
    dayRecords.forEach((r) => {
      if (!map.has(r.staffId)) map.set(r.staffId, r);
    });
    return map;
  }, [dayRecords]);

  const { data: historyData, isLoading: historyLoading } = useQuery({
    queryKey: ['attendance', 'history', historyFrom, historyTo, historyStatus],
    queryFn: () =>
      attendanceApi
        .list({
          from: historyFrom,
          to: historyTo,
          ...(historyStatus ? { status: historyStatus } : {}),
          limit: 1000,
        })
        .then((r) => r.data),
    enabled: activeTab === 'history',
  });

  const historyRecords: any[] = historyData?.data || [];

  // ── Mutations ────────────────────────────────────────────────
  const markOneMutation = useMutation({
    mutationFn: ({ staffId, status }: { staffId: string; status: string }) =>
      attendanceApi.override({
        staffId,
        date: selectedDate,
        status,
        notes: `Marked ${status.replace('_', ' ')} by Owner`,
      }),
    onMutate: async ({ staffId, status }) => {
      const qKey = ['attendance', 'day', selectedDate];
      await qc.cancelQueries({ queryKey: qKey });
      const prev = qc.getQueryData<any>(qKey);
      qc.setQueryData<any>(qKey, (old: any) => {
        const list = [...(old?.data || [])];
        const idx = list.findIndex((r) => r.staffId === staffId);
        if (idx >= 0) {
          list[idx] = { ...list[idx], status };
        } else {
          list.push({
            id: `temp-${staffId}`,
            staffId,
            date: `${selectedDate}T00:00:00.000Z`,
            status,
            method: 'MANUAL',
          });
        }
        return { ...(old || {}), data: list };
      });
      return { prev, qKey };
    },
    onSuccess: (_res, vars) => {
      const target = staffList.find((s) => s.id === vars.staffId);
      const label = vars.status.replace('_', ' ');
      showToast(`${target ? target.firstName : 'Staff'} → ${label}`);
    },
    onError: (err: any, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(ctx.qKey, ctx.prev);
      showError(err.response?.data?.error || 'Could not save attendance');
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['attendance'] });
    },
  });

  const markAllPresentMutation = useMutation({
    mutationFn: () =>
      attendanceApi.bulkMark({
        date: selectedDate,
        records: staffList.map((s) => ({
          staffId: s.id,
          status: 'PRESENT',
          notes: 'Marked all present by Owner',
        })),
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['attendance'] });
      showToast(`Marked ${res.data?.count || staffList.length} staff as Present`);
    },
    onError: (err: any) => {
      showError(err.response?.data?.error || 'Could not mark all present');
    },
  });

  const updateLogStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      attendanceApi.updateStatus(id, { status, notes: `Changed to ${status.replace('_', ' ')} by Owner` }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['attendance'] });
      showToast('Attendance updated');
    },
    onError: (err: any) => {
      showError(err.response?.data?.error || 'Failed to update status');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => attendanceApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['attendance'] });
      showToast('Record deleted');
    },
    onError: (err: any) => {
      showError(err.response?.data?.error || 'Failed to delete record');
    },
  });

  // ── Derived Counts (Accurate!) ───────────────────────────────
  const counts = useMemo(() => {
    let present = 0;
    let half = 0;
    let leave = 0;
    let absent = 0;
    let late = 0;
    let unmarked = 0;

    staffList.forEach((s) => {
      const status = dayRecordByStaff.get(s.id)?.status;
      if (!status) unmarked++;
      else if (status === 'PRESENT') present++;
      else if (status === 'HALF_DAY') half++;
      else if (status === 'LEAVE') leave++;
      else if (status === 'ABSENT') absent++;
      else if (status === 'LATE') late++;
    });

    return {
      ALL: staffList.length,
      PRESENT: present + late,
      HALF_DAY: half,
      LEAVE: leave,
      ABSENT: absent,
      UNMARKED: unmarked,
    };
  }, [staffList, dayRecordByStaff]);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staffList.filter((s) => {
      const status = dayRecordByStaff.get(s.id)?.status;
      if (statusFilter === 'UNMARKED' && status) return false;
      if (statusFilter === 'PRESENT' && status !== 'PRESENT' && status !== 'LATE') return false;
      if (statusFilter !== 'ALL' && statusFilter !== 'UNMARKED' && statusFilter !== 'PRESENT' && status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return `${s.firstName || ''} ${s.lastName || ''} ${s.phone || ''} ${s.designation || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [staffList, dayRecordByStaff, search, statusFilter]);

  const historySummary = useMemo(() => {
    const present = historyRecords.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length;
    const half = historyRecords.filter((r) => r.status === 'HALF_DAY').length;
    const leave = historyRecords.filter((r) => r.status === 'LEAVE').length;
    const absent = historyRecords.filter((r) => r.status === 'ABSENT').length;
    const total = present + half + leave + absent;
    const rate = total > 0 ? Math.round(((present + half * 0.5) / total) * 100) : 0;
    return { present, half, leave, absent, rate };
  }, [historyRecords]);

  const applyQuickRange = (days: number | 'month') => {
    const now = new Date();
    setHistoryTo(toLocalDateStr(now));
    if (days === 'month') {
      setHistoryFrom(toLocalDateStr(new Date(now.getFullYear(), now.getMonth(), 1)));
    } else if (days === 0) {
      setHistoryFrom(toLocalDateStr(now));
    } else {
      const start = new Date();
      start.setDate(now.getDate() - (days - 1));
      setHistoryFrom(toLocalDateStr(start));
    }
  };

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden', paddingBottom: '5rem' }}>
      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem', width: '100%', maxWidth: 920, margin: '0 auto', minWidth: 0 }}>

        {/* Clean 3-Tab Switcher */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '0.25rem',
            padding: '0.25rem',
            background: 'var(--bg-overlay)',
            border: '1px solid var(--border)',
            borderRadius: 12,
          }}
        >
          {([
            { key: 'mark' as Tab, label: 'Mark', icon: ClipboardCheck },
            { key: 'history' as Tab, label: 'History', icon: History },
            { key: 'working-days' as Tab, label: 'Work Days', icon: CalendarDays },
          ]).map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  padding: '0.5rem 0.6rem',
                  borderRadius: 9,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.84rem',
                  fontWeight: active ? 700 : 600,
                  background: active ? 'var(--bg-raised)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-muted)',
                  boxShadow: active ? 'var(--shadow-xs)' : 'none',
                  transition: 'all 0.15s ease',
                  whiteSpace: 'nowrap',
                }}
              >
                <Icon size={15} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Inline Feedback Toast */}
        <AnimatePresence>
          {(notice || errorMsg) && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              style={{
                padding: '0.625rem 0.9rem',
                borderRadius: 10,
                background: errorMsg ? 'var(--error-bg)' : 'var(--accent-subtle)',
                border: `1px solid ${errorMsg ? 'var(--error-border)' : 'var(--accent-glow)'}`,
                color: errorMsg ? 'var(--error)' : 'var(--accent-dark)',
                fontSize: '0.83rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
              }}
            >
              {errorMsg ? <X size={15} /> : <CheckCircle size={15} style={{ color: 'var(--accent)' }} />}
              <span>{errorMsg || notice}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ══════════════════ TAB 1: SIMPLE MARK ATTENDANCE ══════════════════ */}
        {activeTab === 'mark' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {/* Date Navigator Card */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
                padding: '0.55rem 0.65rem',
                background: 'var(--bg-raised)',
                border: '1px solid var(--border)',
                borderRadius: 14,
                boxShadow: 'var(--shadow-xs)',
              }}
            >
              <button
                type="button"
                className="gg-icon-btn"
                onClick={() => setSelectedDate((d) => shiftDate(d, -1))}
                aria-label="Previous day"
              >
                <ChevronLeft size={18} />
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0, flexWrap: 'wrap', justifyContent: 'center' }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)', lineHeight: 1.15 }}>
                    {formatDayLabel(selectedDate, todayStr)}
                  </div>
                  <label style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span>{formatShortDate(selectedDate)}</span>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                      style={{
                        width: 18,
                        height: 18,
                        opacity: 0.6,
                        border: 'none',
                        padding: 0,
                        background: 'transparent',
                        cursor: 'pointer',
                      }}
                      aria-label="Pick date"
                    />
                  </label>
                </div>
                {selectedDate !== todayStr && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayStr)}
                    style={{
                      padding: '0.2rem 0.6rem',
                      borderRadius: 99,
                      border: '1px solid var(--accent-glow)',
                      background: 'var(--accent-subtle)',
                      color: 'var(--accent)',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Today
                  </button>
                )}
              </div>

              <button
                type="button"
                className="gg-icon-btn"
                onClick={() => setSelectedDate((d) => shiftDate(d, 1))}
                aria-label="Next day"
              >
                <ChevronRight size={18} />
              </button>
            </div>

            {/* Compact Filter Pills */}
            <div style={{ display: 'flex', gap: '0.35rem', overflowX: 'auto', paddingBottom: 2 }}>
              {([
                { key: 'ALL' as FilterStatus, label: 'All', color: 'var(--accent)', bg: 'var(--accent-subtle)' },
                { key: 'PRESENT' as FilterStatus, label: 'Present', color: 'var(--success)', bg: 'var(--success-bg)' },
                { key: 'HALF_DAY' as FilterStatus, label: 'Half', color: 'var(--info)', bg: 'var(--info-bg)' },
                { key: 'LEAVE' as FilterStatus, label: 'Leave', color: 'var(--plum)', bg: 'var(--plum-subtle)' },
                { key: 'ABSENT' as FilterStatus, label: 'Absent', color: 'var(--error)', bg: 'var(--error-bg)' },
                { key: 'UNMARKED' as FilterStatus, label: 'Unmarked', color: 'var(--warning)', bg: 'var(--warning-bg)' },
              ]).map((pill) => {
                const active = statusFilter === pill.key;
                const count = counts[pill.key];
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setStatusFilter(pill.key)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.36rem 0.72rem',
                      borderRadius: 99,
                      border: `1px solid ${active ? pill.color : 'var(--border)'}`,
                      background: active ? pill.bg : 'var(--bg-raised)',
                      color: active ? pill.color : 'var(--text-secondary)',
                      fontSize: '0.78rem',
                      fontWeight: active ? 700 : 600,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                  >
                    <span>{pill.label}</span>
                    <span style={{ fontSize: '0.72rem', fontWeight: 800, opacity: 0.9 }}>{count}</span>
                  </button>
                );
              })}
            </div>

            {/* Search + Mark All + Add Staff */}
            <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: '1 1 170px', minWidth: 0 }}>
                <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  className="input"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search staff..."
                  style={{ paddingLeft: '2.15rem', height: 38, borderRadius: 10, fontSize: '0.84rem', background: 'var(--bg-raised)' }}
                />
              </div>

              <button
                type="button"
                className="btn btn-primary-owner btn-sm"
                disabled={staffList.length === 0 || markAllPresentMutation.isPending}
                onClick={() => markAllPresentMutation.mutate()}
                style={{ height: 38, borderRadius: 10, whiteSpace: 'nowrap', gap: '0.35rem', padding: '0 0.85rem' }}
              >
                <CheckCheck size={15} />
                <span>{markAllPresentMutation.isPending ? 'Saving...' : 'All Present'}</span>
              </button>

              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowAddStaff(true)}
                style={{
                  height: 38,
                  borderRadius: 10,
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-raised)',
                  whiteSpace: 'nowrap',
                  gap: '0.3rem',
                  padding: '0 0.7rem',
                }}
              >
                <UserPlus size={14} />
                <span>Staff</span>
              </button>
            </div>

            {/* Clean Staff List */}
            {staffLoading || dayLoading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="skeleton" style={{ height: 70, borderRadius: 14 }} />
                ))}
              </div>
            ) : filteredStaff.length === 0 ? (
              <div
                style={{
                  padding: '2.75rem 1rem',
                  textAlign: 'center',
                  background: 'var(--bg-raised)',
                  border: '1px solid var(--border)',
                  borderRadius: 14,
                  color: 'var(--text-muted)',
                  fontSize: '0.88rem',
                }}
              >
                {staffList.length === 0
                  ? 'No staff members yet. Tap "+ Staff" to add your team.'
                  : 'No staff match your filter.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {filteredStaff.map((s) => {
                  const rec = dayRecordByStaff.get(s.id);
                  const currentStatus = rec?.status as string | undefined;
                  const rate = getDailyRate(s);
                  const isMonthly = s.salaryType === 'MONTHLY';

                  return (
                    <div
                      key={s.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.65rem',
                        flexWrap: 'wrap',
                        padding: '0.7rem 0.85rem',
                        background: 'var(--bg-raised)',
                        border: `1px solid ${currentStatus ? `${ATTENDANCE_STATUS_COLOR[currentStatus] || 'var(--border)'}45` : 'var(--border)'}`,
                        borderRadius: 14,
                        boxShadow: 'var(--shadow-xs)',
                      }}
                    >
                      {/* Staff Identity */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 160, flex: '1 1 160px' }}>
                        <div
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: 11,
                            background: currentStatus ? (ATTENDANCE_STATUS_COLOR[currentStatus] || 'var(--accent)') : 'var(--bg-overlay)',
                            color: currentStatus ? '#fff' : 'var(--text-secondary)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 800,
                            fontSize: '0.82rem',
                            flexShrink: 0,
                          }}
                        >
                          {s.firstName?.[0]}{s.lastName?.[0]}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {s.firstName} {s.lastName}
                          </div>
                          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                            <span>{s.designation || 'Staff'}</span>
                            {rate > 0 && (
                              <span>· {isMonthly ? `${formatCurrency(Number(s.baseSalary) || 0)}/mo` : `${formatCurrency(rate)}/d`}</span>
                            )}
                            {rec?.checkIn && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: 'var(--text-secondary)' }}>
                                <Clock size={10} />
                                {new Date(rec.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                            {currentStatus === 'LATE' && (
                              <span style={{ color: 'var(--warning)', fontWeight: 700 }}>· Late</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 4 Big Tap-Target Status Pills + Optional Details Edit */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.32rem', flexShrink: 0, marginLeft: 'auto' }}>
                        {QUICK_STATUSES.map((btn) => {
                          const active = currentStatus === btn.key;
                          return (
                            <button
                              key={btn.key}
                              type="button"
                              aria-pressed={active}
                              title={`${btn.label} (${s.firstName})`}
                              onClick={() => markOneMutation.mutate({ staffId: s.id, status: btn.key })}
                              style={{
                                minWidth: 40,
                                height: 36,
                                padding: '0 0.55rem',
                                borderRadius: 10,
                                border: `1.5px solid ${active ? btn.color : 'var(--border)'}`,
                                background: active ? btn.color : btn.bg,
                                color: active ? '#fff' : btn.color,
                                fontFamily: 'var(--font-display)',
                                fontWeight: 800,
                                fontSize: '0.82rem',
                                cursor: 'pointer',
                                transition: 'all 0.12s ease',
                              }}
                            >
                              {btn.short}
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          className="gg-icon-btn"
                          style={{ width: 34, height: 34 }}
                          title="Edit time, late status or note"
                          onClick={() =>
                            setEditModalData({
                              id: rec?.id && !String(rec.id).startsWith('temp-') ? rec.id : undefined,
                              staffId: s.id,
                              staffName: `${s.firstName} ${s.lastName}`,
                              date: selectedDate,
                              status: currentStatus || 'PRESENT',
                              checkIn: rec?.checkIn,
                              checkOut: rec?.checkOut,
                              notes: rec?.notes,
                            })
                          }
                        >
                          <Edit3 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'center', marginTop: '0.15rem' }}>
              Tap <strong>P</strong> Present · <strong>H</strong> Half Day · <strong>L</strong> Leave · <strong>A</strong> Absent — saves automatically
            </div>
          </div>
        )}

        {/* ══════════════════ TAB 2: SIMPLE HISTORY ══════════════════ */}
        {activeTab === 'history' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {/* Range Controls */}
            <div
              style={{
                padding: '0.75rem',
                background: 'var(--bg-raised)',
                border: '1px solid var(--border)',
                borderRadius: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: '0.6rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  {([
                    { label: 'Today', days: 0 as const },
                    { label: '7 Days', days: 7 as const },
                    { label: '14 Days', days: 14 as const },
                    { label: 'This Month', days: 'month' as const },
                  ]).map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ fontSize: '0.75rem', padding: '0.28rem 0.65rem', border: '1px solid var(--border)' }}
                      onClick={() => applyQuickRange(p.days)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', background: 'var(--bg-overlay)', borderRadius: 8, padding: 2, border: '1px solid var(--border)' }}>
                  {(['summary', 'logs'] as HistoryView[]).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setHistoryView(v)}
                      style={{
                        padding: '0.28rem 0.7rem',
                        borderRadius: 6,
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        textTransform: 'capitalize',
                        background: historyView === v ? 'var(--bg-raised)' : 'transparent',
                        color: historyView === v ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  className="input"
                  type="date"
                  value={historyFrom}
                  onChange={(e) => e.target.value && setHistoryFrom(e.target.value)}
                  style={{ flex: '1 1 130px', height: 36, fontSize: '0.82rem' }}
                  aria-label="From date"
                />
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>to</span>
                <input
                  className="input"
                  type="date"
                  value={historyTo}
                  onChange={(e) => e.target.value && setHistoryTo(e.target.value)}
                  style={{ flex: '1 1 130px', height: 36, fontSize: '0.82rem' }}
                  aria-label="To date"
                />
                {historyView === 'logs' && (
                  <Choice
                    className="input"
                    value={historyStatus}
                    onChange={(e) => setHistoryStatus(e.target.value)}
                    style={{ flex: '1 1 120px', height: 36, fontSize: '0.82rem' }}
                  >
                    <option value="">All Status</option>
                    <option value="PRESENT">Present</option>
                    <option value="HALF_DAY">Half Day</option>
                    <option value="LEAVE">Leave</option>
                    <option value="LATE">Late</option>
                    <option value="ABSENT">Absent</option>
                  </Choice>
                )}
              </div>
            </div>

            {/* Compact Overview Stats */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.5rem' }}>
              {[
                { label: 'Present', val: historySummary.present, color: 'var(--success)', bg: 'var(--success-bg)' },
                { label: 'Half', val: historySummary.half, color: 'var(--info)', bg: 'var(--info-bg)' },
                { label: 'Leave', val: historySummary.leave, color: 'var(--plum)', bg: 'var(--plum-subtle)' },
                { label: 'Absent', val: historySummary.absent, color: 'var(--error)', bg: 'var(--error-bg)' },
              ].map((s) => (
                <div
                  key={s.label}
                  style={{
                    padding: '0.65rem 0.5rem',
                    borderRadius: 12,
                    background: s.bg,
                    border: `1px solid ${s.color}28`,
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.25rem', color: s.color }}>{s.val}</div>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-secondary)' }}>{s.label}</div>
                </div>
              ))}
            </div>

            {historyLoading ? (
              <div className="skeleton" style={{ height: 220, borderRadius: 14 }} />
            ) : historyView === 'summary' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {staffList.map((s) => {
                  const recs = historyRecords.filter((r) => r.staffId === s.id);
                  const present = recs.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length;
                  const half = recs.filter((r) => r.status === 'HALF_DAY').length;
                  const leave = recs.filter((r) => r.status === 'LEAVE').length;
                  const absent = recs.filter((r) => r.status === 'ABSENT').length;
                  const rate = getDailyRate(s);
                  const earned = Math.round((present + half * 0.5) * rate);

                  return (
                    <div
                      key={s.id}
                      style={{
                        padding: '0.75rem 0.9rem',
                        background: 'var(--bg-raised)',
                        border: '1px solid var(--border)',
                        borderRadius: 14,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ minWidth: 140 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                          {s.firstName} {s.lastName}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2, display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <span style={{ color: 'var(--success)', fontWeight: 700 }}>P {present}</span>
                          <span style={{ color: 'var(--info)', fontWeight: 700 }}>H {half}</span>
                          <span style={{ color: 'var(--plum)', fontWeight: 700 }}>L {leave}</span>
                          <span style={{ color: 'var(--error)', fontWeight: 700 }}>A {absent}</span>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right', marginLeft: 'auto' }}>
                        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '0.98rem', color: 'var(--success)' }}>
                          {rate > 0 ? formatCurrency(earned) : '—'}
                        </div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                          {rate > 0 ? `${formatCurrency(rate)} / day` : 'No wage set'}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {staffList.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>No staff members found.</div>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {historyRecords.length === 0 ? (
                  <div style={{ padding: '2.5rem', textAlign: 'center', background: 'var(--bg-raised)', border: '1px solid var(--border)', borderRadius: 14, color: 'var(--text-muted)' }}>
                    No records found for this range.
                  </div>
                ) : (
                  historyRecords.map((r) => (
                    <div
                      key={r.id}
                      style={{
                        padding: '0.68rem 0.85rem',
                        background: 'var(--bg-raised)',
                        border: '1px solid var(--border)',
                        borderRadius: 12,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.6rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ minWidth: 140, flex: '1 1 140px' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                          {r.staff?.firstName} {r.staff?.lastName}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          {formatRecordDate(String(r.date))}
                          {r.checkIn ? ` · ${new Date(r.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                          {r.notes ? ` · ${r.notes}` : ''}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginLeft: 'auto' }}>
                        <Choice
                          value={r.status}
                          disabled={updateLogStatusMutation.isPending}
                          onChange={(e) => updateLogStatusMutation.mutate({ id: r.id, status: e.target.value })}
                          style={{
                            padding: '0.28rem 0.55rem',
                            borderRadius: 8,
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            background: ATTENDANCE_STATUS_BG[r.status] || 'var(--bg-overlay)',
                            color: ATTENDANCE_STATUS_COLOR[r.status] || 'var(--text-primary)',
                            border: `1px solid ${ATTENDANCE_STATUS_COLOR[r.status] || 'var(--border)'}55`,
                          }}
                        >
                          <option value="PRESENT">Present</option>
                          <option value="HALF_DAY">Half Day</option>
                          <option value="LEAVE">Leave</option>
                          <option value="LATE">Late</option>
                          <option value="ABSENT">Absent</option>
                        </Choice>

                        <button
                          type="button"
                          className="gg-icon-btn"
                          style={{ width: 32, height: 32 }}
                          title="Edit record"
                          onClick={() =>
                            setEditModalData({
                              id: r.id,
                              staffId: r.staffId,
                              staffName: `${r.staff?.firstName} ${r.staff?.lastName}`,
                              date: String(r.date).slice(0, 10),
                              status: r.status,
                              checkIn: r.checkIn,
                              checkOut: r.checkOut,
                              notes: r.notes,
                            })
                          }
                        >
                          <Edit3 size={13} />
                        </button>

                        <button
                          type="button"
                          className="gg-icon-btn"
                          style={{ width: 32, height: 32, color: 'var(--error)' }}
                          title="Delete record"
                          onClick={() => {
                            if (window.confirm(`Delete ${r.staff?.firstName}'s record for ${formatRecordDate(String(r.date))}?`)) {
                              deleteMutation.mutate(r.id);
                            }
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* ══════════════════ TAB 3: WORKING DAYS ══════════════════ */}
        {activeTab === 'working-days' && <WorkingDaysPortal />}
      </div>

      {/* Add Staff Modal */}
      <AnimatePresence>
        {showAddStaff && (
          <AddStaffModal
            title="Add Staff Member"
            submitLabel="Add Staff"
            onClose={() => setShowAddStaff(false)}
            onSuccess={() => setShowAddStaff(false)}
          />
        )}
      </AnimatePresence>

      {/* Edit Details / Times / Late / Note Modal */}
      <AnimatePresence>
        {editModalData && (
          <OwnerAttendanceModal
            staffList={staffList}
            initialData={editModalData}
            onClose={() => setEditModalData(null)}
            onSuccess={() => showToast('Attendance updated')}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
