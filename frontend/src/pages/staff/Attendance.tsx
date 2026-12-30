import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import MonthView from './MonthView';
import { attendanceApi } from '@/lib';
import { useAuthStore } from '@/stores';

export default function StaffAttendance() {
  const { user } = useAuthStore();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [statusFilter, setStatusFilter] = useState('ALL');

  const daysInMonth = new Date(year, month, 0).getDate();
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
  const isCurrentOrFuture =
    year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);

  const { data: records, isLoading } = useQuery({
    queryKey: ['attendance', 'my', month, year],
    queryFn: () =>
      attendanceApi
        .list({
          staffId: user?.id,
          from: `${monthPrefix}-01`,
          to: `${monthPrefix}-${String(daysInMonth).padStart(2, '0')}`,
          limit: 100,
        })
        .then((r) => r.data),
    enabled: !!user?.id,
  });

  const { data: summary } = useQuery({
    queryKey: ['attendance', 'summary', user?.id, month, year],
    queryFn: () => attendanceApi.summary(user!.id, month, year).then((r) => r.data),
    enabled: !!user?.id,
  });

  const shiftMonth = (delta: number) => {
    const dt = new Date(year, month - 1 + delta, 1);
    setYear(dt.getFullYear());
    setMonth(dt.getMonth() + 1);
  };

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'clip' }}>
      <div
        className="page-body"
        style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', width: '100%', maxWidth: 540, margin: '0 auto', minWidth: 0 }}
      >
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
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
          >
            <ChevronLeft size={16} />
          </button>

          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '0.96rem', color: 'var(--text-primary)' }}>
            {monthLabel}
          </div>

          <button
            type="button"
            className="gg-icon-btn"
            style={{ width: 32, height: 32 }}
            onClick={() => shiftMonth(1)}
            disabled={isCurrentOrFuture}
            aria-label="Next month"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <MonthView
          records={records?.data || []}
          summary={summary}
          month={month}
          year={year}
          filter={statusFilter}
          setFilter={setStatusFilter}
          loading={isLoading}
        />
      </div>
    </div>
  );
}
