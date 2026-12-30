import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  Building2, Lock, Loader2,
  Save, ShieldCheck, ChevronRight, Check, KeyRound,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { businessApi, usersApi, permissionsApi } from '@/lib';
import { useAuthStore } from '@/stores';

const SECTIONS = [
  { key: 'business', label: 'Business Profile', icon: Building2 },
  { key: 'permissions', label: 'Permission Engine', icon: Lock },
  { key: 'security', label: 'Security', icon: ShieldCheck },
] as const;
type Section = (typeof SECTIONS)[number]['key'];

// ── All available modules permission can be toggled for ────────
const MODULES = [
  { key: 'hotels',     label: 'Hotels',             desc: 'View & deliver to hotel accounts' },
  { key: 'shops',      label: 'Shops',              desc: 'View & deliver to shop accounts' },
  { key: 'inventory',  label: 'Inventory',          desc: 'View and update stock' },
  { key: 'invoices',   label: 'Invoices',           desc: 'Create and view invoices' },
  { key: 'reports',    label: 'Reports',            desc: 'Download reports' },
  { key: 'attendance', label: 'Attendance History', desc: 'View own attendance' },
] as const;

// ── Permission engine for one staff member ────────────────────
function StaffPermissionRow({ staff }: { staff: any }) {
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(false);

  const { data: perms } = useQuery({
    queryKey: ['permissions', staff.id],
    queryFn: () => permissionsApi.getStaffPermissions(staff.id).then((r) => r.data).catch(() => ({})),
    enabled: expanded,
  });

  const saveMutation = useMutation({
    mutationFn: (data: object) => permissionsApi.setStaffPermissions(staff.id, data),
    onSuccess: () => {
      setLocal({});
      qc.invalidateQueries({ queryKey: ['permissions', staff.id] });
      qc.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const [local, setLocal] = useState<Record<string, boolean>>({});
  const effective = { ...(perms || {}), ...local };

  const toggle = (key: string) => setLocal((prev) => ({ ...prev, [key]: !effective[key] }));
  const save = () => saveMutation.mutate(effective);

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', background: '#FFFFFF' }}>
      {/* Header row */}
      <button onClick={() => setExpanded(!expanded)}
        style={{ width: '100%', padding: '0.875rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', background: expanded ? 'var(--bg-overlay)' : 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-primary)', transition: 'background 0.15s' }}>
        <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--accent)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.75rem', flexShrink: 0 }}>
          {staff.firstName?.[0]}{staff.lastName?.[0]}
        </div>
        <div style={{ flex: 1, textAlign: 'left' }}>
          <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)' }}>{staff.firstName} {staff.lastName}</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{staff.designation || 'Staff'}</div>
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginRight: '0.5rem' }}>
          {Object.values(effective).filter(Boolean).length} / {MODULES.length} modules
        </div>
        <ChevronRight size={16} style={{ color: 'var(--text-muted)', transform: expanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s' }} />
      </button>

      {/* Expanded permissions */}
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            style={{ overflow: 'hidden', borderTop: '1px solid var(--border)' }}>
            <div style={{ padding: '1rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '0.5rem' }}>
              {MODULES.map(({ key, label, desc }) => {
                const enabled = !!effective[key];
                return (
                  <button key={key} onClick={() => toggle(key)}
                    style={{
                      display: 'flex', alignItems: 'flex-start', gap: '0.625rem', padding: '0.625rem 0.75rem', borderRadius: 8, cursor: 'pointer',
                      border: `1px solid ${enabled ? 'var(--accent-glow)' : 'var(--border)'}`,
                      background: enabled ? 'var(--accent-subtle)' : 'var(--bg-overlay)',
                      transition: 'all 0.15s', textAlign: 'left',
                    }}>
                    <div style={{ width: 18, height: 18, borderRadius: 4, border: `2px solid ${enabled ? 'var(--accent)' : 'var(--border-strong)'}`, background: enabled ? 'var(--accent)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1, transition: 'all 0.15s' }}>
                      {enabled && <Check size={11} color="#fff" strokeWidth={3} />}
                    </div>
                    <div>
                      <div style={{ fontSize: '0.82rem', fontWeight: 600, color: enabled ? 'var(--accent-dark)' : 'var(--text-secondary)' }}>{label}</div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '0.1rem', lineHeight: 1.3 }}>{desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
            <div style={{ padding: '0.75rem 1rem', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--error)' }}>
                {saveMutation.isError ? 'Failed to save permissions. Please try again.' : ''}
              </span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="btn btn-ghost btn-sm" onClick={() => { setLocal({}); setExpanded(false); }}>Cancel</button>
                <button className="btn btn-primary-owner btn-sm" onClick={save} disabled={saveMutation.isPending}>
                  {saveMutation.isPending ? <Loader2 size={13} className="animate-spin" /> : <><Save size={13} /> Save Permissions</>}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Business profile section ──────────────────────────────────
function BusinessProfile() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['business'], queryFn: () => businessApi.get().then((r) => r.data) });
  const { register, handleSubmit } = useForm({
    values: data
      ? {
          name: data.name || '',
          phone: data.phone || '',
          address: data.address || '',
          city: data.city || '',
          state: data.state || '',
          pincode: data.pincode || '',
        }
      : undefined,
  });
  const saveMutation = useMutation({ mutationFn: (d: any) => businessApi.update(d), onSuccess: () => qc.invalidateQueries({ queryKey: ['business'] }) });

  if (isLoading) return <div className="skeleton" style={{ height: 300, borderRadius: 12 }} />;

  return (
    <form onSubmit={handleSubmit((d) => saveMutation.mutate(d))} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.875rem' }}>
        {[
          { name: 'name', label: 'Business Name', full: true },
          { name: 'phone', label: 'Phone' },
          { name: 'pincode', label: 'Pincode' },
          { name: 'address', label: 'Registered Address', full: true },
          { name: 'city', label: 'City' },
          { name: 'state', label: 'State' },
        ].map(({ name, label, full }) => (
          <div key={name} className="form-group" style={{ gridColumn: full ? 'span 2' : undefined, marginBottom: 0 }}>
            <label className="input-label">{label}</label>
            <input {...register(name as any)} className="input" type="text" />
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <button type="submit" disabled={saveMutation.isPending} className="btn btn-primary-owner" style={{ alignSelf: 'flex-start' }}>
          {saveMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : <><Save size={15} /> Save Profile</>}
        </button>
        {saveMutation.isSuccess && <span style={{ color: 'var(--success)', fontSize: '0.82rem', fontWeight: 600 }}>✓ Saved successfully</span>}
        {saveMutation.isError && <span style={{ color: 'var(--error)', fontSize: '0.82rem', fontWeight: 600 }}>Failed to save settings</span>}
      </div>
    </form>
  );
}

// ── Security section ──────────────────────────────────────────
function SecuritySection() {
  const { user } = useAuthStore();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="glass-owner" style={{ padding: '1.125rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontWeight: 600 }}>Account Password</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
              Protected with bcrypt password hashing and email OTP recovery
            </div>
          </div>
          <Link to="/change-password" className="btn btn-sm btn-primary-owner" style={{ textDecoration: 'none' }}>
            <KeyRound size={14} /> Change Password
          </Link>
        </div>
      </div>

      <div className="glass-owner" style={{ padding: '1.125rem' }}>
        <div style={{ fontWeight: 600, marginBottom: '0.625rem' }}>Active Session</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.875rem' }}>
          {[
            { label: 'User', value: `${user?.firstName} ${user?.lastName}` },
            { label: 'Role', value: user?.role },
          ].map(({ label, value }) => (
            <div key={label}>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.2rem' }}>{label}</div>
              <div style={{ fontSize: '0.9rem', fontWeight: 500 }}>{value}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── MAIN ─────────────────────────────────────────────────────
export default function SettingsPage() {
  const [active, setActive] = useState<Section>('business');
  const { data: staffData, isLoading: staffLoading } = useQuery({
    queryKey: ['users', 'list-all'],
    queryFn: () => usersApi.list({ limit: 200, role: 'STAFF', isActive: true }).then((r) => r.data),
    enabled: active === 'permissions',
  });

  return (
    <div style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'clip' }}>
      <div className="page-body" style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}>
        <div className="responsive-settings-grid" style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}>

          {/* Sidebar nav */}
          <div className="settings-nav-container" style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            {SECTIONS.map(({ key, label, icon: Icon }) => (
              <button key={key} onClick={() => setActive(key as Section)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.625rem', padding: '0.625rem 0.875rem', borderRadius: 8,
                  cursor: 'pointer', border: 'none', textAlign: 'left', width: '100%', transition: 'all 0.15s',
                  background: active === key ? 'var(--accent-subtle)' : 'transparent',
                  color: active === key ? 'var(--accent)' : 'var(--text-secondary)',
                  borderLeft: `3px solid ${active === key ? 'var(--accent)' : 'transparent'}`,
                }}>
                <Icon size={15} />
                <span style={{ fontWeight: active === key ? 600 : 400, fontSize: '0.875rem' }}>{label}</span>
              </button>
            ))}
          </div>

          {/* Content */}
          <AnimatePresence mode="wait">
            <motion.div key={active} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
              className="glass-owner" style={{ padding: '1.5rem', minHeight: 400, background: '#FFFFFF', border: '1px solid var(--border)' }}>
              <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
                {(() => { const s = SECTIONS.find((s) => s.key === active); return s ? <><s.icon size={16} />{s.label}</> : null; })()}
              </h2>

              {active === 'business' && <BusinessProfile />}

              {active === 'permissions' && (
                <div>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.25rem', lineHeight: 1.5 }}>
                    Grant granular module access per staff member. Staff can only see modules you enable here — all other modules are hidden from their portal.
                  </p>
                  {staffLoading
                    ? Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 60, borderRadius: 10, marginBottom: '0.5rem' }} />)
                    : !staffData?.data?.length
                      ? <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>No active staff members yet.</div>
                      : <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {staffData.data.map((s: any) => <StaffPermissionRow key={s.id} staff={s} />)}
                        </div>
                  }
                </div>
              )}

              {active === 'security' && <SecuritySection />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
