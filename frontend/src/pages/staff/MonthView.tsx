import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import CalendarHeatmap from 'react-calendar-heatmap';

const KINDS = [['PRESENT', 'Present', '#49751D'], ['HALF_DAY', 'Half day', '#A66F00'], ['LEAVE', 'Leave', '#7C5CBF'], ['ABSENT', 'Absent', '#C0392B']];
const time = (v?: string) => (v ? new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'not recorded');

export default function MonthView({ records, summary, heatmap, month, year, filter, setFilter, loading }: any) {
  const [day, setDay] = useState<number | null>(null);
  useEffect(() => setDay(null), [month, year]);
  const byDay = new Map<number, any>(records.map((r: any) => [Number(String(r.date).slice(8, 10)), r]));
  const count = (k: string) => {
    if (k === 'HALF_DAY') return summary?.halfDay ?? 0;
    return summary?.[k.toLowerCase()] ?? 0;
  };
  const marked = KINDS.reduce((n, [k]) => n + count(k), 0);
  const share = marked ? (count('PRESENT') + count('HALF_DAY') / 2) / marked : 0;
  const picked = day ? byDay.get(day) : null;
  if (loading) return <div className="skeleton" style={{ height: 320 }} />;
  return (
    <>
      <svg viewBox="0 0 120 120" className="gg-ring" role="img" aria-label={`${Math.round(share * 100)}% attendance`}>
        <circle cx="60" cy="60" r="52" />
        <motion.circle key={`${month}-${year}-${share}`} cx="60" cy="60" r="52" initial={{ pathLength: 0 }} animate={{ pathLength: share }} transition={{ duration: 1.1, ease: 'easeOut' }} />
        <text x="60" y="69">{Math.round(share * 100)}%</text>
      </svg>
      <div className="gg-choice" style={{ justifyContent: 'center' }}>
        {KINDS.map(([k, label]) => (
          <button key={k} aria-pressed={filter === k} onClick={() => setFilter(filter === k ? 'ALL' : k)}>{label} {count(k)}</button>
        ))}
      </div>
      <div className="gg-cal">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <small key={i}>{d}</small>)}
        {Array.from({ length: new Date(year, month - 1, 1).getDay() }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: new Date(year, month, 0).getDate() }, (_, i) => {
          const r = byDay.get(i + 1);
          const color = KINDS.find(([k]) => k === r?.status)?.[2];
          return (
            <motion.button key={`${month}-${i}`} initial={{ scale: 0 }} animate={{ scale: day === i + 1 ? 1.15 : 1 }} transition={{ delay: i * 0.012, type: 'spring', stiffness: 400 }}
              onClick={() => setDay(i + 1)} aria-label={`Day ${i + 1} ${r?.status ?? 'not marked'}`}
              style={{ ...(color && { background: color, color: '#fff' }), opacity: filter === 'ALL' || r?.status === filter ? 1 : 0.2 }}>{i + 1}</motion.button>
          );
        })}
      </div>
      {day && (
        <motion.div key={day} className="stat-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <strong>{new Date(year, month - 1, day).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</strong>
          <div>{picked ? `${picked.status.replace('_', ' ')}. In: ${time(picked.checkIn)}. Out: ${time(picked.checkOut)}. Via ${picked.method}.` : 'Not marked.'}</div>
        </motion.div>
      )}
      {summary?.salaryDeduction > 0 && <p style={{ color: '#C0392B' }}>Estimated salary deduction: ₹{summary.salaryDeduction.toLocaleString('en-IN')}</p>}
      {heatmap && (
        <div className="stat-card">
          <p>Past year</p>
          <CalendarHeatmap startDate={new Date(new Date().setFullYear(new Date().getFullYear() - 1))} endDate={new Date()} values={heatmap}
            classForValue={(v: any) => `color-scale-${v ? Math.min(v.value, 4) : 0}`} />
        </div>
      )}
    </>
  );
}
