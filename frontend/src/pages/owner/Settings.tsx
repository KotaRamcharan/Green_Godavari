import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2, Users, Lock, Bell, Key, Globe, Plus, X, Loader2,
  Save, Trash2, ShieldCheck, ChevronRight, Check,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { businessApi, usersApi, permissionsApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

const SECTIONS = [
  { key: 'business', label: 'Business Profile', icon: Building2 },
  { key: 'departments', label: 'Departments', icon: Users },
  { key: 'permissions', label: 'Permission Engine', icon: Lock },
  { key: 'security', label: 'Security & 2FA', icon: ShieldCheck },
  { key: 'notifications', label: 'Notifications', icon: Bell },
] as const;
type Section = (typeof SECTIONS)[number]['key'];

// ── All available modules permission can be toggled for ────────
const MODULES = [
  { key: 'ledger',     label: 'Khata Ledger',     desc: 'View/create ledger entries' },
  { key: 'invoices',   label: 'Invoices',          desc: 'Create and view invoices' },
  { key: 'inventory',  label: 'Inventory',         desc: 'View and update stock' },
  { key: 'fleet',      label: 'Fleet Tracker',     desc: 'View live vehicle map' },
  { key: 'files',      label: 'File Manager',      desc: 'Upload and access files' },
  { key: 'tasks',      label: 'Tasks',             desc: 'View and update assigned tasks' },
  { key: 'messages',   label: 'Messaging',         desc: 'Chat with owner and staff' },
  { key: 'payslips',   label: 'My Payslips',       desc: 'View own salary slips' },
  { key: 'customers',  label: 'Customers',         desc: 'View customer ledger' },
  { key: 'reports',    label: 'Reports',           desc: 'Download reports' },
  { key: 'attendance', label: 'Attendance History','desc': 'View own attendance' },
] as const;

// ── Permission engine for one staff member ────────────────────
function StaffPermissionRow({ staff }: { staff: any }) {
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(false);

  const { data: perms, isLoading } = useQuery({
    queryKey: ['permissions', staff.id],
    queryFn: () => permissionsApi.getStaffPermissions(staff.id).then((r) => r.data).catch(() => ({})),
    enabled: expanded,
  });

  const saveMutation = useMutation({
    mutationFn: (data: object) => permissionsApi.setStaffPermissions(staff.id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['permissions', staff.id] }),
  });

  const [local, setLocal] = useState<Record<string, boolean>>({});
  const effective = { ...(perms || {}), ...local };

  const toggle = (key: string) => setLocal((prev) => ({ ...prev, [key]: !effective[key] }));
  const save = () => saveMutation.mutate(effective);

  return (
    <div style={{ border: '1px solid rgba(255,255,255,0.08)', borderRadius: 10, overflow: 'hidden' }}>
      {/* Header row */}
      <button onClick={() => setExpanded(!expanded)}
        style={{ width: '100%', padding: '0.875rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', background: expanded ? 'rgba(92,107,192,0.07)' : 'transparent', border: 'none', cursor: 'pointer', color: '#fff', transition: 'background 0.15s' }}>
        <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(135deg,#5C6BC0,#1A237E)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.75rem', flexShrink: 0 }}>
          {staff.firstName?.[0]}{staff.lastName?.[0]}
        </div>
        <div style={{ flex: 1, textAlign: 'left' }}>
          <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{staff.firstName} {staff.lastName}</div>
          <div style={{ fontSize: '0.72rem', opacity: 0.45 }}>{staff.designation || 'Staff'} · {staff.department?.name || 'No dept'}</div>
        </div>
        <div style={{ fontSize: '0.75rem', opacity: 0.4, marginRight: '0.5rem' }}>
          {Object.values(effective).filter(Boolean).length} / {MODULES.length} modules
        </div>
        <ChevronRight size={16} style={{ opacity: 0.4, transform: expanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s' }} />
      </button>

      {/* Expanded permissions */}
      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            style={{ overflow: 'hidden', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{ padding: '1rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '0.5rem' }}>
              {MODULES.map(({ key, label, desc }) => {
                const enabled = !!effective[key];
                return (
                  <button key={key} onClick={() => toggle(key)}
                    style={{
                      display: 'flex', alignItems: 'flex-start', gap: '0.625rem', padding: '0.625rem 0.75rem', borderRadius: 8, cursor: 'pointer',
                      border: `1px solid ${enabled ? 'rgba(92,107,192,0.4)' : 'rgba(255,255,255,0.07)'}`,
                      background: enabled ? 'rgba(92,107,192,0.1)' : 'rgba(255,255,255,0.03)',
                      transition: 'all 0.15s', textAlign: 'left',
                    }}>
                    <div style={{ width: 18, height: 18, borderRadius: 4, border: `2px solid ${enabled ? '#5C6BC0' : 'rgba(255,255,255,0.2)'}`, background: enabled ? '#5C6BC0' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1, transition: 'all 0.15s' }}>
                      {enabled && <Check size={11} color="#fff" strokeWidth={3} />}
                    </div>
                    <div>
                      <div style={{ fontSize: '0.82rem', fontWeight: 600, color: enabled ? '#9FA8DA' : 'rgba(255,255,255,0.55)' }}>{label}</div>
                      <div style={{ fontSize: '0.68rem', opacity: 0.4, marginTop: '0.1rem', lineHeight: 1.3 }}>{desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
            <div style={{ padding: '0.75rem 1rem', borderTop: '1px solid rgba(255,255,255,0.06)', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button className="btn btn-ghost btn-sm" onClick={() => { setLocal({}); setExpanded(false); }}>Cancel</button>
              <button className="btn btn-primary-owner btn-sm" onClick={save} disabled={saveMutation.isPending}>
                {saveMutation.isPending ? <Loader2 size={13} className="animate-spin" /> : <><Save size={13} /> Save Permissions</>}
              </button>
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
  const { register, handleSubmit, reset } = useForm();
  const saveMutation = useMutation({ mutationFn: (d: any) => businessApi.update(d), onSuccess: () => qc.invalidateQueries({ queryKey: ['business'] }) });

  if (isLoading) return <div className="skeleton" style={{ height: 300, borderRadius: 12 }} />;

  return (
    <form onSubmit={handleSubmit((d) => saveMutation.mutate(d))} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.875rem' }}>
        {[
          { name: 'name', label: 'Business Name', def: data?.name, full: true },
          { name: 'gstin', label: 'GSTIN', def: data?.gstin, mono: true },
          { name: 'pan', label: 'PAN', def: data?.pan, mono: true },
          { name: 'phone', label: 'Phone', def: data?.phone },
          { name: 'email', label: 'Email', def: data?.email, type: 'email', full: true },
          { name: 'address', label: 'Registered Address', def: data?.address, full: true },
          { name: 'city', label: 'City', def: data?.city },
          { name: 'state', label: 'State', def: data?.state },
          { name: 'pincode', label: 'Pincode', def: data?.pincode },
          { name: 'businessType', label: 'Business Type', def: data?.businessType },
        ].map(({ name, label, def, full, mono, type }) => (
          <div key={name} className="form-group" style={{ gridColumn: full ? 'span 2' : undefined, marginBottom: 0 }}>
            <label className="input-label">{label}</label>
            <input {...register(name)} className="input" defaultValue={def || ''} type={type || 'text'}
              style={mono ? { fontFamily: 'monospace', letterSpacing: '0.04em', textTransform: 'uppercase' } : {}} />
          </div>
        ))}
      </div>
      <button type="submit" disabled={saveMutation.isPending} className="btn btn-primary-owner" style={{ alignSelf: 'flex-start' }}>
        {saveMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : <><Save size={15} /> Save Profile</>}
      </button>
      {saveMutation.isSuccess && <span style={{ color: '#4ADE80', fontSize: '0.82rem' }}>✓ Saved successfully</span>}
    </form>
  );
}

// ── Departments section ───────────────────────────────────────
function DepartmentsSection() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['departments'], queryFn: () => businessApi.departments().then((r) => r.data) });
  const [name, setName] = useState('');
  const createMutation = useMutation({ mutationFn: (d: any) => businessApi.createDepartment(d), onSuccess: () => { qc.invalidateQueries({ queryKey: ['departments'] }); setName(''); } });

  const depts = data || [];
  return (
    <div>
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="New department name..." style={{ flex: 1 }}
          onKeyDown={(e) => e.key === 'Enter' && name.trim() && createMutation.mutate({ name })} />
        <button className="btn btn-primary-owner" onClick={() => name.trim() && createMutation.mutate({ name })} disabled={!name.trim() || createMutation.isPending}>
          <Plus size={15} /> Add
        </button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        {depts.map((d: any) => (
          <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', padding: '0.375rem 0.75rem', borderRadius: 99, background: 'rgba(92,107,192,0.12)', border: '1px solid rgba(92,107,192,0.3)', fontSize: '0.82rem' }}>
            {d.name}
            <span style={{ opacity: 0.35, fontSize: '0.7rem' }}>({d._count?.users || 0})</span>
          </div>
        ))}
        {depts.length === 0 && <p style={{ opacity: 0.3, fontSize: '0.85rem' }}>No departments yet</p>}
      </div>
    </div>
  );
}

// ── Security section ──────────────────────────────────────────
function SecuritySection() {
  const { user } = useAuthStore();
  const [show2FASetup, setShow2FASetup] = useState(false);
  const { data: qrData } = useQuery({
    queryKey: ['2fa-setup'],
    queryFn: () => import('@/lib/api').then((m) => m.authApi.setup2FA().then((r) => r.data)),
    enabled: show2FASetup,
  });
  const [totp, setTotp] = useState('');
  const verifyMutation = useMutation({ mutationFn: (code: string) => import('@/lib/api').then((m) => m.authApi.verify2FA(code)), onSuccess: () => setShow2FASetup(false) });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* 2FA */}
      <div className="glass-owner" style={{ padding: '1.125rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
          <div>
            <div style={{ fontWeight: 600 }}>Two-Factor Authentication (2FA)</div>
            <div style={{ fontSize: '0.78rem', opacity: 0.5, marginTop: '0.15rem' }}>TOTP via Google Authenticator / Authy</div>
          </div>
          <button className={`btn btn-sm ${show2FASetup ? 'btn-danger' : 'btn-primary-owner'}`} onClick={() => setShow2FASetup(!show2FASetup)}>
            {show2FASetup ? 'Cancel' : (user as any)?.isTwoFactorEnabled ? '✓ Reconfigure' : 'Enable 2FA'}
          </button>
        </div>
        {show2FASetup && qrData && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'flex', gap: '1.25rem', marginTop: '1rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <div style={{ textAlign: 'center' }}>
              <img src={qrData.qrCode} alt="2FA QR Code" style={{ width: 140, height: 140, borderRadius: 8, background: '#fff', padding: 4 }} />
              <div style={{ fontSize: '0.7rem', opacity: 0.4, marginTop: '0.375rem' }}>Scan with authenticator app</div>
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: '0.8rem', opacity: 0.6, marginBottom: '0.5rem' }}>Or enter secret manually:</p>
              <code style={{ fontSize: '0.8rem', background: 'rgba(255,255,255,0.06)', padding: '0.375rem 0.625rem', borderRadius: 6, display: 'block', marginBottom: '0.875rem', letterSpacing: '0.15em' }}>{qrData.secret}</code>
              <div className="form-group">
                <label className="input-label">Enter 6-digit code to verify</label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input className="input" value={totp} onChange={(e) => setTotp(e.target.value)} maxLength={6} placeholder="000000" style={{ fontFamily: 'monospace', fontSize: '1.1rem', letterSpacing: '0.2em', width: 140, textAlign: 'center' }} />
                  <button className="btn btn-primary-owner" onClick={() => verifyMutation.mutate(totp)} disabled={totp.length !== 6 || verifyMutation.isPending}>
                    {verifyMutation.isPending ? <Loader2 size={15} className="animate-spin" /> : 'Verify & Enable'}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </div>

      {/* Session info */}
      <div className="glass-owner" style={{ padding: '1.125rem' }}>
        <div style={{ fontWeight: 600, marginBottom: '0.625rem' }}>Active Session</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.875rem' }}>
          {[
            { label: 'Email', value: user?.email },
            { label: 'Role', value: user?.role },
            { label: '2FA Status', value: (user as any)?.isTwoFactorEnabled ? '✓ Enabled' : '✗ Disabled' },
          ].map(({ label, value }) => (
            <div key={label}>
              <div style={{ fontSize: '0.68rem', opacity: 0.4, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.2rem' }}>{label}</div>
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
    <div>
      <div className="page-header">
        <h1>⚙️ Settings</h1>
        <p style={{ opacity: 0.5, fontSize: '0.875rem', marginTop: '0.25rem' }}>
          Business profile · Department management · Permission engine · Security
        </p>
      </div>

      <div className="page-body">
        <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: '1.25rem', alignItems: 'start' }}>

          {/* Sidebar nav */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            {SECTIONS.map(({ key, label, icon: Icon }) => (
              <button key={key} onClick={() => setActive(key as Section)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.625rem', padding: '0.625rem 0.875rem', borderRadius: 8,
                  cursor: 'pointer', border: 'none', textAlign: 'left', width: '100%', transition: 'all 0.15s',
                  background: active === key ? 'rgba(92,107,192,0.15)' : 'rgba(255,255,255,0.03)',
                  color: active === key ? '#9FA8DA' : 'rgba(255,255,255,0.55)',
                  borderLeft: `3px solid ${active === key ? '#5C6BC0' : 'transparent'}`,
                }}>
                <Icon size={15} />
                <span style={{ fontWeight: active === key ? 600 : 400, fontSize: '0.875rem' }}>{label}</span>
              </button>
            ))}
          </div>

          {/* Content */}
          <AnimatePresence mode="wait">
            <motion.div key={active} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
              className="glass-owner" style={{ padding: '1.5rem', minHeight: 400 }}>
              <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                {(() => { const s = SECTIONS.find((s) => s.key === active); return s ? <><s.icon size={16} />{s.label}</> : null; })()}
              </h2>

              {active === 'business' && <BusinessProfile />}

              {active === 'departments' && <DepartmentsSection />}

              {active === 'permissions' && (
                <div>
                  <p style={{ opacity: 0.5, fontSize: '0.85rem', marginBottom: '1.25rem', lineHeight: 1.5 }}>
                    Grant granular module access per staff member. Staff can only see modules you enable here — all other modules are hidden from their portal.
                  </p>
                  {staffLoading
                    ? Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 60, borderRadius: 10, marginBottom: '0.5rem' }} />)
                    : !staffData?.data?.length
                      ? <div style={{ textAlign: 'center', padding: '3rem', opacity: 0.3 }}>No active staff members yet.</div>
                      : <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {staffData.data.map((s: any) => <StaffPermissionRow key={s.id} staff={s} />)}
                        </div>
                  }
                </div>
              )}

              {active === 'security' && <SecuritySection />}

              {active === 'notifications' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <p style={{ opacity: 0.5, fontSize: '0.85rem', marginBottom: '0.5rem' }}>Configure when to receive notifications and through which channels.</p>
                  {[
                    { label: 'Staff marks attendance',   sms: true,  push: true,  email: false },
                    { label: 'Late attendance alert',    sms: true,  push: true,  email: false },
                    { label: 'New invoice paid',         sms: false, push: true,  email: true  },
                    { label: 'Low stock alert',          sms: false, push: true,  email: false },
                    { label: 'Vehicle overspeed alert',  sms: true,  push: true,  email: false },
                    { label: 'File shared with staff',   sms: false, push: true,  email: false },
                    { label: 'Payroll processed',        sms: false, push: true,  email: true  },
                    { label: 'Payment reminder sent',    sms: true,  push: false, email: true  },
                  ].map(({ label, sms, push, email }) => (
                    <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.625rem 0.875rem', borderRadius: 8, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}>
                      <div style={{ flex: 1, fontSize: '0.875rem' }}>{label}</div>
                      {[{ l: 'SMS', v: sms }, { l: 'Push', v: push }, { l: 'Email', v: email }].map(({ l, v }) => (
                        <label key={l} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', cursor: 'pointer', fontSize: '0.78rem', opacity: 0.6 }}>
                          <input type="checkbox" defaultChecked={v} style={{ accentColor: '#5C6BC0', width: 14, height: 14, cursor: 'pointer' }} />{l}
                        </label>
                      ))}
                    </div>
                  ))}
                  <button className="btn btn-primary-owner btn-sm" style={{ alignSelf: 'flex-start', marginTop: '0.5rem' }}><Save size={13} /> Save Preferences</button>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
