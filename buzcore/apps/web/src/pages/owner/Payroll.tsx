import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Loader2, Download, Users, CreditCard, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { payrollApi, usersApi } from '@/lib/api';

const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

function PayslipRow({ record, onGeneratePDF }: any) {
  const netPay = record.grossSalary - record.deductions - record.taxAmount;
  return (
    <tr>
      <td>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
          <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(135deg, #5C6BC0, #1A237E)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.7rem', flexShrink: 0 }}>
            {record.staff?.firstName?.[0]}{record.staff?.lastName?.[0]}
          </div>
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{record.staff?.firstName} {record.staff?.lastName}</div>
            <div style={{ fontSize: '0.72rem', opacity: 0.5 }}>{record.staff?.designation || 'Staff'}</div>
          </div>
        </div>
      </td>
      <td style={{ textAlign: 'right', fontWeight: 600 }}>₹{record.grossSalary?.toLocaleString('en-IN')}</td>
      <td style={{ textAlign: 'right', color: '#FCA5A5' }}>₹{record.deductions?.toLocaleString('en-IN')}</td>
      <td style={{ textAlign: 'right', color: '#FCD34D' }}>₹{record.taxAmount?.toLocaleString('en-IN')}</td>
      <td style={{ textAlign: 'right', fontFamily: 'Outfit', fontWeight: 800, fontSize: '1rem', color: '#4ADE80' }}>
        ₹{netPay?.toLocaleString('en-IN')}
      </td>
      <td style={{ opacity: 0.6, fontSize: '0.82rem' }}>{record.workingDays} days</td>
      <td style={{ opacity: 0.6, fontSize: '0.82rem' }}>{record.presentDays} present</td>
      <td>
        <span className={`badge ${record.status === 'PAID' ? 'badge-green' : record.status === 'PROCESSING' ? 'badge-yellow' : 'badge-blue'}`}>
          {record.status}
        </span>
      </td>
      <td>
        <div style={{ display: 'flex', gap: '0.375rem' }}>
          <button className="btn btn-ghost btn-sm btn-icon" title="Download Payslip" onClick={() => onGeneratePDF(record.id)}>
            <Download size={13} />
          </button>
        </div>
      </td>
    </tr>
  );
}

export default function PayrollPage() {
  const qc = useQueryClient();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [bulkLoading, setBulkLoading] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['payroll', month, year],
    queryFn: () => payrollApi.list({ month, year }).then((r) => r.data),
  });

  const { data: staffData } = useQuery({
    queryKey: ['users', 'list-all'],
    queryFn: () => usersApi.list({ limit: 100, isActive: true }).then((r) => r.data),
  });

  const bulkCalc = async () => {
    setBulkLoading(true);
    try {
      await payrollApi.bulkCalculate(month, year);
      refetch();
    } catch (err: any) { alert(err.response?.data?.error || 'Bulk calculation failed'); }
    finally { setBulkLoading(false); }
  };

  const genPDF = async (id: string) => {
    try { await payrollApi.generatePayslip(id); alert('Payslip queued for PDF generation. Will be emailed.'); }
    catch { alert('Failed to generate'); }
  };

  const records = data?.data || [];
  const totalGross = records.reduce((s: number, r: any) => s + (r.grossSalary || 0), 0);
  const totalNet   = records.reduce((s: number, r: any) => s + (r.grossSalary - r.deductions - r.taxAmount || 0), 0);
  const totalDeduct = records.reduce((s: number, r: any) => s + (r.deductions || 0), 0);

  const prevMonth = () => { if (month === 1) { setMonth(12); setYear((y) => y - 1); } else setMonth((m) => m - 1); };
  const nextMonth = () => { if (month === 12) { setMonth(1); setYear((y) => y + 1); } else setMonth((m) => m + 1); };

  const staffCount = staffData?.data?.length || 0;
  const processed = records.length;

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1>💳 Payroll</h1>
            <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>
              Auto-calculated from attendance · Bulk process · PDF payslips
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.625rem', alignItems: 'center' }}>
            {/* Month navigator */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, padding: '0.375rem 0.5rem' }}>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={prevMonth} style={{ width: 28, height: 28 }}><ChevronLeft size={14} /></button>
              <span style={{ fontFamily: 'Outfit', fontWeight: 600, fontSize: '0.9rem', minWidth: 90, textAlign: 'center' }}>
                {MONTH_NAMES[month - 1]} {year}
              </span>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={nextMonth} style={{ width: 28, height: 28 }} disabled={month === now.getMonth() + 1 && year === now.getFullYear()}>
                <ChevronRight size={14} />
              </button>
            </div>
            <button className="btn btn-primary-owner" onClick={bulkCalc} disabled={bulkLoading}>
              {bulkLoading ? <Loader2 size={16} className="animate-spin" /> : <><CalendarDays size={16} /> Run Payroll</>}
            </button>
          </div>
        </div>
      </div>

      <div className="page-body">
        {/* Summary cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.875rem', marginBottom: '1.25rem' }}>
          {[
            { label: 'Staff Processed', value: `${processed} / ${staffCount}`, icon: Users, color: '#9FA8DA' },
            { label: 'Total Gross', value: `₹${totalGross.toLocaleString('en-IN')}`, icon: CreditCard, color: '#60A5FA' },
            { label: 'Total Deductions', value: `₹${totalDeduct.toLocaleString('en-IN')}`, icon: CreditCard, color: '#FCA5A5' },
            { label: 'Total Net Payable', value: `₹${totalNet.toLocaleString('en-IN')}`, icon: CreditCard, color: '#4ADE80' },
          ].map(({ label, value, icon: Icon, color }) => (
            <motion.div key={label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className="glass-owner" style={{ padding: '1rem 1.25rem', borderColor: `${color}25` }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: '0.7rem', opacity: 0.5, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.25rem' }}>{label}</div>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800, fontFamily: 'Outfit', color }}>{value}</div>
                </div>
                <Icon size={20} color={color} style={{ opacity: 0.6 }} />
              </div>
            </motion.div>
          ))}
        </div>

        {/* Not processed banner */}
        {processed === 0 && !isLoading && (
          <div style={{ padding: '1rem', borderRadius: 10, marginBottom: '1rem', background: 'rgba(92,107,192,0.1)', border: '1px solid rgba(92,107,192,0.25)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <CalendarDays size={18} color="#9FA8DA" />
            <div style={{ fontSize: '0.875rem', opacity: 0.8 }}>
              No payroll records for <strong>{MONTH_NAMES[month - 1]} {year}</strong>. Click <strong>Run Payroll</strong> to calculate salaries from attendance.
            </div>
          </div>
        )}

        {/* Table */}
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th style={{ textAlign: 'right' }}>Gross</th>
                <th style={{ textAlign: 'right' }}>Deductions</th>
                <th style={{ textAlign: 'right' }}>Tax (TDS)</th>
                <th style={{ textAlign: 'right' }}>Net Pay</th>
                <th>Working Days</th>
                <th>Present</th>
                <th>Status</th>
                <th>Payslip</th>
              </tr>
            </thead>
            <tbody>
              {isLoading
                ? Array.from({ length: 6 }).map((_, i) => <tr key={i}><td colSpan={9}><div className="skeleton" style={{ height: 14, borderRadius: 4 }} /></td></tr>)
                : records.length === 0
                  ? <tr><td colSpan={9} style={{ textAlign: 'center', padding: '3rem', opacity: 0.4 }}>
                      No payroll records. Run payroll to generate.
                    </td></tr>
                  : records.map((r: any) => <PayslipRow key={r.id} record={r} onGeneratePDF={genPDF} />)
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
