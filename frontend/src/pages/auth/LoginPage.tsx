import AnimatedLogo from '@/components/ui/AnimatedLogo';
import { InstallAppPrompt } from '@/components/ui';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, ArrowRight, Loader2 } from 'lucide-react';
import { authApi } from '@/lib';
import { useAuthStore } from '@/stores';

const loginSchema = z.object({
  email: z.string().min(1, 'Email or mobile number is required'),
  password: z.string().min(1, 'Password is required'),
  portal: z.enum(['owner', 'staff']),
});
type LoginForm = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setAuth } = useAuthStore();
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState(() =>
    searchParams.get('reason') === 'removed'
      ? 'Your access to Green Godavari has been removed by the owner.'
      : ''
  );
  const [activePortal, setActivePortal] = useState<'owner' | 'staff'>('owner');

  const { register, handleSubmit, formState: { errors, isSubmitting }, setValue } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { portal: 'owner' },
  });

  const onSubmit = async (data: LoginForm) => {
    setError('');
    try {
      const res = await authApi.login(data.email, data.password);
      const { user, accessToken, refreshToken } = res.data;

      // Validate portal match
      if (data.portal === 'owner' && user.role !== 'OWNER' && user.role !== 'ADMIN') {
        return setError('This account does not have Owner access.');
      }
      if (data.portal === 'staff' && (user.role === 'OWNER' || user.role === 'ADMIN')) {
        return setError('Owners should login via the Owner portal.');
      }

      setAuth(user, accessToken, refreshToken);
      if (user.mustChangePassword) {
        navigate('/change-password', { replace: true });
      } else {
        navigate(user.role === 'OWNER' || user.role === 'ADMIN' ? '/owner/dashboard' : '/staff/customers');
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Login failed. Try again.');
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
        {/* Brand Logo */}
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.25rem' }}>
          <AnimatedLogo
            style={{ height: 44, width: 'auto', objectFit: 'contain' }}
          />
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
                  ? (portal === 'owner' ? 'var(--owner-primary)' : 'var(--staff-accent-raw)')
                  : 'transparent',
                color: activePortal === portal ? '#fff' : 'var(--text-secondary)',
                boxShadow: activePortal === portal
                  ? (portal === 'owner' ? '0 2px 8px var(--owner-glow)' : '0 2px 8px var(--staff-accent-glow)')
                  : 'none',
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
                background: 'var(--error-bg)', border: '1px solid var(--error-border)',
                color: 'var(--error)', fontSize: '0.85rem',
              }}
            >
              {error}
            </motion.div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="form-group">
              <label className="input-label">
                Mobile Number or Email
              </label>
              <input
                {...register('email')}
                className="input"
                type="text"
                placeholder="Enter mobile number or email"
                autoComplete="username"
              />
              {errors.email && <span className="input-error">{errors.email.message}</span>}
            </div>

            <div className="form-group">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <label className="input-label" style={{ marginBottom: 0 }}>Password</label>
                <Link
                  to="/forgot-password"
                  style={{ fontSize: '0.76rem', color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}
                >
                  Forgot password?
                </Link>
              </div>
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

        <InstallAppPrompt />

        <p style={{ textAlign: 'center', marginTop: '1.25rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          © Green Godavari Business System
        </p>
      </motion.div>
    </div>
  );
}
