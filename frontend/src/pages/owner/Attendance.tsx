import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown, ChevronLeft, ChevronRight, Search, UserPlus, CheckCheck,
  Edit3, Trash2, CheckCircle, X, Clock, CalendarDays,
  ClipboardCheck, History,
} from 'lucide-react';
import {
  attendanceApi, usersApi, formatCurrency, toLocalDateStr,
  ATTENDANCE_STATUS_COLOR,
} from '@/lib';
import { AddStaffModal } from '@/features/staff';
import {
  WorkingDaysPortal,
  OwnerAttendanceModal,
  ATTENDANCE_TILE_META as STATUS_META,
  ATTENDANCE_LEGEND,
  getAttendanceDayTileStyle as getDayTileStyle,
} from '@/features/attendance';

type Tab = 'mark' | 'history' | 'working-days';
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

  // History tab state (monthly per-staff accordion)
  const nowDate = new Date();
  const [historyMonth, setHistoryMonth] = useState<number>(nowDate.getMonth() + 1);
  const [historyYear, setHistoryYear] = useState<number>(nowDate.getFullYear());
  const [expandedStaffId, setExpandedStaffId] = useState<string | null>(null);
  const [pickedDay, setPickedDay] = useState<string | null>(null);

  const daysInHistoryMonth = new Date(historyYear, historyMonth, 0).getDate();
  const historyFirstWeekday = new Date(historyYear, historyMonth - 1, 1).getDay();
  const historyMonthPrefix = `${historyYear}-${String(historyMonth).padStart(2, '0')}`;
  const historyFrom = `${historyMonthPrefix}-01`;
  const historyTo = `${historyMonthPrefix}-${String(daysInHistoryMonth).padStart(2, '0')}`;
  const historyMonthLabel = new Date(historyYear, historyMonth - 1, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
  const isCurrentOrFutureMonth =
    historyYear > nowDate.getFullYear() ||
    (historyYear === nowDate.getFullYear() && historyMonth >= nowDate.getMonth() + 1);

  const shiftHistoryMonth = (delta: number) => {
    const dt = new Date(historyYear, historyMonth - 1 + delta, 1);
    setHistoryYear(dt.getFullYear());
    setHistoryMonth(dt.getMonth() + 1);
    setPickedDay(null);
  };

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
    queryKey: ['attendance', 'history-month', historyFrom, historyTo],
    queryFn: () =>
      attendanceApi
        .list({ from: historyFrom, to: historyTo, limit: 1000 })
        .then((r) => r.data),
    enabled: activeTab === 'history',
  });

  const historyRecords: any[] = historyData?.data || [];

  const historyByStaff = useMemo(() => {
    const map = new Map<string, Map<string, any>>();
    historyRecords.forEach((r) => {
      const dateKey = String(r.date).slice(0, 10);
      if (!map.has(r.staffId)) map.set(r.staffId, new Map());
      map.get(r.staffId)!.set(dateKey, r);
    });
    return map;
  }, [historyRecords]);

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

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'clip' }}>
      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', width: '100%', maxWidth: 920, margin: '0 auto', minWidth: 0 }}>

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
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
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
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <div className="gg-search full" style={{ flex: '1 1 150px' }}>
                <Search size={13} className="gg-search-icon" />
                <input
                  className="gg-search-input"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search staff..."
                />
                {search && (
                  <button type="button" className="gg-search-clear" onClick={() => setSearch('')} aria-label="Clear search">
                    <X size={13} />
                  </button>
                )}
              </div>

              <button
                type="button"
                className="btn btn-primary-owner btn-sm"
                disabled={staffList.length === 0 || markAllPresentMutation.isPending}
                onClick={() => markAllPresentMutation.mutate()}
                style={{ height: 34, minHeight: 34, borderRadius: 99, whiteSpace: 'nowrap', gap: '0.3rem', padding: '0 0.78rem', fontSize: '0.78rem' }}
              >
                <CheckCheck size={14} />
                <span>{markAllPresentMutation.isPending ? 'Saving...' : 'All Present'}</span>
              </button>

              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowAddStaff(true)}
                style={{
                  height: 34,
                  minHeight: 34,
                  borderRadius: 99,
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-raised)',
                  whiteSpace: 'nowrap',
                  gap: '0.28rem',
                  padding: '0 0.68rem',
                  fontSize: '0.78rem',
                }}
              >
                <UserPlus size={13} />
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

        {/* ══════════════════ TAB 2: MONTHLY STAFF DROPDOWN HISTORY ══════════════════ */}
        {activeTab === 'history' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {/* Compact Month Navigator */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
                padding: '0.45rem 0.55rem',
                background: 'var(--bg-raised)',
                border: '1px solid var(--border)',
                borderRadius: 12,
                boxShadow: 'var(--shadow-xs)',
              }}
            >
              <button
                type="button"
                className="gg-icon-btn"
                style={{ width: 32, height: 32 }}
                onClick={() => shiftHistoryMonth(-1)}
                aria-label="Previous month"
              >
                <ChevronLeft size={16} />
              </button>

              <div style={{ textAlign: 'center', minWidth: 0 }}>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '0.96rem', color: 'var(--text-primary)', lineHeight: 1.2 }}>
                  {historyMonthLabel}
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  Tap a staff member to view month
                </div>
              </div>

              <button
                type="button"
                className="gg-icon-btn"
                style={{ width: 32, height: 32 }}
                onClick={() => shiftHistoryMonth(1)}
                disabled={isCurrentOrFutureMonth}
                aria-label="Next month"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            {/* Visual Pattern Legend */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.68rem', color: 'var(--text-secondary)', fontWeight: 700, padding: '0.1rem 0.25rem' }}>
              {ATTENDANCE_LEGEND.map((item) => (
                <span key={item.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 12, height: 12, borderRadius: 3.5, display: 'inline-block', boxSizing: 'border-box', ...item.swatch }} />
                  {item.label}
                </span>
              ))}
            </div>

            {historyLoading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="skeleton" style={{ height: 58, borderRadius: 12 }} />
                ))}
              </div>
            ) : staffList.length === 0 ? (
              <div style={{ padding: '2.5rem 1rem', textAlign: 'center', background: 'var(--bg-raised)', border: '1px solid var(--border)', borderRadius: 12, color: 'var(--text-muted)' }}>
                No staff members found.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {staffList.map((s) => {
                  const isOpen = expandedStaffId === s.id;
                  const dayMap = historyByStaff.get(s.id) || new Map<string, any>();
                  const recs = Array.from(dayMap.values());
                  const full = recs.filter((r) => r.status === 'PRESENT').length;
                  const late = recs.filter((r) => r.status === 'LATE').length;
                  const present = full + late;
                  const half = recs.filter((r) => r.status === 'HALF_DAY').length;
                  const leave = recs.filter((r) => r.status === 'LEAVE').length;
                  const absent = recs.filter((r) => r.status === 'ABSENT').length;
                  const effectiveDays = present + half * 0.5;
                  const rate = getDailyRate(s);
                  const earned = Math.round(effectiveDays * rate);
                  const selectedRec = isOpen && pickedDay ? dayMap.get(pickedDay) : undefined;
                  const initials = `${s.firstName?.[0] || ''}${s.lastName?.[0] || ''}`.toUpperCase();

                  return (
                    <div
                      key={s.id}
                      style={{
                        background: 'var(--bg-raised)',
                        border: `1px solid ${isOpen ? 'var(--accent-glow)' : 'var(--border)'}`,
                        borderRadius: 14,
                        overflow: 'hidden',
                        boxShadow: isOpen ? 'var(--shadow-sm)' : 'var(--shadow-xs)',
                        transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                      }}
                    >
                      {/* Staff Accordion Header */}
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => {
                          setExpandedStaffId(isOpen ? null : s.id);
                          setPickedDay(null);
                        }}
                        style={{
                          width: '100%',
                          padding: '0.62rem 0.78rem',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.5rem',
                          background: isOpen ? 'var(--bg-overlay)' : 'transparent',
                          border: 0,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: '50%',
                              background: isOpen ? 'var(--accent)' : 'var(--accent-subtle)',
                              color: isOpen ? '#fff' : 'var(--accent-dark)',
                              display: 'grid',
                              placeItems: 'center',
                              fontSize: '0.74rem',
                              fontWeight: 800,
                              flexShrink: 0,
                            }}
                          >
                            {initials}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {s.firstName} {s.lastName}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', marginTop: 2, fontSize: '0.68rem', fontWeight: 700 }}>
                              <span style={{ color: 'var(--success)' }}>P {full}</span>
                              {late > 0 && <span style={{ color: 'var(--warning)' }}>LT {late}</span>}
                              <span style={{ color: 'var(--info)' }}>½ {half}</span>
                              <span style={{ color: 'var(--plum)' }}>LV {leave}</span>
                              <span style={{ color: 'var(--error)' }}>A {absent}</span>
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                          {rate > 0 && (
                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '0.86rem', color: 'var(--success)', lineHeight: 1.15 }}>
                                {formatCurrency(earned)}
                              </div>
                              <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                                {effectiveDays}d
                              </div>
                            </div>
                          )}
                          <ChevronDown
                            size={16}
                            style={{
                              color: 'var(--text-muted)',
                              transform: isOpen ? 'rotate(180deg)' : 'none',
                              transition: 'transform 0.18s ease',
                            }}
                          />
                        </div>
                      </button>

                      {/* Expanded Full-Month Calendar */}
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2, ease: 'easeOut' }}
                            style={{ overflow: 'hidden', borderTop: '1px solid var(--border)' }}
                          >
                            <div style={{ padding: '0.65rem 0.72rem 0.72rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                              {/* Day of Week Header + Grid */}
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, textAlign: 'center' }}>
                                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                                  <div key={i} style={{ fontSize: '0.64rem', fontWeight: 700, color: 'var(--text-muted)', paddingBottom: 2 }}>
                                    {d}
                                  </div>
                                ))}

                                {Array.from({ length: historyFirstWeekday }, (_, i) => (
                                  <div key={`pad-${i}`} />
                                ))}

                                {Array.from({ length: daysInHistoryMonth }, (_, idx) => {
                                  const dayNum = idx + 1;
                                  const dateKey = `${historyMonthPrefix}-${String(dayNum).padStart(2, '0')}`;
                                  const rec = dayMap.get(dateKey);
                                  const meta = rec ? STATUS_META[rec.status] : undefined;
                                  const isToday = dateKey === todayStr;
                                  const isFuture = dateKey > todayStr;
                                  const isSelected = pickedDay === dateKey;

                                  return (
                                    <button
                                      key={dateKey}
                                      type="button"
                                      onClick={() => setPickedDay(isSelected ? null : dateKey)}
                                      aria-label={`${s.firstName} ${formatRecordDate(dateKey)} ${meta ? meta.label : 'Not marked'}`}
                                      style={getDayTileStyle(rec?.status, isToday, isFuture, isSelected)}
                                    >
                                      <span
                                        style={{
                                          fontSize: '0.74rem',
                                          fontWeight: meta || isToday ? 800 : 600,
                                          lineHeight: 1,
                                          ...(rec?.status === 'HALF_DAY' ? { marginBottom: 2 } : null),
                                        }}
                                      >
                                        {dayNum}
                                      </span>
                                      {meta && (
                                        <span
                                          style={{
                                            fontSize: rec?.status === 'HALF_DAY' ? '0.62rem' : '0.54rem',
                                            fontWeight: 900,
                                            letterSpacing: '0.02em',
                                            lineHeight: 1,
                                            ...(rec?.status === 'HALF_DAY'
                                              ? { color: '#FFFFFF', marginTop: 2 }
                                              : { opacity: 0.92 }),
                                          }}
                                        >
                                          {meta.tag}
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>

                              {/* Selected Day Details + Quick Edit/Delete */}
                              {pickedDay ? (
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '0.5rem',
                                    padding: '0.5rem 0.65rem',
                                    borderRadius: 10,
                                    background: selectedRec ? (STATUS_META[selectedRec.status]?.bg || 'var(--bg-overlay)') : 'var(--bg-overlay)',
                                    border: `1px solid ${selectedRec ? `${STATUS_META[selectedRec.status]?.color || 'var(--border)'}40` : 'var(--border)'}`,
                                  }}
                                >
                                  <div style={{ minWidth: 0, flex: 1 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                      <span style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                                        {formatRecordDate(pickedDay)}
                                      </span>
                                      <span
                                        style={{
                                          fontSize: '0.66rem',
                                          fontWeight: 800,
                                          padding: '1px 6px',
                                          borderRadius: 99,
                                          background: selectedRec ? STATUS_META[selectedRec.status]?.color : 'var(--border-strong)',
                                          color: '#fff',
                                        }}
                                      >
                                        {selectedRec ? (STATUS_META[selectedRec.status]?.label || selectedRec.status) : 'Not marked'}
                                      </span>
                                    </div>
                                    {selectedRec && (selectedRec.checkIn || selectedRec.notes) && (
                                      <div style={{ fontSize: '0.69rem', color: 'var(--text-secondary)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                        {selectedRec.checkIn
                                          ? new Date(selectedRec.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                          : ''}
                                        {selectedRec.checkIn && selectedRec.notes ? ' · ' : ''}
                                        {selectedRec.notes || ''}
                                      </div>
                                    )}
                                  </div>

                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0 }}>
                                    <button
                                      type="button"
                                      className="gg-icon-btn"
                                      style={{ width: 30, height: 30 }}
                                      title={selectedRec ? 'Edit attendance' : 'Mark attendance'}
                                      onClick={() =>
                                        setEditModalData({
                                          id: selectedRec?.id,
                                          staffId: s.id,
                                          staffName: `${s.firstName} ${s.lastName}`,
                                          date: pickedDay,
                                          status: selectedRec?.status || 'PRESENT',
                                          checkIn: selectedRec?.checkIn,
                                          checkOut: selectedRec?.checkOut,
                                          notes: selectedRec?.notes,
                                        })
                                      }
                                    >
                                      <Edit3 size={13} />
                                    </button>
                                    {selectedRec?.id && (
                                      <button
                                        type="button"
                                        className="gg-icon-btn"
                                        style={{ width: 30, height: 30, color: 'var(--error)' }}
                                        title="Delete record"
                                        onClick={() => {
                                          if (window.confirm(`Delete ${s.firstName}'s record for ${formatRecordDate(pickedDay)}?`)) {
                                            deleteMutation.mutate(selectedRec.id);
                                            setPickedDay(null);
                                          }
                                        }}
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <div style={{ fontSize: '0.69rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                                  Tap any date to view, edit, or delete
                                </div>
                              )}

                              {/* Compact Summary Footer */}
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '0.5rem',
                                  paddingTop: '0.4rem',
                                  borderTop: '1px solid var(--border)',
                                  fontSize: '0.7rem',
                                  color: 'var(--text-muted)',
                                  fontWeight: 600,
                                }}
                              >
                                <span>Marked: <strong style={{ color: 'var(--text-primary)' }}>{recs.length}</strong> / {daysInHistoryMonth} days</span>
                                <span>
                                  {rate > 0
                                    ? `${formatCurrency(rate)}/day · Est ${formatCurrency(earned)}`
                                    : `${effectiveDays} effective days`}
                                </span>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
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
