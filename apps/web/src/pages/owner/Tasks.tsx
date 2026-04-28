import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, CheckSquare, Clock, AlertCircle, X, Loader2, Users } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { taskApi, usersApi } from '@/lib/api';
import { getSocket } from '@/lib/socket';

const COLUMNS = [
  { key: 'TODO',        label: 'To Do',       icon: Clock,         color: '#9FA8DA' },
  { key: 'IN_PROGRESS', label: 'In Progress',  icon: AlertCircle,   color: '#FCD34D' },
  { key: 'DONE',        label: 'Done',         icon: CheckSquare,   color: '#4ADE80' },
  { key: 'CANCELLED',   label: 'Cancelled',    icon: X,             color: '#FCA5A5' },
];

const PRIORITY_COLOR: Record<string, string> = { LOW: '#4ADE80', MEDIUM: '#FCD34D', HIGH: '#F97316', URGENT: '#EF4444' };

function TaskCard({ task, onStatusChange }: any) {
  const isPastDue = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== 'DONE';
  const [menuOpen, setMenuOpen] = useState(false);
  const nextStatuses = COLUMNS.map((c) => c.key).filter((k) => k !== task.status);

  return (
    <motion.div layout whileHover={{ y: -2 }}
      className="glass-owner" style={{ padding: '0.875rem', cursor: 'default', position: 'relative' }}>
      {/* Priority indicator */}
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, borderRadius: '12px 0 0 12px', background: PRIORITY_COLOR[task.priority] || '#9FA8DA' }} />

      <div style={{ paddingLeft: '0.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
          <div style={{ fontWeight: 600, fontSize: '0.875rem', flex: 1 }}>{task.title}</div>
          <div style={{ position: 'relative' }}>
            <button className="btn btn-ghost btn-icon btn-sm" style={{ padding: '0.25rem' }} onClick={() => setMenuOpen(!menuOpen)}>
              <span style={{ fontSize: '1rem', lineHeight: 1 }}>⋯</span>
            </button>
            <AnimatePresence>
              {menuOpen && (
                <motion.div initial={{ opacity: 0, scale: 0.95, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }}
                  style={{ position: 'absolute', right: 0, top: '100%', zIndex: 50, background: 'rgba(10,20,80,0.97)', border: '1px solid rgba(92,107,192,0.3)', borderRadius: 8, padding: '0.375rem', minWidth: 140, boxShadow: '0 8px 32px rgba(0,0,0,0.4)' }}>
                  {nextStatuses.map((s) => (
                    <button key={s} className="nav-item" style={{ fontSize: '0.78rem' }} onClick={() => { onStatusChange(task.id, s); setMenuOpen(false); }}>
                      Move to {COLUMNS.find((c) => c.key === s)?.label}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {task.description && (
          <p style={{ fontSize: '0.78rem', opacity: 0.55, marginTop: '0.25rem', lineHeight: 1.4 }}>
            {task.description.slice(0, 80)}{task.description.length > 80 ? '…' : ''}
          </p>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.625rem' }}>
          <div style={{ display: 'flex', gap: '0.25rem' }}>
            <span style={{ fontSize: '0.65rem', padding: '0.15rem 0.45rem', borderRadius: 99, background: `${PRIORITY_COLOR[task.priority]}15`, color: PRIORITY_COLOR[task.priority], border: `1px solid ${PRIORITY_COLOR[task.priority]}30`, fontWeight: 600 }}>
              {task.priority}
            </span>
          </div>
          {task.dueDate && (
            <div style={{ fontSize: '0.7rem', color: isPastDue ? '#FCA5A5' : 'rgba(255,255,255,0.4)', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
              <Clock size={10} />{new Date(task.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
            </div>
          )}
        </div>

        {/* Assignees */}
        {task.assignments?.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', marginTop: '0.5rem' }}>
            <div style={{ display: 'flex' }}>
              {task.assignments.slice(0, 3).map((a: any, i: number) => (
                <div key={a.user?.id} title={`${a.user?.firstName} ${a.user?.lastName}`} style={{
                  width: 22, height: 22, borderRadius: '50%', marginLeft: i > 0 ? -6 : 0,
                  background: 'linear-gradient(135deg, #5C6BC0, #1A237E)',
                  border: '2px solid rgba(15,32,96,0.8)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '0.55rem', fontWeight: 700, zIndex: 3 - i,
                }}>
                  {a.user?.firstName?.[0]}{a.user?.lastName?.[0]}
                </div>
              ))}
            </div>
            {task.assignments.length > 3 && <span style={{ fontSize: '0.7rem', opacity: 0.5 }}>+{task.assignments.length - 3}</span>}
          </div>
        )}
      </div>
    </motion.div>
  );
}

function CreateTaskModal({ open, onClose, onSubmit, loading }: any) {
  const { data: staff } = useQuery({ queryKey: ['users', 'list-all'], queryFn: () => usersApi.list({ limit: 100 }).then((r) => r.data) });
  const { register, handleSubmit, reset, watch } = useForm<any>({ defaultValues: { priority: 'MEDIUM', status: 'TODO' } });
  const [selectedAssignees, setSelectedAssignees] = useState<string[]>([]);

  const toggle = (id: string) => setSelectedAssignees((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <motion.div initial={{ scale: 0.95, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }}
            className="glass-owner" style={{ width: '100%', maxWidth: 500, padding: '1.75rem', borderRadius: 16, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3>New Task</h3>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => { onClose(); reset(); setSelectedAssignees([]); }}><X size={16} /></button>
            </div>
            <form onSubmit={handleSubmit((d) => onSubmit({ ...d, assigneeIds: selectedAssignees }))}
              style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              <div className="form-group">
                <label className="input-label">Title *</label>
                <input {...register('title', { required: true })} className="input" placeholder="What needs to be done?" autoFocus />
              </div>
              <div className="form-group">
                <label className="input-label">Description</label>
                <textarea {...register('description')} className="input" placeholder="Add details..." rows={3} style={{ resize: 'vertical' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.625rem' }}>
                <div className="form-group">
                  <label className="input-label">Priority</label>
                  <select {...register('priority')} className="input">
                    {['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((p) => <option key={p}>{p}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="input-label">Status</label>
                  <select {...register('status')} className="input">
                    {['TODO', 'IN_PROGRESS', 'DONE'].map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="input-label">Due Date</label>
                  <input {...register('dueDate')} className="input" type="date" />
                </div>
              </div>

              {/* Assignees */}
              <div className="form-group">
                <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                  <Users size={13} /> Assign to Staff
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.375rem', maxHeight: 140, overflowY: 'auto', padding: '0.375rem 0' }}>
                  {staff?.data?.map((u: any) => {
                    const selected = selectedAssignees.includes(u.id);
                    return (
                      <button key={u.id} type="button" onClick={() => toggle(u.id)}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '0.375rem',
                          padding: '0.35rem 0.625rem', borderRadius: 99,
                          border: `1px solid ${selected ? 'rgba(92,107,192,0.5)' : 'rgba(255,255,255,0.1)'}`,
                          background: selected ? 'rgba(92,107,192,0.2)' : 'rgba(255,255,255,0.04)',
                          color: selected ? '#9FA8DA' : 'rgba(255,255,255,0.5)',
                          fontSize: '0.78rem', cursor: 'pointer', transition: 'all 0.15s',
                        }}>
                        <div style={{ width: 18, height: 18, borderRadius: '50%', background: 'linear-gradient(135deg,#5C6BC0,#1A237E)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.55rem', fontWeight: 700 }}>
                          {u.firstName?.[0]}{u.lastName?.[0]}
                        </div>
                        {u.firstName} {u.lastName}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button type="submit" disabled={loading} className="btn btn-primary-owner btn-lg" style={{ justifyContent: 'center' }}>
                {loading ? <Loader2 size={16} className="animate-spin" /> : <><Plus size={16} /> Create Task</>}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function TasksPage() {
  const qc = useQueryClient();
  const [modal, setModal] = useState(false);

  const { data } = useQuery({
    queryKey: ['tasks'],
    queryFn: () => taskApi.list({ limit: 100 }).then((r) => r.data),
    refetchInterval: 20000,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => taskApi.updateStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
  });

  const createMutation = useMutation({
    mutationFn: (d: any) => taskApi.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['tasks'] }); setModal(false); },
  });

  const tasks = data || [];
  const col = (status: string) => tasks.filter((t: any) => t.status === status);

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1>✅ Tasks</h1>
            <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>Kanban board · Assign to staff · Track progress</p>
          </div>
          <button className="btn btn-primary-owner" onClick={() => setModal(true)}><Plus size={16} /> New Task</button>
        </div>
      </div>

      <div className="page-body" style={{ paddingTop: '0.75rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem', alignItems: 'start' }}>
          {COLUMNS.map(({ key, label, icon: Icon, color }) => (
            <div key={key}>
              {/* Column header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', padding: '0 0.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Icon size={15} color={color} />
                  <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>{label}</span>
                </div>
                <span style={{ fontSize: '0.75rem', opacity: 0.5, background: 'rgba(255,255,255,0.06)', padding: '0.1rem 0.5rem', borderRadius: 99 }}>
                  {col(key).length}
                </span>
              </div>

              {/* Column divider */}
              <div style={{ height: 2, borderRadius: 99, background: color, opacity: 0.3, marginBottom: '0.75rem' }} />

              {/* Cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem', minHeight: 200 }}>
                <AnimatePresence>
                  {col(key).map((task: any) => (
                    <motion.div key={task.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                      <TaskCard task={task} onStatusChange={(id: string, status: string) => statusMutation.mutate({ id, status })} />
                    </motion.div>
                  ))}
                </AnimatePresence>
                {col(key).length === 0 && (
                  <div style={{ textAlign: 'center', padding: '2rem 1rem', opacity: 0.2, fontSize: '0.8rem', border: '1px dashed rgba(255,255,255,0.1)', borderRadius: 10 }}>
                    No tasks
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <CreateTaskModal open={modal} onClose={() => setModal(false)} onSubmit={createMutation.mutate} loading={createMutation.isPending} />
    </div>
  );
}
