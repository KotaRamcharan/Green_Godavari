import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import { Download, CreditCard, ChevronDown } from 'lucide-react';
import { payrollApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import CalendarHeatmap from 'react-calendar-heatmap';
import 'react-calendar-heatmap/dist/styles.css';
import { attendanceApi } from '@/lib/api';

const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

type Status = 'PRESENT' | 'LATE' | 'ABSENT' | 'LEAVE' | 'HALF_DAY';
const STATUS_COLOR: Record<Status, string> = {
  PRESENT: '#4ADE80', LATE: '#FCD34D', ABSENT: '#FCA5A5', LEAVE: '#C084FC', HALF_DAY: '#60A5FA',
};

export default function StaffPayslips() {
  const { user } = useAuthStore();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  const { data: payrollList, isLoading: payLoading } = useQuery({
    queryKey: ['payroll', 'my', month, year],
    queryFn: () => payrollApi.list({ month, year, selfOnly: true }).then((r) => r.data),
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

  const records = payrollList?.data || [];
  const latest = records[0];

  const prevMonth = () => { if (month === 1) { setMonth(12); setYear((y) => y - 1); } else setMonth((m) => m - 1); };
  const nextMonth = () => { if (month === 12) { setMonth(1); setYear((y) => y + 1); } else setMonth((m) => m + 1); };

  const handleDownload = async (id: string) => {
    try {
      const res = await payrollApi.downloadPayslip(id);
      window.open(res.data.url, '_blank');
    } catch { alert('Payslip PDF not ready. Please try again later.'); }
  };

  return (
    <div>
      <div className="page-header">
        <h1>💳 My Payslips</h1>
        <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>
          Monthly salary slips · Attendance-based deductions
        </p>
      </div>

      <div className="page-body">
        {/* Month picker */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', marginBottom: '1.25rem', width: 'fit-content', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, padding: '0.375rem 0.5rem' }}>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={prevMonth} style={{ width: 28, height: 28 }}>←</button>
          <span style={{ fontFamily: 'Outfit', fontWeight: 600, fontSize: '0.9rem', minWidth: 100, textAlign: 'center' }}>
            {MONTH_NAMES[month - 1]} {year}
          </span>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={nextMonth} style={{ width: 28, height: 28 }} disabled={month === now.getMonth() + 1 && year === now.getFullYear()}>→</button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '1.25rem', alignItems: 'start' }}>

          {/* Left: Payslip card */}
          <div>
            {payLoading ? (
              <div className="skeleton" style={{ height: 300, borderRadius: 12 }} />
            ) : !latest ? (
              <div className="glass" style={{ padding: '2.5rem', textAlign: 'center', opacity: 0.3, borderRadius: 12, background: 'rgba(0,105,92,0.06)' }}>
                <CreditCard size={40} style={{ margin: '0 auto 1rem', display: 'block' }} />
                <p>No payslip for {MONTH_NAMES[month - 1]} {year}</p>
                <p style={{ fontSize: '0.78rem', marginTop: '0.375rem' }}>Your manager hasn't processed payroll yet.</p>
              </div>
            ) : (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                className="glass" style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid rgba(0,137,123,0.2)', background: 'rgba(0,105,92,0.08)' }}>
                {/* Payslip header */}
                <div style={{ padding: '1.25rem', background: 'linear-gradient(135deg, rgba(0,105,92,0.3), rgba(0,77,64,0.4))', borderBottom: '1px solid rgba(0,137,123,0.2)' }}>
                  <div style={{ fontSize: '0.7rem', opacity: 0.5, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.25rem' }}>
                    {MONTH_NAMES[latest.month - 1]} {latest.year} · Payslip
                  </div>
                  <div style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '2rem', color: '#4ADE80' }}>
                    ₹{(latest.grossSalary - latest.deductions - latest.taxAmount).toLocaleString('en-IN')}
                  </div>
                  <div style={{ fontSize: '0.78rem', opacity: 0.5, marginTop: '0.25rem' }}>Net Pay</div>
                </div>

                {/* Breakdown */}
                <div style={{ padding: '1rem 1.25rem' }}>
                  {[
                    { label: 'Gross Salary', value: latest.grossSalary, color: '#9FA8DA' },
                    { label: `Deductions (${latest.absentDays || 0} absent, ${latest.lateDays || 0} late)`, value: -latest.deductions, color: '#FCA5A5' },
                    { label: 'TDS / Tax', value: -latest.taxAmount, color: '#FCD34D' },
                  ].map(({ label, value, color }) => (
                    <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid rgba(255,255,255,0.05)', fontSize: '0.875rem' }}>
                      <span style={{ opacity: 0.65 }}>{label}</span>
                      <span style={{ fontWeight: 600, color }}>{value < 0 ? '-' : ''}₹{Math.abs(value).toLocaleString('en-IN')}</span>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.625rem 0', fontSize: '1rem', fontWeight: 700, marginTop: '0.25rem' }}>
                    <span>Net Pay</span>
                    <span style={{ color: '#4ADE80', fontFamily: 'Outfit' }}>₹{(latest.grossSalary - latest.deductions - latest.taxAmount).toLocaleString('en-IN')}</span>
                  </div>

                  {/* Attendance sub-summary */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', marginTop: '0.75rem', padding: '0.75rem', borderRadius: 8, background: 'rgba(0,0,0,0.15)' }}>
                    {[
                      { label: 'Working Days', value: latest.workingDays },
                      { label: 'Present', value: latest.presentDays, color: '#4ADE80' },
                      { label: 'Absent', value: latest.absentDays, color: '#FCA5A5' },
                    ].map(({ label, value, color }) => (
                      <div key={label} style={{ textAlign: 'center' }}>
                        <div style={{ fontFamily: 'Outfit', fontWeight: 700, fontSize: '1.1rem', color: color || '#fff' }}>{value ?? 0}</div>
                        <div style={{ fontSize: '0.65rem', opacity: 0.4 }}>{label}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Status + download */}
                <div style={{ padding: '0.875rem 1.25rem', borderTop: '1px solid rgba(0,137,123,0.15)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className={`badge ${latest.status === 'PAID' ? 'badge-green' : 'badge-blue'}`}>{latest.status}</span>
                  <button className="btn btn-ghost btn-sm" onClick={() => handleDownload(latest.id)}>
                    <Download size={14} /> Download PDF
                  </button>
                </div>
              </motion.div>
            )}

            {/* Previous payslips list */}
            {records.length > 1 && (
              <div style={{ marginTop: '0.875rem' }}>
                <p style={{ fontSize: '0.78rem', opacity: 0.4, marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Previous Payslips</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
                  {records.slice(1).map((r: any) => (
                    <div key={r.id} className="glass" style={{ padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderRadius: 8, background: 'rgba(0,105,92,0.04)' }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{MONTH_NAMES[r.month - 1]} {r.year}</div>
                        <div style={{ fontSize: '0.72rem', opacity: 0.45 }}>₹{(r.grossSalary - r.deductions - r.taxAmount).toLocaleString('en-IN')} net</div>
                      </div>
                      <button className="btn btn-ghost btn-sm btn-icon" onClick={() => handleDownload(r.id)}><Download size={13} /></button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Attendance heatmap + summary */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            {/* Monthly summary chips */}
            {summary && (
              <div className="glass" style={{ padding: '1rem', borderRadius: 12, background: 'rgba(0,105,92,0.06)', border: '1px solid rgba(0,137,123,0.15)' }}>
                <p style={{ fontSize: '0.78rem', opacity: 0.5, marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                  {MONTH_NAMES[month - 1]} Summary
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.5rem' }}>
                  {(['PRESENT', 'LATE', 'ABSENT', 'LEAVE', 'HALF_DAY'] as Status[]).map((s) => (
                    <div key={s} style={{ textAlign: 'center', padding: '0.5rem', borderRadius: 8, background: `${STATUS_COLOR[s]}10`, border: `1px solid ${STATUS_COLOR[s]}20` }}>
                      <div style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.2rem', color: STATUS_COLOR[s] }}>
                        {summary[s.toLowerCase()] ?? 0}
                      </div>
                      <div style={{ fontSize: '0.58rem', opacity: 0.5, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{s.replace('_', ' ')}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Annual heatmap */}
            {heatmap && (
              <div className="glass" style={{ padding: '1.125rem', borderRadius: 12, background: 'rgba(0,105,92,0.06)', border: '1px solid rgba(0,137,123,0.15)' }}>
                <p style={{ fontSize: '0.78rem', opacity: 0.5, marginBottom: '0.875rem', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Attendance — Past Year</p>
                <CalendarHeatmap
                  startDate={new Date(new Date().setFullYear(new Date().getFullYear() - 1))}
                  endDate={new Date()}
                  values={heatmap}
                  classForValue={(v: any) => v ? `color-scale-${Math.min(v.value, 4)}` : 'color-scale-0'}
                  tooltipDataAttrs={(v: any) => v?.date ? { title: `${v.date}: ${v.status || 'No record'}` } : {}}
                />
                <div style={{ display: 'flex', gap: '1rem', marginTop: '0.625rem', fontSize: '0.68rem', opacity: 0.35, flexWrap: 'wrap' }}>
                  {[['Absent', '#003D36'], ['Leave', '#00513F'], ['Late', '#00695C'], ['Half', '#00897B'], ['Present', '#4DB6AC']].map(([l, c]) => (
                    <div key={l as string} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <div style={{ width: 10, height: 10, borderRadius: 2, background: c as string }} />{l}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
