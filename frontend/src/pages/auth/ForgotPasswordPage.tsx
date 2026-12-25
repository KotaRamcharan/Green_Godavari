import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Mail } from 'lucide-react';
import AnimatedLogo from '@/components/ui/AnimatedLogo';
import { authApi } from '@/lib';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();

  const [step, setStep] = useState<'request' | 'verify' | 'done'>('request');
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const sendOtp = async (isResend = false) => {
    const trimmed = identifier.trim();
    if (!trimmed) {
      setError('Enter your registered email or mobile number');
      return;
    }
    setError('');
    setInfo('');
    if (isResend) setResending(true);
    else setSubmitting(true);

    try {
      const res = await authApi.forgotPassword(trimmed);
      setStep('verify');
      setCooldown(60);
      setInfo(res.data?.message || 'If an account with a registered email exists, a 6-digit code has been sent.');
    } catch (err: any) {
      const retry = err.response?.data?.retryAfterSeconds;
      if (typeof retry === 'number' && retry > 0) setCooldown(retry);
      setError(err.response?.data?.error || 'Could not send verification code. Try again.');
    } finally {
      setSubmitting(false);
      setResending(false);
    }
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendOtp(false);
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const cleanOtp = otp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) return setError('Enter the 6-digit verification code from your email');
    if (newPassword.length < 8) return setError('New password must be at least 8 characters');
    if (newPassword !== confirmPassword) return setError('Passwords do not match');

    setSubmitting(true);
    try {
      await authApi.resetPassword(identifier.trim(), cleanOtp, newPassword);
      setStep('done');
      setTimeout(() => navigate('/login', { replace: true }), 1400);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not reset password. Please check the code.');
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
              {step === 'request' ? <Mail size={18} /> : <KeyRound size={18} />}
            </div>
            <h2 style={{ margin: 0, fontSize: '1.25rem' }}>
              {step === 'request' ? 'Forgot Password' : step === 'verify' ? 'Enter Reset Code' : 'Password Reset'}
            </h2>
          </div>

          {step === 'done' ? (
            <div style={{ marginTop: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', padding: '0.9rem 1rem', borderRadius: 12, background: 'var(--success-bg)', border: '1px solid var(--success-border)', color: 'var(--success)', fontWeight: 700, fontSize: '0.88rem' }}>
                <CheckCircle2 size={18} /> Password updated! Returning to login…
              </div>
              <div style={{ textAlign: 'center', marginTop: '1rem' }}>
                <Link to="/login" className="btn btn-primary-owner" style={{ justifyContent: 'center', width: '100%', textDecoration: 'none' }}>
                  Go to Login
                </Link>
              </div>
            </div>
          ) : (
            <>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '1.25rem', lineHeight: 1.45 }}>
                {step === 'request'
                  ? 'Enter your registered email or mobile number. We will send a 6-digit OTP to your email address.'
                  : 'Check your email inbox (and spam folder) for the 6-digit verification code.'}
              </p>

              {error && (
                <div style={{ padding: '0.625rem 0.875rem', borderRadius: 8, marginBottom: '0.9rem', background: 'var(--error-bg)', border: '1px solid var(--error-border)', color: 'var(--error)', fontSize: '0.82rem' }}>
                  {error}
                </div>
              )}

              {info && (
                <div style={{ padding: '0.625rem 0.875rem', borderRadius: 8, marginBottom: '0.9rem', background: 'var(--success-bg)', border: '1px solid var(--success-border)', color: 'var(--success)', fontSize: '0.82rem' }}>
                  {info}
                </div>
              )}

              {step === 'request' ? (
                <form onSubmit={handleRequestSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
                  <div className="form-group">
                    <label className="input-label">Email or Mobile Number</label>
                    <input
                      className="input"
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Enter email or mobile number"
                      autoComplete="username"
                      autoFocus
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn btn-lg btn-primary-owner"
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    {submitting ? (
                      <><Loader2 size={18} className="animate-spin" /> Sending code...</>
                    ) : (
                      'Send 6-Digit Code'
                    )}
                  </button>

                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center', lineHeight: 1.4 }}>
                    Staff without an email can ask the Owner to reset their password.
                  </p>
                </form>
              ) : (
                <form onSubmit={handleVerifySubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                  <div className="form-group">
                    <label className="input-label">6-Digit Code</label>
                    <input
                      className="input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      autoFocus
                      style={{ letterSpacing: '0.35em', fontWeight: 700, fontSize: '1.15rem', textAlign: 'center' }}
                    />
                  </div>

                  <div className="form-group">
                    <label className="input-label">New Password</label>
                    <div style={{ position: 'relative' }}>
                      <input
                        className="input"
                        type={showPass ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        autoComplete="new-password"
                        style={{ paddingRight: '2.75rem' }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        aria-label={showPass ? 'Hide password' : 'Show password'}
                        style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
                      >
                        {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="input-label">Confirm New Password</label>
                    <input
                      className="input"
                      type={showPass ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      autoComplete="new-password"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn btn-lg btn-primary-owner"
                    style={{ width: '100%', justifyContent: 'center', marginTop: '0.2rem' }}
                  >
                    {submitting ? (
                      <><Loader2 size={18} className="animate-spin" /> Resetting...</>
                    ) : (
                      'Reset Password'
                    )}
                  </button>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.15rem', fontSize: '0.8rem' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => { setStep('request'); setError(''); setInfo(''); }}
                    >
                      Change email
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={cooldown > 0 || resending}
                      onClick={() => sendOtp(true)}
                      style={{ color: cooldown > 0 ? 'var(--text-muted)' : 'var(--accent)' }}
                    >
                      {resending ? 'Sending…' : cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                    </button>
                  </div>
                </form>
              )}

              <div style={{ textAlign: 'center', marginTop: '1.1rem' }}>
                <Link
                  to="/login"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', color: 'var(--text-secondary)', textDecoration: 'none', fontWeight: 600 }}
                >
                  <ArrowLeft size={14} /> Back to Login
                </Link>
              </div>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
