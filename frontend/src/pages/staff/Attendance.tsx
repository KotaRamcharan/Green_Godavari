import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { useState } from 'react';
import { Clock, CheckCircle, Calendar as CalendarIcon, AlertTriangle, CalendarDays, LayoutList } from 'lucide-react';
import { type DateRange } from 'react-day-picker';
import { Calendar as CalendarUI } from '@/components/ui/calendar';
import CalendarHeatmap from 'react-calendar-heatmap';
import 'react-calendar-heatmap/dist/styles.css';
import { attendanceApi } from '@/lib';
import { useAuthStore } from '@/stores';

const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
type AttStatus = 'PRESENT' | 'ABSENT' | 'LEAVE' | 'HALF_DAY';
const STATUS_COLOR: Record<AttStatus, string> = {
  PRESENT: '#4ADE80', ABSENT: '#FCA5A5', LEAVE: '#C084FC', HALF_DAY: '#60A5FA',
};
const STATUS_ICON: Record<AttStatus, string> = {
  PRESENT: '✅', ABSENT: '❌', LEAVE: '🏖', HALF_DAY: '🌓',
};

export default function StaffAttendance() {
  const { user } = useAuthStore();
  const now = new Date();
  const [viewMode, setViewMode] = useState<'MONTHLY' | 'RANGE'>('MONTHLY');
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [rangeDate, setRangeDate] = useState<DateRange | undefined>(() => {
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - 14);
    return { from, to };
  });

  const { data: records, isLoading } = useQuery({
    queryKey: ['attendance', 'my', month, year],
    queryFn: () => attendanceApi.list({
      staffId: user?.id,
      from: `${year}-${String(month).padStart(2, '0')}-01`,
      to: `${year}-${String(month).padStart(2, '0')}-31`,
      limit: 100,
    }).then((r) => r.data),
    enabled: !!user?.id,
  });

  const { data: heatmap } = useQuery({
    queryKey: ['attendance', 'heatmap', user?.id],
    queryFn: () => attendanceApi.heatmap(user!.id).then((r) => r.data),
    enabled: !!user?.id,
  });

  const { data: summary } = useQuery({
    queryKey: ['attendance', 'summary', user?.id, month, year],
    queryFn: () => attendanceApi.summary(user!.id, month, year).then((r) => r.data),
    enabled: !!user?.id,
  });

  const rangeFromStr = rangeDate?.from ? rangeDate.from.toISOString().split('T')[0] : '';
  const rangeToStr   = rangeDate?.to   ? rangeDate.to.toISOString().split('T')[0]   : rangeFromStr;

  const { data: rangeData, isLoading: rangeLoading } = useQuery({
    queryKey: ['attendance', 'my-range', user?.id, rangeFromStr, rangeToStr],
    queryFn: () => attendanceApi.list({
      staffId: user?.id,
      from: rangeFromStr,
      to: rangeToStr,
      limit: 200,
    }).then((r) => r.data),
    enabled: !!user?.id && viewMode === 'RANGE' && !!rangeFromStr,
  });

  const rangeRecords = rangeData?.data || [];
  const rangePresent = rangeRecords.filter((r: any) => r.status === 'PRESENT').length;
  const rangeAbsent  = rangeRecords.filter((r: any) => r.status === 'ABSENT').length;
  const rangeHalfDay = rangeRecords.filter((r: any) => r.status === 'HALF_DAY').length;
  const rangeLeave   = rangeRecords.filter((r: any) => r.status === 'LEAVE').length;

  const attendanceList = (records?.data || []).filter((r: any) =>
    statusFilter === 'ALL' || r.status === statusFilter
  );

  const prevMonth = () => { if (month === 1) { setMonth(12); setYear((y) => y - 1); } else setMonth((m) => m - 1); };
  const nextMonth = () => { if (month === 12) { setMonth(1); setYear((y) => y + 1); } else setMonth((m) => m + 1); };

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}>
      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem', width: '100%', maxWidth: '100%', minWidth: 0 }}>
        {/* Controls Toolbar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          {/* View Mode Switcher */}
          <div style={{ display: 'flex', background: 'var(--bg-overlay)', border: '1px solid var(--border)', borderRadius: 8, padding: '3px' }}>
            <button
              onClick={() => setViewMode('MONTHLY')}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.35rem',
                padding: '0.35rem 0.75rem', borderRadius: 6, border: 'none',
                cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600,
                background: viewMode === 'MONTHLY' ? '#FFFFFF' : 'transparent',
                color: viewMode === 'MONTHLY' ? 'var(--accent, #6366f1)' : 'var(--text-muted)',
                boxShadow: viewMode === 'MONTHLY' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              <LayoutList size={13} /> Monthly View
            </button>
            <button
              onClick={() => setViewMode('RANGE')}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.35rem',
                padding: '0.35rem 0.75rem', borderRadius: 6, border: 'none',
                cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600,
                background: viewMode === 'RANGE' ? '#FFFFFF' : 'transparent',
                color: viewMode === 'RANGE' ? 'var(--accent, #6366f1)' : 'var(--text-muted)',
                boxShadow: viewMode === 'RANGE' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              <CalendarDays size={13} /> Date Range View
            </button>
          </div>

          {/* Month picker (only for MONTHLY mode) */}
          {viewMode === 'MONTHLY' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', background: 'var(--bg-overlay)', border: '1px solid var(--border)', borderRadius: 8, padding: '0.375rem 0.5rem' }}>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={prevMonth} style={{ width: 28, height: 28 }}>←</button>
              <span style={{ fontFamily: 'Outfit', fontWeight: 600, fontSize: '0.9rem', minWidth: 100, textAlign: 'center', color: 'var(--text-primary)' }}>
                {MONTH_NAMES[month - 1]} {year}
              </span>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={nextMonth} style={{ width: 28, height: 28 }}
                disabled={month === now.getMonth() + 1 && year === now.getFullYear()}>→</button>
            </div>
          )}
        </div>
        {/* ── View 1: Monthly View ───────────────────── */}
        {viewMode === 'MONTHLY' && (
          <>
            {/* Monthly summary chips */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
              {(['PRESENT', 'ABSENT', 'LEAVE', 'HALF_DAY'] as AttStatus[]).map((s) => (
                <motion.div key={s} whileHover={{ scale: 1.02 }}
                  onClick={() => setStatusFilter(statusFilter === s ? 'ALL' : s)}
                  style={{
                    padding: '0.875rem', borderRadius: 10, textAlign: 'center', cursor: 'pointer',
                    background: statusFilter === s ? `${STATUS_COLOR[s]}18` : 'rgba(0,105,92,0.06)',
                    border: `1px solid ${statusFilter === s ? STATUS_COLOR[s] + '50' : 'rgba(0,137,123,0.15)'}`,
                    transition: 'all 0.15s',
                  }}>
                  <div style={{ fontSize: '1.25rem', marginBottom: '0.2rem' }}>{STATUS_ICON[s]}</div>
                  <div style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.4rem', color: STATUS_COLOR[s] }}>
                    {summary?.[s.toLowerCase()] ?? 0}
                  </div>
                  <div style={{ fontSize: '0.65rem', opacity: 0.5, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {s.replace('_', ' ')}
                  </div>
                </motion.div>
              ))}
            </div>

            <div className="responsive-split-grid" style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}>
              {/* Left: Annual heatmap */}
              <div className="glass" style={{ padding: '1.125rem', borderRadius: 12, background: 'rgba(0,105,92,0.06)', border: '1px solid rgba(0,137,123,0.15)' }}>
                <p style={{ fontSize: '0.78rem', opacity: 0.5, marginBottom: '0.875rem', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Attendance — Past Year</p>
                {heatmap && (
                  <>
                    <CalendarHeatmap
                      startDate={new Date(new Date().setFullYear(new Date().getFullYear() - 1))}
                      endDate={new Date()}
                      values={heatmap}
                      classForValue={(v: any) => v ? `color-scale-${Math.min(v.value, 4)}` : 'color-scale-0'}
                      tooltipDataAttrs={(v: any) => v?.date ? { title: `${v.date}: ${v.status || ''}` } : {}}
                    />
                    <div style={{ display: 'flex', gap: '0.875rem', marginTop: '0.625rem', fontSize: '0.68rem', opacity: 0.35, flexWrap: 'wrap' }}>
                      {[['Absent', '#003D36'], ['Leave', '#00513F'], ['Late', '#00695C'], ['Half', '#00897B'], ['Present', '#4DB6AC']].map(([l, c]) => (
                        <div key={l as string} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                          <div style={{ width: 10, height: 10, borderRadius: 2, background: c as string }} />{l}
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {/* Salary deduction alert */}
                {summary?.salaryDeduction > 0 && (
                  <div style={{ marginTop: '1rem', padding: '0.625rem 0.75rem', borderRadius: 8, background: 'rgba(252,165,165,0.08)', border: '1px solid rgba(252,165,165,0.2)', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem' }}>
                    <AlertTriangle size={14} color="#FCA5A5" />
                    <span style={{ color: '#FCA5A5' }}>Estimated salary deduction: <strong>₹{summary.salaryDeduction?.toLocaleString('en-IN')}</strong></span>
                  </div>
                )}
              </div>

              {/* Right: Attendance record list */}
              <div className="glass" style={{ borderRadius: 12, overflow: 'hidden', background: 'rgba(0,105,92,0.06)', border: '1px solid rgba(0,137,123,0.15)' }}>
                <div style={{ padding: '0.875rem 1.125rem', borderBottom: '1px solid rgba(0,137,123,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>{MONTH_NAMES[month - 1]} {year} Records</span>
                  <span style={{ fontSize: '0.72rem', opacity: 0.4 }}>{attendanceList.length} entries</span>
                </div>
                <div style={{ maxHeight: 420, overflowY: 'auto' }}>
                  {isLoading
                    ? Array.from({ length: 8 }).map((_, i) => <div key={i} style={{ padding: '0.75rem 1rem', borderBottom: '1px solid rgba(0,137,123,0.08)' }}><div className="skeleton" style={{ height: 14, borderRadius: 4 }} /></div>)
                    : attendanceList.length === 0
                      ? <div style={{ textAlign: 'center', padding: '3rem', opacity: 0.3 }}>
                          {statusFilter !== 'ALL' ? 'No records with this status' : 'No attendance records for this month'}
                        </div>
                      : attendanceList.map((r: any) => (
                          <div key={r.id} style={{ padding: '0.75rem 1.125rem', borderBottom: '1px solid rgba(0,137,123,0.08)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <div style={{ fontSize: '1.25rem', flexShrink: 0 }}>{STATUS_ICON[r.status as AttStatus] || '—'}</div>
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>
                                  {new Date(r.date).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' })}
                                </span>
                                <span style={{ fontSize: '0.7rem', padding: '0.1rem 0.4rem', borderRadius: 99, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', background: `${STATUS_COLOR[r.status as AttStatus]}15`, color: STATUS_COLOR[r.status as AttStatus], border: `1px solid ${STATUS_COLOR[r.status as AttStatus]}30` }}>
                                  {r.status}
                                </span>
                              </div>
                              <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.72rem', opacity: 0.45, marginTop: '0.15rem' }}>
                                {r.checkIn && <span>In: {new Date(r.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
                                {r.checkOut && <span>Out: {new Date(r.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
                                <span>via {r.method}</span>
                              </div>
                            </div>
                          </div>
                        ))
                  }
                </div>
              </div>
            </div>
          </>
        )}

        {/* ── View 2: Custom Date Range View ─────────── */}
        {viewMode === 'RANGE' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Quick Presets */}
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
                fontSize: '0.8rem', fontWeight: 600, color: 'var(--accent, #6366f1)',
                background: 'rgba(99,102,241,0.08)', padding: '0.35rem 0.75rem',
                borderRadius: 6, border: '1px solid rgba(99,102,241,0.2)',
              }}>
                <CalendarIcon size={14} />
                <span>
                  {rangeDate?.from ? rangeDate.from.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Today'}
                  {' → '}
                  {rangeDate?.to ? rangeDate.to.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : (rangeDate?.from ? rangeDate.from.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Today')}
                </span>
              </div>
            </div>

            {/* Split layout: Calendar on Left, Range records on Right */}
            <div className="calendar-split-grid">
              {/* Left: Calendar & Stats */}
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
                    Pick dates to inspect your attendance shifts
                  </div>
                </div>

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
                    My Range Attendance
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                    <div style={{ background: 'rgba(74,222,128,0.1)', padding: '0.625rem', borderRadius: 8, border: '1px solid rgba(74,222,128,0.25)' }}>
                      <div style={{ fontSize: '0.65rem', color: '#16A34A', fontWeight: 600 }}>Days Present</div>
                      <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#16A34A', fontFamily: 'Outfit', marginTop: '0.15rem' }}>
                        {rangePresent}
                      </div>
                    </div>
                    <div style={{ background: 'rgba(252,165,165,0.1)', padding: '0.625rem', borderRadius: 8, border: '1px solid rgba(252,165,165,0.25)' }}>
                      <div style={{ fontSize: '0.65rem', color: '#DC2626', fontWeight: 600 }}>Days Absent</div>
                      <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#DC2626', fontFamily: 'Outfit', marginTop: '0.15rem' }}>
                        {rangeAbsent}
                      </div>
                    </div>
                  </div>
                  <div style={{
                    padding: '0.625rem', borderRadius: 8,
                    background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.2)',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Attendance Rate:</span>
                    <span style={{ fontSize: '1.05rem', fontWeight: 800, fontFamily: 'Outfit', color: '#4F46E5' }}>
                      {rangeRecords.length > 0 ? `${Math.round((rangePresent / rangeRecords.length) * 100)}%` : '—'}
                    </span>
                  </div>
                  {rangeHalfDay > 0 && (
                    <div style={{ fontSize: '0.75rem', color: '#D97706', display: 'flex', justifyContent: 'space-between' }}>
                      <span>Half Days:</span>
                      <span style={{ fontWeight: 700 }}>{rangeHalfDay} shifts</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Records in Range */}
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
                <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border)' }}>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                    My Shifts In Selected Period
                  </h3>
                  <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', margin: 0 }}>
                    Showing {rangeRecords.length} shifts recorded
                  </p>
                </div>

                <div style={{ maxHeight: 520, overflowY: 'auto' }}>
                  {rangeLoading ? (
                    Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} style={{ padding: '0.875rem 1.25rem', borderBottom: '1px solid var(--border)' }}>
                        <div className="skeleton" style={{ height: 20, borderRadius: 4 }} />
                      </div>
                    ))
                  ) : rangeRecords.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '3.5rem 1rem', color: 'var(--text-disabled)' }}>
                      <CalendarIcon size={36} style={{ margin: '0 auto 0.75rem', opacity: 0.3, color: 'var(--accent, #6366f1)' }} />
                      <div style={{ fontWeight: 600, fontSize: '0.925rem', color: 'var(--text-secondary)' }}>
                        No shifts found in this date range
                      </div>
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                        Select a different date range or click "Past 14 Days" above
                      </p>
                    </div>
                  ) : (
                    rangeRecords.map((r: any) => (
                      <div key={r.id} style={{
                        padding: '0.875rem 1.25rem', borderBottom: '1px solid var(--border)',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem',
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <div style={{ fontSize: '1.25rem', flexShrink: 0 }}>{STATUS_ICON[r.status as AttStatus] || '—'}</div>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <span style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--text-primary)' }}>
                                {new Date(r.date).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                              </span>
                              <span style={{
                                fontSize: '0.68rem', padding: '1px 7px', borderRadius: 99, fontWeight: 700,
                                textTransform: 'uppercase', letterSpacing: '0.05em',
                                background: `${STATUS_COLOR[r.status as AttStatus]}18`,
                                color: STATUS_COLOR[r.status as AttStatus],
                                border: `1px solid ${STATUS_COLOR[r.status as AttStatus]}35`,
                              }}>
                                {r.status}
                              </span>
                            </div>
                            <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                              {r.checkIn && <span>In: {new Date(r.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
                              {r.checkOut && <span>Out: {new Date(r.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
                              <span>via {r.method}</span>
                            </div>
                          </div>
                        </div>

                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
