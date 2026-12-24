import { useMemo, useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Users, TrendingUp, TrendingDown, Package,
  FileText, AlertTriangle, CheckCircle, Clock, Activity,
} from 'lucide-react';
import { dashboardApi } from '@/lib';
import { useAuthStore } from '@/stores';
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


  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}>
      <div className="page-body" style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}>
        {/* ─── Stat Cards ─────────────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: '0.875rem', marginBottom: '1.5rem', width: '100%', minWidth: 0 }}>
          {loadingOverview ? (
            Array.from({ length: 5 }).map((_, i) => <SkeletonCard key={i} />)
          ) : (
            <>
              <StatCard label="Staff Present Today" value={overview?.staff?.presentToday ?? '—'}
                icon={Users} color="#2E7D32"
                sub={`of ${overview?.staff?.total ?? 0} total staff`}
              />
              <StatCard label="Month Revenue" value={fmt(overview?.finance?.monthRevenue ?? 0)}
                icon={TrendingUp} color="#16A34A" sub="Current month"
              />
              <StatCard label="Month Expenses" value={fmt(overview?.finance?.monthExpenses ?? 0)}
                icon={TrendingDown} color="#DC2626" sub="Current month"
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


        {/* ─── Alerts & Activity ──────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '1rem', width: '100%', minWidth: 0 }}>
          {/* Operational Alerts / Inventory Status */}
          <motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
            className="glass-owner" style={{ padding: '1.25rem', background: '#FFFFFF', border: '1px solid var(--border)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)', margin: 0 }}>
                <AlertTriangle size={16} color={overview?.inventory?.lowStockItems > 0 ? '#D97706' : '#16A34A'} />
                Inventory & Stock Alerts
              </h3>
              <button
                onClick={() => navigate('/owner/inventory')}
                style={{ fontSize: '0.75rem', color: '#3E781D', fontWeight: 700, background: 'none', border: 'none', cursor: 'pointer' }}
              >
                Manage Inventory →
              </button>
            </div>
            {overview?.inventory?.lowStockItems > 0 ? (
              <div style={{
                display: 'flex', alignItems: 'center', gap: '0.75rem',
                padding: '0.875rem 1rem', borderRadius: 8,
                background: '#FFFBEB', border: '1px solid #FDE68A',
              }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#D97706', flexShrink: 0 }} />
                <div style={{ fontSize: '0.825rem', flex: 1, color: '#92400E' }}>
                  <strong>{overview.inventory.lowStockItems} item{overview.inventory.lowStockItems > 1 ? 's' : ''}</strong> running low on stock. Please restock soon.
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '1.5rem', opacity: 0.8 }}>
                <CheckCircle size={32} style={{ margin: '0 auto 0.5rem', display: 'block', color: '#16A34A' }} />
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>All stock levels are optimal. No restock needed.</p>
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
