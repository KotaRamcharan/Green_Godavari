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
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{
            width: 56, height: 56, borderRadius: 16, margin: '0 auto 1rem',
            background: isOwner
              ? 'linear-gradient(135deg, #4F46E5, #3730A3)'
              : 'linear-gradient(135deg, #0D9488, #0F766E)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: isOwner ? '0 8px 24px rgba(79,70,229,0.3)' : '0 8px 24px rgba(13,148,136,0.3)',
          }}>
            <Zap size={24} color="#fff" />
          </div>
          <h1 style={{ fontSize: '1.75rem', marginBottom: '0.25rem' }}>Buzcore</h1>
          <p>Unified Business Management</p>
        </div>

        {/* Portal selector */}
        <div style={{
          display: 'grid', gridTemplateColumns: '1fr 1fr',
          gap: '0.5rem', marginBottom: '1.5rem',
          padding: '0.375rem',
          background: '#F1F5F9',
          borderRadius: 10,
          border: '1px solid #E2E8F0',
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
                  ? portal === 'owner'
                    ? 'linear-gradient(135deg, #4F46E5, #3730A3)'
                    : 'linear-gradient(135deg, #0D9488, #0F766E)'
                  : 'transparent',
                color: activePortal === portal ? '#fff' : '#64748B',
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
                background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)',
                color: '#FCA5A5', fontSize: '0.85rem',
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
                    background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.4)',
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
            <div style={{ textAlign: 'center', marginTop: '1.25rem', fontSize: '0.8rem', color: '#64748B' }}>
              New business?{' '}
              <Link to="/register" style={{ color: '#4F46E5', fontWeight: 600, textDecoration: 'none' }}>
                Create account
              </Link>
            </div>
          )}
        </div>

        <p style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.75rem', color: '#94A3B8' }}>
          © 2024 Buzcore · Unified Business Platform
        </p>
      </motion.div>
    </div>
  );
}
