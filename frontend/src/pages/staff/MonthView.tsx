import { useEffect, useState } from 'react';
import {
  ATTENDANCE_TILE_META as STATUS_META,
  ATTENDANCE_LEGEND,
  getAttendanceDayTileStyle as getDayTileStyle,
} from '@/features/attendance';
import { toLocalDateStr } from '@/lib';

const formatTime = (v?: string) =>
  v ? new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

const formatDateShort = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
};

export default function MonthView({ records, summary, month, year, filter, setFilter, loading }: any) {
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  useEffect(() => setPickedDay(null), [month, year]);

  if (loading) return <div className="skeleton" style={{ height: 280, borderRadius: 14 }} />;

  const todayStr = toLocalDateStr(new Date());
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstWeekday = new Date(year, month - 1, 1).getDay();

  const dayMap = new Map<string, any>();
  (records || []).forEach((r: any) => {
    const key = String(r.date).slice(0, 10);
    if (!dayMap.has(key)) dayMap.set(key, r);
  });

  const recs = Array.from(dayMap.values());
  const full = recs.filter((r) => r.status === 'PRESENT').length;
  const late = recs.filter((r) => r.status === 'LATE').length;
  const half = recs.filter((r) => r.status === 'HALF_DAY').length;
  const leave = recs.filter((r) => r.status === 'LEAVE').length;
  const absent = recs.filter((r) => r.status === 'ABSENT').length;
  const marked = recs.length;
  const effectiveDays = full + late + half * 0.5;
  const rate = marked > 0 ? Math.round((effectiveDays / marked) * 100) : 0;

  const selectedRec = pickedDay ? dayMap.get(pickedDay) : undefined;

  const filterChips = [
    { key: 'PRESENT', label: `P ${full}`, color: 'var(--success)', bg: 'var(--success-bg)' },
    ...(late > 0 ? [{ key: 'LATE', label: `LT ${late}`, color: 'var(--warning)', bg: 'var(--warning-bg)' }] : []),
    { key: 'HALF_DAY', label: `½ ${half}`, color: 'var(--info)', bg: 'var(--info-bg)' },
    { key: 'LEAVE', label: `LV ${leave}`, color: 'var(--plum)', bg: 'var(--plum-subtle)' },
    { key: 'ABSENT', label: `A ${absent}`, color: 'var(--error)', bg: 'var(--error-bg)' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
      {/* Pattern Legend */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.68rem', color: 'var(--text-secondary)', fontWeight: 700, padding: '0.05rem 0.2rem' }}>
        {ATTENDANCE_LEGEND.map((item) => (
          <span key={item.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 12, height: 12, borderRadius: 3.5, display: 'inline-block', boxSizing: 'border-box', ...item.swatch }} />
            {item.label}
          </span>
        ))}
      </div>

      {/* Main Calendar Card */}
      <div
        style={{
          background: 'var(--bg-raised)',
          border: '1px solid var(--border)',
          borderRadius: 14,
          boxShadow: 'var(--shadow-xs)',
          padding: '0.68rem 0.72rem 0.72rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.55rem',
        }}
      >
        {/* Top Row: Filterable Counts + Attendance % */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
            {filterChips.map((chip) => {
              const active = filter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(active ? 'ALL' : chip.key)}
                  style={{
                    height: 26,
                    padding: '0 0.52rem',
                    borderRadius: 99,
                    border: `${chip.key === 'LEAVE' && !active ? '1px dashed' : '1px solid'} ${active ? chip.color : `${chip.color}45`}`,
                    background: active ? chip.color : chip.bg,
                    color: active ? '#FFFFFF' : chip.color,
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '0.92rem', color: 'var(--accent)', whiteSpace: 'nowrap' }}>
            {marked > 0 ? `${rate}%` : '—'}
          </div>
        </div>

        {/* Calendar Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, textAlign: 'center' }}>
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
            <div key={i} style={{ fontSize: '0.64rem', fontWeight: 700, color: 'var(--text-muted)', paddingBottom: 2 }}>
              {d}
            </div>
          ))}

          {Array.from({ length: firstWeekday }, (_, i) => (
            <div key={`pad-${i}`} />
          ))}

          {Array.from({ length: daysInMonth }, (_, idx) => {
            const dayNum = idx + 1;
            const dateKey = `${monthPrefix}-${String(dayNum).padStart(2, '0')}`;
            const rec = dayMap.get(dateKey);
            const meta = rec ? STATUS_META[rec.status] : undefined;
            const isToday = dateKey === todayStr;
            const isFuture = dateKey > todayStr;
            const isSelected = pickedDay === dateKey;
            const dimmed = filter !== 'ALL' && rec?.status !== filter;

            return (
              <button
                key={dateKey}
                type="button"
                onClick={() => setPickedDay(isSelected ? null : dateKey)}
                aria-label={`${formatDateShort(dateKey)} ${meta ? meta.label : 'Not marked'}`}
                style={{
                  ...getDayTileStyle(rec?.status, isToday, isFuture, isSelected),
                  ...(dimmed ? { opacity: 0.22 } : null),
                }}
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

        {/* Selected Day Details (Read-Only) */}
        {pickedDay ? (
          <div
            style={{
              padding: '0.5rem 0.65rem',
              borderRadius: 10,
              background: selectedRec ? (STATUS_META[selectedRec.status]?.bg || 'var(--bg-overlay)') : 'var(--bg-overlay)',
              border: `1px solid ${selectedRec ? `${STATUS_META[selectedRec.status]?.color || 'var(--border)'}40` : 'var(--border)'}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                {formatDateShort(pickedDay)}
              </span>
              <span
                style={{
                  fontSize: '0.66rem',
                  fontWeight: 800,
                  padding: '1px 6px',
                  borderRadius: 99,
                  background: selectedRec ? STATUS_META[selectedRec.status]?.color : 'var(--border-strong)',
                  color: '#FFFFFF',
                }}
              >
                {selectedRec ? (STATUS_META[selectedRec.status]?.label || selectedRec.status) : 'Not marked'}
              </span>
            </div>
            {selectedRec && (
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                {[
                  selectedRec.checkIn ? `In: ${formatTime(selectedRec.checkIn)}` : '',
                  selectedRec.checkOut ? `Out: ${formatTime(selectedRec.checkOut)}` : '',
                  selectedRec.notes || '',
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Recorded'}
              </div>
            )}
          </div>
        ) : (
          <div style={{ fontSize: '0.69rem', color: 'var(--text-muted)', textAlign: 'center' }}>
            Tap any date to view details
          </div>
        )}

        {/* Footer Summary */}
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
          <span>Marked: <strong style={{ color: 'var(--text-primary)' }}>{marked}</strong> / {daysInMonth} days</span>
          <span>Effective: <strong style={{ color: 'var(--text-primary)' }}>{effectiveDays}d</strong></span>
        </div>

        {summary?.salaryDeduction > 0 && (
          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--error)', textAlign: 'right' }}>
            Estimated deduction: ₹{summary.salaryDeduction.toLocaleString('en-IN')}
          </div>
        )}
      </div>
    </div>
  );
}
