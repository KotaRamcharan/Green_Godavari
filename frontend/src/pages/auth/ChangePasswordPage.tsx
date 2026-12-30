import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Eye, EyeOff, KeyRound, Loader2, ArrowLeft, LogOut, CheckCircle2 } from 'lucide-react';
import AnimatedLogo from '@/components/ui/AnimatedLogo';
import { useQueryClient } from '@tanstack/react-query';
import { authApi, performLogout } from '@/lib';
import { useAuthStore } from '@/stores';

export default function ChangePasswordPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user, updateUser } = useAuthStore();
  const isForced = Boolean(user?.mustChangePassword);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const homePath = user?.role === 'OWNER' || user?.role === 'ADMIN' ? '/owner/dashboard' : '/staff/customers';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!currentPassword) return setError('Enter your current/default password');
    if (newPassword.length < 8) return setError('New password must be at least 8 characters');
    if (newPassword === currentPassword) return setError('Choose a password different from the default password');
    if (newPassword !== confirmPassword) return setError('New passwords do not match');

    setSubmitting(true);
    try {
      await authApi.changePassword(currentPassword, newPassword);
      updateUser({ mustChangePassword: false });
      setDone(true);
      setTimeout(() => navigate(homePath, { replace: true }), 900);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not update password. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-container">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        style={{ width: '100%', maxWidth: 420 }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.25rem' }}>
          <AnimatedLogo style={{ height: 42, width: 'auto', objectFit: 'contain' }} />
        </div>

        <div className="auth-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.35rem' }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: 'var(--accent-subtle)',
                color: 'var(--accent)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <KeyRound size={18} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.2rem' }}>
                {isForced ? 'Set Your New Password' : 'Change Password'}
              </h2>
            </div>
          </div>

          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '1.25rem', lineHeight: 1.45 }}>
            {isForced
              ? 'Your owner set a default password for your account. Create your own private password before continuing.'
              : 'Update your account password anytime.'}
          </p>

          {done ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', padding: '0.9rem 1rem', borderRadius: 12, background: 'var(--success-bg)', border: '1px solid var(--success-border)', color: 'var(--success)', fontWeight: 700, fontSize: '0.88rem' }}>
              <CheckCircle2 size={18} /> Password updated! Opening portal…
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              {error && (
                <div style={{ padding: '0.625rem 0.875rem', borderRadius: 8, background: 'var(--error-bg)', border: '1px solid var(--error-border)', color: 'var(--error)', fontSize: '0.82rem' }}>
                  {error}
                </div>
              )}

              <div className="form-group">
                <label className="input-label">
                  {isForced ? 'Default Password (set by Owner)' : 'Current Password'}
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    className="input"
                    type={showCurrent ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    autoComplete="current-password"
                    autoFocus
                    style={{ paddingRight: '2.75rem' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((v) => !v)}
                    aria-label={showCurrent ? 'Hide password' : 'Show password'}
                    style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
                  >
                    {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label className="input-label">New Password</label>
                <div style={{ position: 'relative' }}>
                  <input
                    className="input"
                    type={showNew ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    autoComplete="new-password"
                    style={{ paddingRight: '2.75rem' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((v) => !v)}
                    aria-label={showNew ? 'Hide password' : 'Show password'}
                    style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
                  >
                    {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label className="input-label">Confirm New Password</label>
                <input
                  className="input"
                  type={showNew ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  autoComplete="new-password"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`btn btn-lg ${user?.role === 'OWNER' ? 'btn-primary-owner' : 'btn-primary-staff'}`}
                style={{ width: '100%', justifyContent: 'center', marginTop: '0.25rem' }}
              >
                {submitting ? (
                  <><Loader2 size={18} className="animate-spin" /> Updating...</>
                ) : (
                  <>Update Password</>
                )}
              </button>

              <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', marginTop: '0.25rem' }}>
                {!isForced ? (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(homePath)}>
                    <ArrowLeft size={14} /> Back
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ color: 'var(--error)' }}
                    onClick={() => { performLogout(qc); navigate('/login', { replace: true }); }}
                  >
                    <LogOut size={14} /> Logout
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
