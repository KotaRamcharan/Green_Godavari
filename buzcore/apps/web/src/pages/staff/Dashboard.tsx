import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import {
  LayoutDashboard, ClipboardList, MessageSquare, FileText,
  CreditCard, Bell, ChevronRight, CheckCircle, Clock,
  TrendingUp, Calendar,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { attendanceApi, taskApi, payrollApi, notificationsApi } from '@/lib/api';

// ─── Notification feed ────────────────────────────────────────
function NotificationItem({ n, onRead }: any) {
  const ICONS: Record<string, string> = {
    ATTENDANCE: '📋', TASK: '✅', FILE: '📁', MESSAGE: '💬',
    PAYSLIP: '💳', ALERT: '⚠️', ANNOUNCEMENT: '📢',
  };
  return (
    <motion.div initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
      onClick={() => !n.isRead && onRead(n.id)}
      style={{
        padding: '0.75rem 1rem', cursor: 'pointer', display: 'flex', gap: '0.75rem', alignItems: 'flex-start',
        background: n.isRead ? 'transparent' : 'rgba(92,107,192,0.07)',
        borderBottom: '1px solid rgba(255,255,255,0.05)',
        transition: 'background 0.15s',
      }}>
      <div style={{ fontSize: '1.25rem', flexShrink: 0, lineHeight: 1 }}>{ICONS[n.type] || '🔔'}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: n.isRead ? 400 : 600, fontSize: '0.875rem' }}>{n.title}</div>
        <div style={{ fontSize: '0.78rem', opacity: 0.5, marginTop: '0.15rem', lineHeight: 1.4 }}>{n.body}</div>
        <div style={{ fontSize: '0.7rem', opacity: 0.35, marginTop: '0.25rem' }}>
          {new Date(n.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
        </div>
      </div>
      {!n.isRead && <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#5C6BC0', flexShrink: 0, marginTop: 4 }} />}
    </motion.div>
  );
}

export default function StaffDashboard() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const now = new Date();

  const { data: attendance } = useQuery({
    queryKey: ['staff', 'own-attendance'],
    queryFn: () => attendanceApi.list({ staffId: user?.id, limit: 31, from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0] }).then((r) => r.data),
  });

  const { data: tasks } = useQuery({
    queryKey: ['tasks', 'my'],
    queryFn: () => taskApi.list({ limit: 5 }).then((r) => r.data),
  });

  const { data: notifications } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationsApi.list().then((r) => r.data),
    refetchInterval: 30000,
  });

  const { data: payslip } = useQuery({
    queryKey: ['payroll', 'my-latest'],
    queryFn: () => payrollApi.myLatest().then((r) => r.data).catch(() => null),
  });

  const readMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const attendanceRecords = attendance?.data || [];
  const presentCount  = attendanceRecords.filter((a: any) => a.status === 'PRESENT').length;
  const lateCount     = attendanceRecords.filter((a: any) => a.status === 'LATE').length;
  const absentCount   = (now.getDate()) - attendanceRecords.length;
  const todayRecord   = attendanceRecords.find((a: any) => a.date === now.toISOString().split('T')[0]);

  const myTasks = (tasks || []).filter((t: any) => t.status !== 'DONE').slice(0, 4);
  const unreadCount = (notifications || []).filter((n: any) => !n.isRead).length;

  const PRIORITY_COLOR: Record<string, string> = { LOW: '#4ADE80', MEDIUM: '#FCD34D', HIGH: '#F97316', URGENT: '#EF4444' };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Welcome back, {user?.firstName} 👋</h1>
          <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>
            {now.toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>
      </div>

      <div className="page-body">
        {/* Today's status banner */}
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
          style={{
            padding: '1rem 1.25rem', borderRadius: 12, marginBottom: '1.25rem',
            background: todayRecord
              ? todayRecord.status === 'PRESENT' ? 'rgba(74,222,128,0.08)' : 'rgba(252,211,77,0.08)'
              : 'rgba(252,165,165,0.08)',
            border: `1px solid ${todayRecord ? todayRecord.status === 'PRESENT' ? 'rgba(74,222,128,0.25)' : 'rgba(252,211,77,0.25)' : 'rgba(252,165,165,0.2)'}`,
            display: 'flex', alignItems: 'center', gap: '0.875rem',
          }}>
          <div style={{ fontSize: '1.75rem' }}>
            {todayRecord ? todayRecord.status === 'PRESENT' ? '✅' : '⏰' : '❌'}
          </div>
          <div>
            <div style={{ fontWeight: 700 }}>
              Today:{' '}
              <span style={{ color: todayRecord ? todayRecord.status === 'PRESENT' ? '#4ADE80' : '#FCD34D' : '#FCA5A5' }}>
                {todayRecord ? todayRecord.status : 'NOT MARKED'}
              </span>
            </div>
            {todayRecord
              ? <div style={{ fontSize: '0.8rem', opacity: 0.55, marginTop: '0.15rem' }}>
                  Check-in: {todayRecord.checkIn ? new Date(todayRecord.checkIn).toLocaleTimeString() : '—'}
                  {todayRecord.checkOut && ` · Check-out: ${new Date(todayRecord.checkOut).toLocaleTimeString()}`}
                  {' · via '}<strong>{todayRecord.method}</strong>
                </div>
              : <div style={{ fontSize: '0.8rem', opacity: 0.55, marginTop: '0.15rem' }}>Your attendance will be marked by your manager.</div>
            }
          </div>
        </motion.div>

        {/* Stats row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem', marginBottom: '1.25rem' }}>
          {[
            { label: 'Present', value: presentCount, color: '#4ADE80', icon: CheckCircle },
            { label: 'Late', value: lateCount, color: '#FCD34D', icon: Clock },
            { label: 'Absent', value: absentCount, color: '#FCA5A5', icon: Calendar },
            { label: 'Tasks Due', value: myTasks.length, color: '#9FA8DA', icon: ClipboardList },
          ].map(({ label, value, color, icon: Icon }) => (
            <div key={label} className="glass" style={{ padding: '0.875rem 1rem', background: 'rgba(0,105,92,0.08)', border: `1px solid ${color}20` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '0.68rem', opacity: 0.45, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.15rem' }}>{label}</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 800, fontFamily: 'Outfit', color }}>{value}</div>
                </div>
                <Icon size={20} color={color} style={{ opacity: 0.5 }} />
              </div>
            </div>
          ))}
        </div>

        {/* Two-column: tasks + notifications */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>

          {/* My Tasks */}
          <div className="glass" style={{ borderRadius: 12, overflow: 'hidden', background: 'rgba(0,105,92,0.06)', border: '1px solid rgba(0,137,123,0.15)' }}>
            <div style={{ padding: '0.875rem 1.125rem', borderBottom: '1px solid rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
                <ClipboardList size={15} /> My Tasks
              </div>
              <span style={{ fontSize: '0.75rem', opacity: 0.4 }}>{myTasks.length} pending</span>
            </div>
            <div>
              {myTasks.length === 0
                ? <div style={{ textAlign: 'center', padding: '2.5rem', opacity: 0.3, fontSize: '0.85rem' }}>No pending tasks 🎉</div>
                : myTasks.map((t: any) => (
                    <div key={t.id} style={{ padding: '0.75rem 1.125rem', borderBottom: '1px solid rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                      <div style={{ width: 3, height: 32, borderRadius: 99, background: PRIORITY_COLOR[t.priority] || '#9FA8DA', flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 500, fontSize: '0.875rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.title}</div>
                        {t.dueDate && <div style={{ fontSize: '0.72rem', opacity: 0.4, marginTop: '0.15rem' }}>
                          Due: {new Date(t.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                        </div>}
                      </div>
                      <span style={{ fontSize: '0.65rem', padding: '0.15rem 0.4rem', borderRadius: 99, background: 'rgba(255,255,255,0.06)', opacity: 0.6, textTransform: 'uppercase' }}>{t.status.replace('_', ' ')}</span>
                    </div>
                  ))
              }
            </div>
          </div>

          {/* Notifications */}
          <div className="glass" style={{ borderRadius: 12, overflow: 'hidden', background: 'rgba(0,105,92,0.06)', border: '1px solid rgba(0,137,123,0.15)' }}>
            <div style={{ padding: '0.875rem 1.125rem', borderBottom: '1px solid rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
                <Bell size={15} /> Notifications
              </div>
              {unreadCount > 0 && (
                <span style={{ fontSize: '0.7rem', padding: '0.1rem 0.5rem', borderRadius: 99, background: 'rgba(92,107,192,0.25)', color: '#9FA8DA', fontWeight: 600 }}>
                  {unreadCount} new
                </span>
              )}
            </div>
            <div style={{ maxHeight: 320, overflowY: 'auto' }}>
              {(!notifications || notifications.length === 0)
                ? <div style={{ textAlign: 'center', padding: '2.5rem', opacity: 0.3, fontSize: '0.85rem' }}>No notifications</div>
                : notifications.slice(0, 10).map((n: any) => (
                    <NotificationItem key={n.id} n={n} onRead={(id: string) => readMutation.mutate(id)} />
                  ))
              }
            </div>
          </div>
        </div>

        {/* Latest payslip */}
        {payslip && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="glass" style={{ marginTop: '1rem', padding: '1rem 1.25rem', borderRadius: 12, background: 'rgba(0,105,92,0.06)', border: '1px solid rgba(0,137,123,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem' }}>
              <div style={{ fontSize: '1.75rem' }}>💳</div>
              <div>
                <div style={{ fontWeight: 600 }}>Latest Payslip</div>
                <div style={{ fontSize: '0.8rem', opacity: 0.5 }}>
                  {payslip.month}/{payslip.year} · {payslip.workingDays} days · {payslip.presentDays} present
                </div>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontFamily: 'Outfit', fontWeight: 800, fontSize: '1.5rem', color: '#4ADE80' }}>
                ₹{(payslip.grossSalary - payslip.deductions - payslip.taxAmount).toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: '0.75rem', opacity: 0.45 }}>Net Pay</div>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
