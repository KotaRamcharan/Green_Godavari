import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { useState } from 'react';
import { Clock, CheckCircle, Calendar, AlertTriangle } from 'lucide-react';
import CalendarHeatmap from 'react-calendar-heatmap';
import 'react-calendar-heatmap/dist/styles.css';
import { attendanceApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
type AttStatus = 'PRESENT' | 'LATE' | 'ABSENT' | 'LEAVE' | 'HALF_DAY';
const STATUS_COLOR: Record<AttStatus, string> = {
  PRESENT: '#4ADE80', LATE: '#FCD34D', ABSENT: '#FCA5A5', LEAVE: '#C084FC', HALF_DAY: '#60A5FA',
};
const STATUS_ICON: Record<AttStatus, string> = {
  PRESENT: '✅', LATE: '⏰', ABSENT: '❌', LEAVE: '🏖', HALF_DAY: '🌓',
};

export default function StaffAttendance() {
  const { user } = useAuthStore();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [statusFilter, setStatusFilter] = useState('ALL');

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

  const attendanceList = (records?.data || []).filter((r: any) =>
    statusFilter === 'ALL' || r.status === statusFilter
  );

  const prevMonth = () => { if (month === 1) { setMonth(12); setYear((y) => y - 1); } else setMonth((m) => m - 1); };
  const nextMonth = () => { if (month === 12) { setMonth(1); setYear((y) => y + 1); } else setMonth((m) => m + 1); };

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1>📋 My Attendance</h1>
            <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>
              Personal attendance history · Leave balance · Calendar view
            </p>
          </div>
          {/* Month picker */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, padding: '0.375rem 0.5rem' }}>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={prevMonth} style={{ width: 28, height: 28 }}>←</button>
            <span style={{ fontFamily: 'Outfit', fontWeight: 600, fontSize: '0.9rem', minWidth: 100, textAlign: 'center' }}>
              {MONTH_NAMES[month - 1]} {year}
            </span>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={nextMonth} style={{ width: 28, height: 28 }}
              disabled={month === now.getMonth() + 1 && year === now.getFullYear()}>→</button>
          </div>
        </div>
      </div>

      <div className="page-body">
        {/* Monthly summary chips */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.75rem', marginBottom: '1.25rem' }}>
          {(['PRESENT', 'LATE', 'ABSENT', 'LEAVE', 'HALF_DAY'] as AttStatus[]).map((s) => (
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

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '1.25rem', alignItems: 'start' }}>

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
      </div>
    </div>
  );
}
