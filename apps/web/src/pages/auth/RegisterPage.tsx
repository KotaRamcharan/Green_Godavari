import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Eye, EyeOff, Zap, ArrowRight, Building2, User, Mail,
  Phone, Lock, CheckCircle2, Loader2, Shield,
} from 'lucide-react';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

// ─── Validation Schema ────────────────────────────────────────
const registerSchema = z.object({
  businessName: z.string().min(2, 'Business name must be at least 2 characters'),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Enter a valid email address'),
  phone: z.string().optional(),
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Must contain an uppercase letter')
    .regex(/[0-9]/, 'Must contain a number'),
  confirmPassword: z.string().min(1, 'Please confirm your password'),
}).refine((d) => d.password === d.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

type RegisterForm = z.infer<typeof registerSchema>;

// ─── Password Strength ────────────────────────────────────────
function getStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const levels = [
    { label: '', color: 'rgba(255,255,255,0.1)' },
    { label: 'Weak', color: '#EF4444' },
    { label: 'Fair', color: '#F59E0B' },
    { label: 'Good', color: '#3B82F6' },
    { label: 'Strong', color: '#22C55E' },
    { label: 'Very Strong', color: '#10B981' },
  ];
  return { score, ...levels[Math.min(score, 5)] };
}

// ─── Component ────────────────────────────────────────────────
export default function RegisterPage() {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const {
    register, handleSubmit, watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  });

  const pwValue = watch('password') || '';
  const strength = getStrength(pwValue);

  const onSubmit = async (data: RegisterForm) => {
    setError('');
    try {
      const res = await authApi.register({
        businessName: data.businessName,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone || undefined,
        password: data.password,
      });
      const { user, accessToken, refreshToken } = res.data;
      setSuccess(true);
      setTimeout(() => {
        setAuth(user, accessToken, refreshToken);
        navigate('/owner/dashboard');
      }, 1200);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Registration failed. Please try again.');
    }
  };

  return (
    <div
      className="auth-container"
      style={{
        background: `
          radial-gradient(ellipse at 20% 20%, rgba(26,35,126,0.5) 0%, transparent 55%),
          radial-gradient(ellipse at 80% 80%, rgba(92,107,192,0.3) 0%, transparent 50%),
          radial-gradient(ellipse at 60% 10%, rgba(63,81,181,0.2) 0%, transparent 40%),
          linear-gradient(180deg, #050C2E 0%, #0D1B4A 100%)
        `,
        alignItems: 'flex-start',
        paddingTop: '2rem',
        paddingBottom: '2rem',
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        style={{ width: '100%', maxWidth: 480 }}
      >
        {/* ── Logo ── */}
        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.1, duration: 0.4 }}
            style={{
              width: 56, height: 56, borderRadius: 16, margin: '0 auto 1rem',
              background: 'linear-gradient(135deg, #5C6BC0, #1A237E)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 8px 32px rgba(26,35,126,0.6)',
            }}
          >
            <Zap size={24} color="#fff" />
          </motion.div>
          <h1 style={{ fontSize: '1.75rem', marginBottom: '0.25rem' }}>Buzcore</h1>
          <p style={{ opacity: 0.5, fontSize: '0.875rem' }}>Unified Business Management</p>
        </div>

        {/* ── Card ── */}
        <div
          className="auth-card"
          style={{
            maxWidth: 480,
            borderColor: 'rgba(92,107,192,0.3)',
            boxShadow: '0 24px 80px rgba(26,35,126,0.4)',
          }}
        >
          {success ? (
            /* ── Success State ── */
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              style={{ textAlign: 'center', padding: '1.5rem 0' }}
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                style={{
                  width: 64, height: 64, borderRadius: '50%', margin: '0 auto 1.25rem',
                  background: 'rgba(34,197,94,0.15)', border: '2px solid rgba(34,197,94,0.4)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >
                <CheckCircle2 size={32} color="#22C55E" />
              </motion.div>
              <h2 style={{ marginBottom: '0.5rem' }}>Account Created!</h2>
              <p style={{ opacity: 0.6, fontSize: '0.875rem' }}>
                Welcome to Buzcore. Redirecting to your dashboard…
              </p>
            </motion.div>
          ) : (
            <>
              <div style={{ marginBottom: '1.75rem' }}>
                <h2 style={{ marginBottom: '0.25rem', fontSize: '1.375rem' }}>Create Your Account</h2>
                <p style={{ opacity: 0.5, fontSize: '0.8rem' }}>
                  Start managing your business with Buzcore
                </p>
              </div>

              {/* ── Error Banner ── */}
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  style={{
                    padding: '0.625rem 0.875rem', borderRadius: 8, marginBottom: '1.25rem',
                    background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)',
                    color: '#FCA5A5', fontSize: '0.85rem',
                  }}
                >
                  {error}
                </motion.div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

                {/* ── Business Name ── */}
                <div className="form-group">
                  <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                    <Building2 size={12} />
                    Business Name
                  </label>
                  <input
                    {...register('businessName')}
                    className="input"
                    id="register-business-name"
                    type="text"
                    placeholder="Acme Corp Pvt Ltd"
                    autoComplete="organization"
                    style={errors.businessName ? { borderColor: 'rgba(239,68,68,0.5)' } : {}}
                  />
                  {errors.businessName && <span className="input-error">{errors.businessName.message}</span>}
                </div>

                {/* ── First + Last Name ── */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="form-group">
                    <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                      <User size={12} />
                      First Name
                    </label>
                    <input
                      {...register('firstName')}
                      className="input"
                      id="register-first-name"
                      type="text"
                      placeholder="John"
                      autoComplete="given-name"
                      style={errors.firstName ? { borderColor: 'rgba(239,68,68,0.5)' } : {}}
                    />
                    {errors.firstName && <span className="input-error">{errors.firstName.message}</span>}
                  </div>
                  <div className="form-group">
                    <label className="input-label">Last Name</label>
                    <input
                      {...register('lastName')}
                      className="input"
                      id="register-last-name"
                      type="text"
                      placeholder="Doe"
                      autoComplete="family-name"
                      style={errors.lastName ? { borderColor: 'rgba(239,68,68,0.5)' } : {}}
                    />
                    {errors.lastName && <span className="input-error">{errors.lastName.message}</span>}
                  </div>
                </div>

                {/* ── Email ── */}
                <div className="form-group">
                  <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                    <Mail size={12} />
                    Work Email
                  </label>
                  <input
                    {...register('email')}
                    className="input"
                    id="register-email"
                    type="email"
                    placeholder="you@company.com"
                    autoComplete="email"
                    style={errors.email ? { borderColor: 'rgba(239,68,68,0.5)' } : {}}
                  />
                  {errors.email && <span className="input-error">{errors.email.message}</span>}
                </div>

                {/* ── Phone (optional) ── */}
                <div className="form-group">
                  <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                    <Phone size={12} />
                    Phone <span style={{ opacity: 0.45, fontWeight: 400 }}>(optional)</span>
                  </label>
                  <input
                    {...register('phone')}
                    className="input"
                    id="register-phone"
                    type="tel"
                    placeholder="+91 9876543210"
                    autoComplete="tel"
                  />
                </div>

                {/* ── Password ── */}
                <div className="form-group">
                  <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                    <Lock size={12} />
                    Password
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      {...register('password')}
                      className="input"
                      id="register-password"
                      type={showPass ? 'text' : 'password'}
                      placeholder="Min 8 chars, 1 uppercase, 1 number"
                      autoComplete="new-password"
                      style={{
                        paddingRight: '2.75rem',
                        ...(errors.password ? { borderColor: 'rgba(239,68,68,0.5)' } : {}),
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      id="toggle-password-visibility"
                      style={{
                        position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)',
                        background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.4)',
                      }}
                    >
                      {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>

                  {/* Strength bar */}
                  {pwValue.length > 0 && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ marginTop: '0.5rem' }}>
                      <div style={{ display: 'flex', gap: '4px', marginBottom: '0.25rem' }}>
                        {[1, 2, 3, 4, 5].map((i) => (
                          <div
                            key={i}
                            style={{
                              flex: 1, height: 3, borderRadius: 99,
                              background: i <= strength.score ? strength.color : 'rgba(255,255,255,0.1)',
                              transition: 'background 0.3s',
                            }}
                          />
                        ))}
                      </div>
                      {strength.label && (
                        <span style={{ fontSize: '0.7rem', color: strength.color, fontWeight: 600 }}>
                          {strength.label}
                        </span>
                      )}
                    </motion.div>
                  )}

                  {errors.password && <span className="input-error">{errors.password.message}</span>}
                </div>

                {/* ── Confirm Password ── */}
                <div className="form-group">
                  <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
                    <Shield size={12} />
                    Confirm Password
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      {...register('confirmPassword')}
                      className="input"
                      id="register-confirm-password"
                      type={showConfirm ? 'text' : 'password'}
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                      style={{
                        paddingRight: '2.75rem',
                        ...(errors.confirmPassword ? { borderColor: 'rgba(239,68,68,0.5)' } : {}),
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm(!showConfirm)}
                      id="toggle-confirm-visibility"
                      style={{
                        position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)',
                        background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.4)',
                      }}
                    >
                      {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {errors.confirmPassword && <span className="input-error">{errors.confirmPassword.message}</span>}
                </div>

                {/* ── Terms notice ── */}
                <p style={{ fontSize: '0.75rem', opacity: 0.45, lineHeight: 1.6 }}>
                  By creating an account you agree to Buzcore's{' '}
                  <span style={{ color: '#5C6BC0', cursor: 'pointer' }}>Terms of Service</span>{' '}
                  and{' '}
                  <span style={{ color: '#5C6BC0', cursor: 'pointer' }}>Privacy Policy</span>.
                </p>

                {/* ── Submit ── */}
                <button
                  type="submit"
                  id="register-submit-btn"
                  disabled={isSubmitting}
                  className="btn btn-lg btn-primary-owner"
                  style={{ width: '100%', justifyContent: 'center', marginTop: '0.25rem' }}
                >
                  {isSubmitting ? (
                    <><Loader2 size={18} className="animate-spin" /> Creating account…</>
                  ) : (
                    <>Create Business Account <ArrowRight size={18} /></>
                  )}
                </button>
              </form>

              {/* ── Login link ── */}
              <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.8rem', opacity: 0.6 }}>
                Already have an account?{' '}
                <Link to="/login" style={{ color: '#5C6BC0', fontWeight: 600, textDecoration: 'none' }}>
                  Sign in
                </Link>
              </div>
            </>
          )}
        </div>

        <p style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.75rem', opacity: 0.35 }}>
          © 2024 Buzcore · Unified Business Platform
        </p>
      </motion.div>
    </div>
  );
}
