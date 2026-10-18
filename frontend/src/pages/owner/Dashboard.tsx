import { useMemo, useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Users, TrendingUp, TrendingDown, Package,
  FileText, AlertTriangle, CheckCircle, Clock, Activity,
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis,
  Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from 'recharts';
import { dashboardApi, ledgerApi } from '@/lib/api';
import { mergeLedgerEntries } from '@/lib/ledgerStorage';
import { useAuthStore } from '@/stores/authStore';
import { useNavigate } from 'react-router-dom';

function StatCard({ label, value, icon: Icon, color, sub, trend }: any) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="stat-card glass-owner"
      style={{ background: '#FFFFFF', borderColor: 'var(--border)' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div className="stat-label">{label}</div>
          <div className="stat-value" style={{ color, marginTop: '0.25rem' }}>{value}</div>
          {sub && <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.375rem' }}>{sub}</div>}
        </div>
        <div style={{
          width: 44, height: 44, borderRadius: 12,
          background: `${color}15`, border: `1px solid ${color}30`,
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          <Icon size={20} color={color} />
        </div>
      </div>
      {trend !== undefined && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', marginTop: '0.75rem', fontSize: '0.78rem' }}>
          {trend >= 0
            ? <TrendingUp size={13} color="#16A34A" />
            : <TrendingDown size={13} color="#DC2626" />}
          <span style={{ color: trend >= 0 ? '#16A34A' : '#DC2626', fontWeight: 600 }}>
            {Math.abs(trend)}% vs last month
          </span>
        </div>
      )}
    </motion.div>
  );
}

function SkeletonCard() {
  return (
    <div className="stat-card" style={{ background: '#FFFFFF', border: '1px solid var(--border)' }}>
      <div className="skeleton" style={{ height: 12, width: '60%', marginBottom: 12 }} />
      <div className="skeleton" style={{ height: 32, width: '40%', marginBottom: 8 }} />
      <div className="skeleton" style={{ height: 10, width: '50%' }} />
    </div>
  );
}

const fmt = (n: number) =>
  n >= 100000 ? `₹${(n / 100000).toFixed(1)}L` :
  n >= 1000   ? `₹${(n / 1000).toFixed(1)}K`   :
  `₹${n.toFixed(0)}`;

export default function OwnerDashboard() {
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const { data: overview, isLoading: loadingOverview } = useQuery({
    queryKey: ['dashboard', 'overview'],
    queryFn: () => dashboardApi.overview().then((r) => r.data),
    refetchInterval: 120_000,
  });

  const { data: trend } = useQuery({
    queryKey: ['dashboard', 'attendance-trend'],
    queryFn: () => dashboardApi.attendanceTrend().then((r) => r.data),
  });

  const { data: ledgerData } = useQuery({
    queryKey: ['dashboard', 'ledger-recent'],
    queryFn: () => ledgerApi.list({ limit: 500 }).then((r) => r.data).catch(() => ({ data: [] })),
  });

  const [localVersion, setLocalVersion] = useState(0);
  useEffect(() => {
    const handler = () => setLocalVersion((v) => v + 1);
    window.addEventListener('buzcore-ledger-updated', handler);
    return () => window.removeEventListener('buzcore-ledger-updated', handler);
  }, []);

  // Calculate day-to-day credit & debit history from recent ledger entries
  const dailyLedgerData = useMemo(() => {
    const dayMap: Record<string, { label: string; date: string; credit: number; debit: number }> = {};
    const entries: any[] = mergeLedgerEntries(ledgerData?.data);
    entries.forEach((e: any) => {
      if (!e.date) return;
      const key = e.date.split('T')[0];
      if (!dayMap[key]) {
        const d = new Date(key);
        const label = isNaN(d.getTime()) ? key : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
        dayMap[key] = { date: key, label, credit: 0, debit: 0 };
      }
      if (e.type === 'CREDIT') dayMap[key].credit += e.amount;
      else dayMap[key].debit += e.amount;
    });
    return Object.values(dayMap)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(-14);
  }, [ledgerData, localVersion]);

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: 40 }}>
          <h1>Dashboard</h1>
        </div>
      </div>

      <div className="page-body">
        {/* ─── Stat Cards ─────────────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.875rem', marginBottom: '1.5rem' }}>
          {loadingOverview ? (
            Array.from({ length: 5 }).map((_, i) => <SkeletonCard key={i} />)
          ) : (
            <>
              <StatCard label="Staff Present Today" value={overview?.staff?.presentToday ?? '—'}
                icon={Users} color="#2E7D32"
                sub={`of ${overview?.staff?.total ?? 0} total staff`}
              />
              <StatCard label="Month Revenue" value={fmt(overview?.finance?.monthRevenue ?? 0)}
                icon={TrendingUp} color="#16A34A" trend={12}
              />
              <StatCard label="Month Expenses" value={fmt(overview?.finance?.monthExpenses ?? 0)}
                icon={TrendingDown} color="#DC2626" trend={-3}
              />
              <StatCard label="Low Stock Items" value={overview?.inventory?.lowStockItems ?? 0}
                icon={Package} color="#D97706"
                sub="Needs restocking"
              />
              <StatCard label="Open Invoices" value={overview?.finance?.openInvoices ?? 0}
                icon={FileText} color="#C47E08"
                sub="Pending payment"
              />
            </>
          )}
        </div>

        {/* ─── Charts row ─────────────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
          {/* Attendance Trend */}
          <motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
            className="glass-owner" style={{ padding: '1.25rem' }}
          >
            <div style={{ marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '0.95rem' }}>Attendance Trend</h3>
              <p style={{ fontSize: '0.75rem', opacity: 0.5 }}>Past 30 days</p>
            </div>
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={trend || []} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="presentGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3E781D" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#3E781D" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => v.slice(5)} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip contentStyle={{ background: '#FFFFFF', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-primary)', boxShadow: 'var(--shadow-sm)' }} />
                <Area type="monotone" dataKey="present" stroke="#3E781D" strokeWidth={2} fill="url(#presentGrad)" name="Present" />
              </AreaChart>
            </ResponsiveContainer>
          </motion.div>

          {/* Day-to-Day Khata (Credit & Debit History) */}
          <motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
            className="glass-owner" style={{ padding: '1.25rem', background: '#FFFFFF', border: '1px solid var(--border)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>Daily Credit & Debit History</h3>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Day-to-day entries (Past 14 days)</p>
              </div>
              <button
                onClick={() => navigate('/owner/ledger')}
                style={{ fontSize: '0.75rem', color: '#3E781D', fontWeight: 700, background: 'none', border: 'none', cursor: 'pointer' }}
              >
                View Full Khata →
              </button>
            </div>
            {dailyLedgerData.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2.5rem 0', color: 'var(--text-disabled)', fontSize: '0.85rem' }}>
                <Activity size={24} style={{ margin: '0 auto 0.35rem', opacity: 0.4, color: '#3E781D' }} />
                No daily entries recorded yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={dailyLedgerData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${(v/1000).toFixed(0)}K`} />
                  <Tooltip
                    contentStyle={{ background: '#FFFFFF', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-primary)', boxShadow: 'var(--shadow-sm)' }}
                    formatter={(val: any, name: string) => [`₹${Number(val).toLocaleString('en-IN')}`, name === 'credit' ? 'Credit (+)' : 'Debit (−)']}
                  />
                  <Bar dataKey="credit" fill="#16A34A" radius={[4,4,0,0]} name="Credit" maxBarSize={22} />
                  <Bar dataKey="debit" fill="#DC2626" radius={[4,4,0,0]} name="Debit" maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </motion.div>
        </div>

        {/* ─── Alerts & Activity ──────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
          {/* Dashcam Alerts */}
          <motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
            className="glass-owner" style={{ padding: '1.25rem', background: '#FFFFFF', border: '1px solid var(--border)' }}
          >
            <h3 style={{ fontSize: '0.95rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
              <AlertTriangle size={16} color="#E89C15" /> Unreviewed Alerts
            </h3>
            {!overview?.alerts?.length ? (
              <div style={{ textAlign: 'center', padding: '1.5rem', opacity: 0.6 }}>
                <CheckCircle size={32} style={{ margin: '0 auto 0.5rem', display: 'block', color: '#16A34A' }} />
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>All clear! No unreviewed alerts.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {overview.alerts.map((alert: any) => (
                  <div key={alert.id} style={{
                    display: 'flex', alignItems: 'center', gap: '0.75rem',
                    padding: '0.625rem 0.875rem', borderRadius: 8,
                    background: '#FEF2F2', border: '1px solid #FECACA',
                  }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: alert.severity === 'HIGH' ? '#DC2626' : '#E89C15', flexShrink: 0 }} />
                    <div style={{ fontSize: '0.8rem', flex: 1, color: 'var(--text-primary)' }}>
                      <strong>{alert.type.replace(/_/g, ' ')}</strong>
                      <span style={{ color: 'var(--text-muted)' }}> · {alert.vehicle?.plateNumber}</span>
                    </div>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{new Date(alert.timestamp).toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
            )}
          </motion.div>

          {/* Quick Actions */}
          <motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
            className="glass-owner" style={{ padding: '1.25rem', background: '#FFFFFF', border: '1px solid var(--border)' }}
          >
            <h3 style={{ fontSize: '0.95rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
              <Activity size={16} color="#3E781D" /> Quick Stats
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {[
                { label: 'Pending Leaves', value: overview?.leaves?.pending ?? 0, color: '#D97706' },
                { label: 'Unread Messages', value: overview?.messages?.unread ?? 0, color: '#3E781D' },
                { label: 'Net Profit (Month)', value: fmt(overview?.finance?.netProfit ?? 0), color: '#16A34A' },
              ].map(({ label, value, color }) => (
                <div key={label} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '0.625rem 0.875rem', borderRadius: 8,
                  background: 'var(--bg-overlay)', border: '1px solid var(--border)',
                }}>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{label}</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, fontFamily: 'Outfit', color }}>{value}</div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        <p style={{ fontSize: '0.7rem', opacity: 0.3, marginTop: '1rem', textAlign: 'right' }}>
          Last updated: {overview?.generatedAt ? new Date(overview.generatedAt).toLocaleTimeString() : '—'}
        </p>
      </div>
    </div>
  );
}
