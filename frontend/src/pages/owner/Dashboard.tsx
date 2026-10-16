import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Users, Truck, TrendingUp, TrendingDown, Package,
  FileText, AlertTriangle, CheckCircle, Clock, Activity,
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis,
  Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { dashboardApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { useNavigate } from 'react-router-dom';
import { CreditCard, PlusCircle, FilePlus, BarChart2, Zap } from 'lucide-react';

function StatCard({ label, value, icon: Icon, color, sub, trend }: any) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="stat-card glass-owner"
      style={{ background: `linear-gradient(135deg, ${color}18, ${color}08)`, borderColor: `${color}30` }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div className="stat-label">{label}</div>
          <div className="stat-value" style={{ color, marginTop: '0.25rem' }}>{value}</div>
          {sub && <div style={{ fontSize: '0.78rem', opacity: 0.6, marginTop: '0.375rem' }}>{sub}</div>}
        </div>
        <div style={{
          width: 44, height: 44, borderRadius: 12,
          background: `${color}20`, border: `1px solid ${color}30`,
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          <Icon size={20} color={color} />
        </div>
      </div>
      {trend !== undefined && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', marginTop: '0.75rem', fontSize: '0.78rem' }}>
          {trend >= 0
            ? <TrendingUp size={13} color="#4ADE80" />
            : <TrendingDown size={13} color="#FCA5A5" />}
          <span style={{ color: trend >= 0 ? '#4ADE80' : '#FCA5A5' }}>
            {Math.abs(trend)}% vs last month
          </span>
        </div>
      )}
    </motion.div>
  );
}

function SkeletonCard() {
  return (
    <div className="stat-card" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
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

  const { data: revenue } = useQuery({
    queryKey: ['dashboard', 'revenue-trend'],
    queryFn: () => dashboardApi.revenueTrend().then((r) => r.data),
  });

  return (
    <div>
      <div className="page-header">
        <h1>Dashboard</h1>
        <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>
          Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, {user?.firstName} 👋
        </p>
      </div>

      <div className="page-body">
        {/* ─── Stat Cards ─────────────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
          {loadingOverview ? (
            Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)
          ) : (
            <>
              <StatCard label="Staff Present Today" value={overview?.staff?.presentToday ?? '—'}
                icon={Users} color="#5C6BC0"
                sub={`of ${overview?.staff?.total} total staff`}
              />
              <StatCard label="Month Revenue" value={fmt(overview?.finance?.monthRevenue ?? 0)}
                icon={TrendingUp} color="#4ADE80" trend={12}
              />
              <StatCard label="Month Expenses" value={fmt(overview?.finance?.monthExpenses ?? 0)}
                icon={TrendingDown} color="#FCA5A5" trend={-3}
              />
              <StatCard label="Active Vehicles" value={overview?.fleet?.activeVehicles ?? '—'}
                icon={Truck} color="#60A5FA"
                sub="GPS tracked"
              />
              <StatCard label="Low Stock Items" value={overview?.inventory?.lowStockItems ?? 0}
                icon={Package} color="#FCD34D"
                sub="Needs restocking"
              />
              <StatCard label="Open Invoices" value={overview?.finance?.openInvoices ?? 0}
                icon={FileText} color="#C084FC"
                sub="Pending payment"
              />
            </>
          )}
        </div>

        {/* ─── Quick Actions ──────────────────────────────── */}
        <div style={{ marginBottom: '1.5rem' }}>
          <h3 style={{ fontSize: '0.95rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Zap size={16} color="#FCD34D" /> Quick Actions
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem' }}>
            <motion.button whileHover={{ scale: 1.02 }} className="glass-owner" style={{ padding: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', textAlign: 'left', border: '1px solid rgba(92,107,192,0.3)', cursor: 'pointer' }} onClick={() => navigate('/owner/payroll')}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(92,107,192,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <CreditCard size={18} color="#5C6BC0" />
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>Run Payroll</div>
                <div style={{ fontSize: '0.7rem', opacity: 0.6 }}>Calculate salaries</div>
              </div>
            </motion.button>
            <motion.button whileHover={{ scale: 1.02 }} className="glass-owner" style={{ padding: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', textAlign: 'left', border: '1px solid rgba(74,222,128,0.3)', cursor: 'pointer' }} onClick={() => navigate('/owner/invoices')}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(74,222,128,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <FilePlus size={18} color="#4ADE80" />
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>New Invoice</div>
                <div style={{ fontSize: '0.7rem', opacity: 0.6 }}>Bill a customer</div>
              </div>
            </motion.button>
            <motion.button whileHover={{ scale: 1.02 }} className="glass-owner" style={{ padding: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', textAlign: 'left', border: '1px solid rgba(252,211,77,0.3)', cursor: 'pointer' }} onClick={() => navigate('/owner/staff')}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(252,211,77,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <PlusCircle size={18} color="#FCD34D" />
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>Add Staff</div>
                <div style={{ fontSize: '0.7rem', opacity: 0.6 }}>Onboard employee</div>
              </div>
            </motion.button>
            <motion.button whileHover={{ scale: 1.02 }} className="glass-owner" style={{ padding: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', textAlign: 'left', border: '1px solid rgba(192,132,252,0.3)', cursor: 'pointer' }} onClick={() => navigate('/owner/reports')}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(192,132,252,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <BarChart2 size={18} color="#C084FC" />
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>View Reports</div>
                <div style={{ fontSize: '0.7rem', opacity: 0.6 }}>Business analytics</div>
              </div>
            </motion.button>
          </div>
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
                    <stop offset="5%" stopColor="#5C6BC0" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#5C6BC0" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => v.slice(5)} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip contentStyle={{ background: 'rgba(15,32,96,0.95)', border: '1px solid rgba(92,107,192,0.3)', borderRadius: 8 }} />
                <Area type="monotone" dataKey="present" stroke="#5C6BC0" strokeWidth={2} fill="url(#presentGrad)" name="Present" />
                <Area type="monotone" dataKey="late" stroke="#FCD34D" strokeWidth={1.5} fill="none" name="Late" strokeDasharray="4 2" />
              </AreaChart>
            </ResponsiveContainer>
          </motion.div>

          {/* Revenue vs Expenses */}
          <motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
            className="glass-owner" style={{ padding: '1.25rem' }}
          >
            <div style={{ marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '0.95rem' }}>Revenue vs Expenses</h3>
              <p style={{ fontSize: '0.75rem', opacity: 0.5 }}>Monthly comparison</p>
            </div>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={revenue?.credits?.slice(-6) || []} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => v?.slice?.(0, 7) || ''} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `₹${(v/1000).toFixed(0)}K`} />
                <Tooltip contentStyle={{ background: 'rgba(15,32,96,0.95)', border: '1px solid rgba(92,107,192,0.3)', borderRadius: 8 }} />
                <Bar dataKey="_sum.amount" fill="#5C6BC0" radius={[4,4,0,0]} name="Revenue" />
              </BarChart>
            </ResponsiveContainer>
          </motion.div>
        </div>

        {/* ─── Alerts & Activity ──────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
          {/* Dashcam Alerts */}
          <motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
            className="glass-owner" style={{ padding: '1.25rem' }}
          >
            <h3 style={{ fontSize: '0.95rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertTriangle size={16} color="#FCD34D" /> Unreviewed Alerts
            </h3>
            {!overview?.alerts?.length ? (
              <div style={{ textAlign: 'center', padding: '1.5rem', opacity: 0.4 }}>
                <CheckCircle size={32} style={{ margin: '0 auto 0.5rem', display: 'block', color: '#4ADE80' }} />
                <p style={{ fontSize: '0.85rem' }}>All clear! No unreviewed alerts.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {overview.alerts.map((alert: any) => (
                  <div key={alert.id} style={{
                    display: 'flex', alignItems: 'center', gap: '0.75rem',
                    padding: '0.625rem 0.875rem', borderRadius: 8,
                    background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)',
                  }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: alert.severity === 'HIGH' ? '#EF4444' : '#FCD34D', flexShrink: 0 }} />
                    <div style={{ fontSize: '0.8rem', flex: 1 }}>
                      <strong>{alert.type.replace(/_/g, ' ')}</strong>
                      <span style={{ opacity: 0.6 }}> · {alert.vehicle?.plateNumber}</span>
                    </div>
                    <span style={{ fontSize: '0.7rem', opacity: 0.5 }}>{new Date(alert.timestamp).toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
            )}
          </motion.div>

          {/* Quick Actions */}
          <motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
            className="glass-owner" style={{ padding: '1.25rem' }}
          >
            <h3 style={{ fontSize: '0.95rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Activity size={16} color="#5C6BC0" /> Quick Stats
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {[
                { label: 'Pending Leaves', value: overview?.leaves?.pending ?? 0, color: '#FCD34D' },
                { label: 'Unread Messages', value: overview?.messages?.unread ?? 0, color: '#60A5FA' },
                { label: 'Net Profit (Month)', value: fmt(overview?.finance?.netProfit ?? 0), color: '#4ADE80' },
              ].map(({ label, value, color }) => (
                <div key={label} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '0.625rem 0.875rem', borderRadius: 8,
                  background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)',
                }}>
                  <div style={{ fontSize: '0.85rem', opacity: 0.7 }}>{label}</div>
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
