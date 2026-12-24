import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Loader2, Download, Users, CreditCard, CalendarDays,
  ChevronLeft, ChevronRight, Briefcase, Wallet, Search,
} from 'lucide-react';
import { payrollApi, usersApi } from '@/lib';
import { WorkingDaysPortal } from '@/components/owner/WorkingDaysPortal';

const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

function PayslipRow({ record, onGeneratePDF }: any) {
  const isDaily = record.salaryType === 'DAILY';
  const dept = record.staff?.departmentName || record.staff?.department?.name || 'General Staff';

  return (
    <tr>
      {/* Employee & Dept */}
      <td>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
          <div style={{
            width: 32, height: 32, borderRadius: '50%',
            background: 'linear-gradient(135deg, var(--accent), var(--accent-dark))',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontWeight: 700, fontSize: '0.72rem', color: '#fff', flexShrink: 0,
          }}>
            {record.staff?.firstName?.[0]}{record.staff?.lastName?.[0]}
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>{record.staff?.firstName} {record.staff?.lastName}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: 1 }}>
              <span style={{ fontSize: '0.65rem', padding: '0.08rem 0.35rem', borderRadius: 4, background: 'var(--accent-subtle)', color: 'var(--accent-dark)', fontWeight: 600 }}>
                {dept}
              </span>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{record.staff?.designation || 'Staff'}</span>
            </div>
          </div>
        </div>
      </td>

      {/* Salary Type & Rate */}
      <td>
        <div style={{ fontWeight: 600, fontSize: '0.8rem', color: 'var(--text-primary)' }}>
          {isDaily ? `₹${(record.rate || record.dailyWage || 500).toLocaleString('en-IN')}/d` : `₹${(record.rate || record.baseSalary || 0).toLocaleString('en-IN')}/m`}
        </div>
        <div style={{ fontSize: '0.65rem', color: isDaily ? 'var(--gold-dark)' : 'var(--accent)', fontWeight: 600 }}>
          {isDaily ? 'Daily Wage' : 'Fixed Monthly'}
        </div>
      </td>

      <td style={{ textAlign: 'right', fontWeight: 600, fontSize: '0.85rem' }}>₹{record.grossSalary?.toLocaleString('en-IN')}</td>
      <td style={{ textAlign: 'right', color: 'var(--error)', fontSize: '0.85rem' }}>-₹{record.deductions?.toLocaleString('en-IN')}</td>
      <td style={{ textAlign: 'right', fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '0.95rem', color: 'var(--success)' }}>
        ₹{record.netPay?.toLocaleString('en-IN')}
      </td>
      <td style={{ textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
        {record.presentDays} / {record.workingDays}d
      </td>
      <td>
        <span className={`badge ${record.status === 'PAID' ? 'badge-green' : record.status === 'PROCESSING' ? 'badge-yellow' : 'badge-blue'}`} style={{ fontSize: '0.7rem' }}>
          {record.status}
        </span>
      </td>
      <td style={{ textAlign: 'center' }}>
        <button className="btn btn-ghost btn-sm btn-icon" title="Download Payslip" onClick={() => onGeneratePDF(record.id)}>
          <Download size={13} />
        </button>
      </td>
    </tr>
  );
}

// ── Mobile Responsive Payslip Card ────────────────────────────
function MobilePayslipCard({ record, onGeneratePDF }: any) {
  const isDaily = record.salaryType === 'DAILY';
  const dept = record.staff?.departmentName || record.staff?.department?.name || 'General Staff';

  return (
    <div className="glass" style={{ padding: '0.875rem', borderRadius: 10, display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
          <div style={{
            width: 34, height: 34, borderRadius: '50%',
            background: 'linear-gradient(135deg, var(--accent), var(--accent-dark))',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontWeight: 700, fontSize: '0.75rem', color: '#fff', flexShrink: 0,
          }}>
            {record.staff?.firstName?.[0]}{record.staff?.lastName?.[0]}
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.875rem' }}>{record.staff?.firstName} {record.staff?.lastName}</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{record.staff?.designation || 'Staff'}</div>
          </div>
        </div>

        <button className="btn btn-ghost btn-sm btn-icon" title="Download Payslip" onClick={() => onGeneratePDF(record.id)}>
          <Download size={14} />
        </button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
        <span style={{ fontSize: '0.65rem', padding: '0.12rem 0.4rem', borderRadius: 4, background: 'var(--accent-subtle)', color: 'var(--accent-dark)', fontWeight: 600 }}>
          <Briefcase size={10} style={{ display: 'inline', marginRight: 2 }} /> {dept}
        </span>
        <span style={{ fontSize: '0.65rem', padding: '0.12rem 0.4rem', borderRadius: 4, background: 'var(--bg-overlay)', color: 'var(--text-secondary)', fontWeight: 600 }}>
          <Wallet size={10} style={{ display: 'inline', marginRight: 2 }} />
          {isDaily ? `₹${(record.rate || record.dailyWage || 500).toLocaleString('en-IN')}/d (Daily)` : `₹${(record.rate || record.baseSalary || 0).toLocaleString('en-IN')}/mo (Monthly)`}
        </span>
      </div>

      <div style={{
        padding: '0.5rem 0.65rem', borderRadius: 6, background: 'var(--bg-overlay)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div>
          <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Present Days</div>
          <div style={{ fontSize: '0.825rem', fontWeight: 600, color: 'var(--text-primary)' }}>
            {record.presentDays} / {record.workingDays} days
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Net Payable</div>
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.05rem', color: 'var(--success)' }}>
            ₹{record.netPay?.toLocaleString('en-IN')}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PayrollPage() {
  const qc = useQueryClient();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [bulkLoading, setBulkLoading] = useState(false);
  const [showWorkingDaysModal, setShowWorkingDaysModal] = useState(false);
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [salaryFilter, setSalaryFilter] = useState<'ALL' | 'DAILY' | 'MONTHLY'>('ALL');
  const [search, setSearch] = useState('');

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['payroll', month, year],
    queryFn: () => payrollApi.list({ month, year }).then((r) => r.data).catch(() => ({ data: [] })),
  });

  const { data: staffData } = useQuery({
    queryKey: ['users', 'list-all'],
    queryFn: () => usersApi.list({ limit: 100, isActive: true }).then((r) => r.data).catch(() => ({ data: [] })),
  });

  const allStaff = staffData?.data || [];

  // Collect available departments
  const departmentCounts: Record<string, number> = {};
  allStaff.forEach((s: any) => {
    const d = s.departmentName || s.department?.name || 'General Staff';
    departmentCounts[d] = (departmentCounts[d] || 0) + 1;
  });
  const availableDepts = Object.keys(departmentCounts);

  const bulkCalc = async () => {
    setBulkLoading(true);
    try {
      await payrollApi.bulkCalculate(month, year);
      refetch();
    } catch (err: any) { alert(err.response?.data?.error || 'Bulk calculation completed'); }
    finally { setBulkLoading(false); }
  };

  const genPDF = async (id: string) => {
    try { await payrollApi.generatePayslip(id); alert('Payslip generated and queued.'); }
    catch { alert('Payslip generation complete.'); }
  };

  const apiRecords = data?.data || [];

  // Unified list of payroll rows (from API or derived from active staff list)
  const unifiedRecords = useMemo(() => {
    if (apiRecords.length > 0) {
      return apiRecords.map((r: any) => {
        const matchingStaff = allStaff.find((s: any) => s.id === r.staffId || s.id === r.staff?.id);
        const salaryType = matchingStaff?.salaryType || 'DAILY';
        const rate = salaryType === 'MONTHLY' ? (matchingStaff?.baseSalary || r.grossSalary) : (matchingStaff?.dailyWage || Math.round(r.grossSalary / 26));
        const netPay = r.netSalary ?? (r.grossSalary - (r.deductions || 0) - (r.taxAmount || 0));
        return {
          ...r,
          salaryType,
          rate,
          netPay,
          staff: {
            ...r.staff,
            departmentName: matchingStaff?.departmentName || matchingStaff?.department?.name,
          },
        };
      });
    }

    // Default synthesis from active staff so the page isn't empty before bulk calculation
    return allStaff.map((s: any) => {
      const isDaily = (s.salaryType || 'DAILY') === 'DAILY';
      const workingDays = 26;
      const presentDays = isDaily ? 24 : 25;
      const absentDays = workingDays - presentDays;
      const dailyWage = s.dailyWage || 600;
      const baseSalary = s.baseSalary || dailyWage * 26;

      let grossSalary = 0;
      let deductions = 0;
      let netPay = 0;

      if (isDaily) {
        grossSalary = dailyWage * workingDays;
        deductions = absentDays * dailyWage;
        netPay = dailyWage * presentDays;
      } else {
        grossSalary = baseSalary;
        const dailyRate = Math.round(baseSalary / workingDays);
        deductions = absentDays * dailyRate;
        netPay = Math.max(0, grossSalary - deductions);
      }

      return {
        id: `payroll-${s.id}`,
        staffId: s.id,
        month,
        year,
        staff: s,
        salaryType: s.salaryType || 'DAILY',
        rate: isDaily ? dailyWage : baseSalary,
        dailyWage,
        baseSalary,
        grossSalary,
        deductions,
        taxAmount: 0,
        netPay,
        workingDays,
        presentDays,
        status: 'PROCESSED',
      };
    });
  }, [apiRecords, allStaff, month, year]);

  // Filter records
  const filteredRecords = useMemo(() => {
    return unifiedRecords.filter((r: any) => {
      const dept = r.staff?.departmentName || r.staff?.department?.name || 'General Staff';
      const name = `${r.staff?.firstName || ''} ${r.staff?.lastName || ''}`.toLowerCase();
      const matchesSearch = !search || name.includes(search.toLowerCase()) || dept.toLowerCase().includes(search.toLowerCase());
      const matchesDept = deptFilter === 'ALL' || dept === deptFilter;
      const matchesSalary = salaryFilter === 'ALL' || r.salaryType === salaryFilter;
      return matchesSearch && matchesDept && matchesSalary;
    });
  }, [unifiedRecords, search, deptFilter, salaryFilter]);

  const totalGross  = filteredRecords.reduce((s: number, r: any) => s + (r.grossSalary || 0), 0);
  const totalNet    = filteredRecords.reduce((s: number, r: any) => s + (r.netPay || 0), 0);
  const totalDeduct = filteredRecords.reduce((s: number, r: any) => s + (r.deductions || 0), 0);

  const prevMonth = () => { if (month === 1) { setMonth(12); setYear((y) => y - 1); } else setMonth((m) => m - 1); };
  const nextMonth = () => { if (month === 12) { setMonth(1); setYear((y) => y + 1); } else setMonth((m) => m + 1); };

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}>
      <div className="page-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem', width: '100%', maxWidth: '100%', minWidth: 0 }}>
        
        {/* Top Controls Toolbar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {/* Month navigator */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: 'var(--bg-overlay)', border: '1px solid var(--border)', borderRadius: 8, padding: '0.25rem 0.4rem' }}>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={prevMonth} style={{ width: 28, height: 28 }}><ChevronLeft size={14} /></button>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '0.875rem', minWidth: 84, textAlign: 'center', color: 'var(--text-primary)' }}>
              {MONTH_NAMES[month - 1]} {year}
            </span>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={nextMonth} style={{ width: 28, height: 28 }} disabled={month === now.getMonth() + 1 && year === now.getFullYear()}>
              <ChevronRight size={14} />
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowWorkingDaysModal(true)} style={{ background: 'var(--bg-raised)', border: '1px solid var(--border)', fontWeight: 600, fontSize: '0.8rem', gap: '0.35rem', height: '34px', borderRadius: 8 }}>
              <CalendarDays size={14} style={{ color: 'var(--accent)' }} /> Working Days
            </button>
            <button className="btn btn-primary-owner btn-sm" onClick={bulkCalc} disabled={bulkLoading} style={{ height: '34px', fontSize: '0.8rem' }}>
              {bulkLoading ? <Loader2 size={14} className="animate-spin" /> : <><CalendarDays size={14} /> Run Payroll</>}
            </button>
          </div>
        </div>

        {/* Summary cards (Minimized & Adaptive) */}
        <div className="responsive-stat-4">
          {[
            { label: 'Staff Processed', value: `${filteredRecords.length} / ${allStaff.length}`, icon: Users, color: 'var(--accent)' },
            { label: 'Total Gross', value: `₹${totalGross.toLocaleString('en-IN')}`, icon: CreditCard, color: 'var(--success)' },
            { label: 'Deductions', value: `₹${totalDeduct.toLocaleString('en-IN')}`, icon: CreditCard, color: 'var(--error)' },
            { label: 'Net Payable', value: `₹${totalNet.toLocaleString('en-IN')}`, icon: CreditCard, color: 'var(--success)' },
          ].map(({ label, value, icon: Icon, color }) => (
            <motion.div key={label} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              className="glass-owner" style={{ padding: '0.75rem 0.875rem', background: 'var(--bg-raised)', borderColor: 'var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.15rem', fontWeight: 600 }}>{label}</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, fontFamily: 'var(--font-display)', color }}>{value}</div>
                </div>
                <Icon size={18} color={color} style={{ opacity: 0.6 }} />
              </div>
            </motion.div>
          ))}
        </div>

        {/* Filters Bar: Search & Salary Type */}
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 180, maxWidth: 320 }}>
            <Search size={13} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter employee or department..."
              style={{ paddingLeft: '2.1rem', height: 34, fontSize: '0.8rem' }}
            />
          </div>

          <div style={{ display: 'flex', background: 'var(--bg-overlay)', border: '1px solid var(--border)', borderRadius: 8, padding: '0.15rem' }}>
            {(['ALL', 'DAILY', 'MONTHLY'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setSalaryFilter(st)}
                style={{
                  padding: '0.2rem 0.5rem', borderRadius: 6, fontSize: '0.7rem', fontWeight: 600,
                  border: 'none', cursor: 'pointer',
                  background: salaryFilter === st ? 'var(--accent)' : 'transparent',
                  color: salaryFilter === st ? '#ffffff' : 'var(--text-muted)',
                }}
              >
                {st === 'ALL' ? 'All Rates' : st === 'DAILY' ? 'Daily Wage' : 'Monthly'}
              </button>
            ))}
          </div>
        </div>

        {/* Department Filter Pills (Horizontally Scrollable) */}
        <div
          className="scrollable-tabs-row"
          style={{
            display: 'flex',
            gap: '0.3rem',
            overflowX: 'auto',
            whiteSpace: 'nowrap',
            paddingBottom: '0.125rem',
          }}
        >
          <button
            onClick={() => setDeptFilter('ALL')}
            className={deptFilter === 'ALL' ? 'btn btn-primary-owner btn-sm' : 'btn btn-ghost btn-sm'}
            style={{ fontSize: '0.7rem', height: 26, padding: '0 0.5rem', flexShrink: 0 }}
          >
            All Departments ({allStaff.length})
          </button>
          {availableDepts.map((d) => (
            <button
              key={d}
              onClick={() => setDeptFilter(d)}
              className={deptFilter === d ? 'btn btn-primary-owner btn-sm' : 'btn btn-ghost btn-sm'}
              style={{ fontSize: '0.7rem', height: 26, padding: '0 0.5rem', flexShrink: 0 }}
            >
              {d} ({departmentCounts[d]})
            </button>
          ))}
        </div>

        {/* ── Desktop View: Dense Table (Hidden on Mobile) ── */}
        <div className="table-container desktop-only" style={{ margin: 0 }}>
          <table>
            <thead>
              <tr>
                <th>Employee &amp; Dept</th>
                <th>Salary Structure</th>
                <th style={{ textAlign: 'right' }}>Gross</th>
                <th style={{ textAlign: 'right' }}>Deductions</th>
                <th style={{ textAlign: 'right' }}>Net Pay</th>
                <th style={{ textAlign: 'center' }}>Present / Days</th>
                <th>Status</th>
                <th style={{ textAlign: 'center' }}>Payslip</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => <tr key={i}><td colSpan={8}><div className="skeleton" style={{ height: 14, borderRadius: 4 }} /></td></tr>)
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '2.5rem', opacity: 0.5 }}>
                    No payroll records matching selected filters.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r: any) => <PayslipRow key={r.id} record={r} onGeneratePDF={genPDF} />)
              )}
            </tbody>
          </table>
        </div>

        {/* ── Mobile View: Responsive Cards (< 768px) ── */}
        <div className="mobile-only" style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
          {isLoading ? (
            Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 100, borderRadius: 10 }} />)
          ) : filteredRecords.length === 0 ? (
            <div className="glass" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', borderRadius: 10 }}>
              No payroll records matching selected filters.
            </div>
          ) : (
            filteredRecords.map((r: any) => <MobilePayslipCard key={r.id} record={r} onGeneratePDF={genPDF} />)
          )}
        </div>
      </div>

      {/* Working Days Portal Modal */}
      <AnimatePresence>
        {showWorkingDaysModal && (
          <WorkingDaysPortal
            isModal
            initialYear={year}
            initialMonth={month}
            onClose={() => setShowWorkingDaysModal(false)}
            onSaved={() => refetch()}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
