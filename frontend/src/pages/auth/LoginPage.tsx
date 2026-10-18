import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, Zap, ArrowRight, Shield, Loader2 } from 'lucide-react';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

const loginSchema = z.object({
  email: z.string().email('Valid email required'),
  password: z.string().min(1, 'Password required'),
  totpCode: z.string().optional(),
  portal: z.enum(['owner', 'staff']),
});
type LoginForm = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();
  const [showPass, setShowPass] = useState(false);
  const [twoFARequired, setTwoFARequired] = useState(false);
  const [error, setError] = useState('');
  const [activePortal, setActivePortal] = useState<'owner' | 'staff'>('owner');

  const { register, handleSubmit, formState: { errors, isSubmitting }, setValue } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { portal: 'owner' },
  });

  const onSubmit = async (data: LoginForm) => {
    setError('');
    try {
      const res = await authApi.login(data.email, data.password, data.totpCode);
      const { user, accessToken, refreshToken } = res.data;

      // Validate portal match
      if (data.portal === 'owner' && user.role !== 'OWNER' && user.role !== 'ADMIN') {
        return setError('This account does not have Owner access.');
      }
      if (data.portal === 'staff' && user.role === 'OWNER') {
        return setError('Owners should login via the Owner portal.');
      }

      setAuth(user, accessToken, refreshToken);
      navigate(user.role === 'OWNER' ? '/owner/dashboard' : '/staff/dashboard');
    } catch (err: any) {
      if (err.response?.data?.twoFARequired) {
        setTwoFARequired(true);
      } else {
        setError(err.response?.data?.error || 'Login failed. Try again.');
      }
    }
  };

  const isOwner = activePortal === 'owner';

  return (
    <div className="auth-container">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        style={{ width: '100%', maxWidth: 420 }}
      >
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
            <img
              src="/green_godavari_transparent.png"
              alt="Green Godavari"
              style={{ height: 64, maxWidth: 220, objectFit: 'contain' }}
            />
          </div>
          <h1 style={{ fontSize: '1.6rem', color: 'var(--text-primary)', marginBottom: '0.2rem' }}>Green Godavari</h1>
          <p style={{ color: 'var(--accent)', fontWeight: 700, fontSize: '0.8rem', letterSpacing: '0.08em' }}>
            BUSINESS MANAGEMENT PORTAL
          </p>
        </div>

        {/* Portal selector */}
        <div style={{
          display: 'grid', gridTemplateColumns: '1fr 1fr',
          gap: '0.5rem', marginBottom: '1.5rem',
          padding: '0.375rem',
          background: 'var(--bg-overlay)',
          borderRadius: 10,
          border: '1px solid var(--border)',
        }}>
          {(['owner', 'staff'] as const).map((portal) => (
            <button
              key={portal}
              onClick={() => { setActivePortal(portal); setValue('portal', portal); setError(''); }}
              style={{
                padding: '0.625rem', borderRadius: 8, cursor: 'pointer',
                fontWeight: 600, fontSize: '0.875rem', border: 'none',
                transition: 'all 0.2s',
                background: activePortal === portal
                  ? 'var(--accent)'
                  : 'transparent',
                color: activePortal === portal ? '#fff' : 'var(--text-secondary)',
                boxShadow: activePortal === portal ? '0 2px 6px rgba(62,120,29,0.25)' : 'none',
              }}
            >
              {portal === 'owner' ? '🏢 Owner' : '👤 Staff'}
            </button>
          ))}
        </div>

        {/* Form card */}
        <div className="auth-card">
          <h2 style={{ marginBottom: '0.25rem', fontSize: '1.375rem' }}>
            {isOwner ? 'Owner Login' : 'Staff Login'}
          </h2>
          <p style={{ fontSize: '0.8rem', marginBottom: '1.5rem' }}>
            {isOwner ? 'Full access to manage your business' : 'Access your assigned modules'}
          </p>

          {error && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              style={{
                padding: '0.625rem 0.875rem', borderRadius: 8, marginBottom: '1rem',
                background: '#FEE2E2', border: '1px solid #FECACA',
                color: '#DC2626', fontSize: '0.85rem',
              }}
            >
              {error}
            </motion.div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="form-group">
              <label className="input-label">Email</label>
              <input
                {...register('email')}
                className="input"
                type="email"
                placeholder="you@company.com"
                autoComplete="email"
              />
              {errors.email && <span className="input-error">{errors.email.message}</span>}
            </div>

            <div className="form-group">
              <label className="input-label">Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  {...register('password')}
                  className="input"
                  type={showPass ? 'text' : 'password'}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  style={{ paddingRight: '2.75rem' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  style={{
                    position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)',
                  }}
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {errors.password && <span className="input-error">{errors.password.message}</span>}
            </div>

            {twoFARequired && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="form-group">
                <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                  <Shield size={13} /> 2FA Code (Authenticator)
                </label>
                <input
                  {...register('totpCode')}
                  className="input"
                  type="text"
                  placeholder="000000"
                  maxLength={6}
                  autoFocus
                />
              </motion.div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className={`btn btn-lg ${isOwner ? 'btn-primary-owner' : 'btn-primary-staff'}`}
              style={{ width: '100%', justifyContent: 'center', marginTop: '0.5rem' }}
            >
              {isSubmitting ? (
                <><Loader2 size={18} className="animate-spin" /> Signing in...</>
              ) : (
                <>Sign in <ArrowRight size={18} /></>
              )}
            </button>
          </form>

          {isOwner && (
            <div style={{ textAlign: 'center', marginTop: '1.25rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              New business?{' '}
              <Link to="/register" style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}>
                Create account
              </Link>
            </div>
          )}
        </div>

        <p style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          © Green Godavari Business System
        </p>
      </motion.div>
    </div>
  );
}
