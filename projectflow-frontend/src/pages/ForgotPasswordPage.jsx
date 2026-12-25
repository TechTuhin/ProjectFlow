import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { authApi } from '../api/services';
import { useTheme } from '../context/ThemeContext';
import { extractErrorMessage } from '../api/axiosClient';

const AuthBackground3D = lazy(() => import('../components/landing3d/AuthBackground3D'));

function ProjectFlowLogoMark() {
  return (
    <span className="pf-arch-logo" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <rect x="3" y="3" width="7" height="7" rx="1.8" stroke="#D6A52C" strokeWidth="2.1" />
        <rect x="14" y="14" width="7" height="7" rx="1.8" stroke="#D6A52C" strokeWidth="2.1" />
        <path d="M10 6.5H14.5C16.1569 6.5 17.5 7.84315 17.5 9.5V14" stroke="#D6A52C" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M6.5 10V14.5C6.5 16.1569 7.84315 17.5 9.5 17.5H14" stroke="#D6A52C" strokeWidth="1.8" strokeLinecap="round" opacity="0.65" />
      </svg>
    </span>
  );
}

const EASE_CLASSY = [0.22, 1, 0.36, 1];
const RESEND_COOLDOWN_SEC = 30;

export default function ForgotPasswordPage() {
  const { theme, toggleTheme } = useTheme();
  const [error, setError] = useState('');
  const [sentEmail, setSentEmail] = useState('');
  const [sentMessage, setSentMessage] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm();

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const sendReset = async (email) => {
    const cleanEmail = email.trim().toLowerCase();
    const res = await authApi.forgotPassword(cleanEmail);
    setSentEmail(cleanEmail);
    setSentMessage(
      res.data?.message ||
        'If an account exists for that email, a password reset link has been sent.'
    );
    setCooldown(RESEND_COOLDOWN_SEC);
  };

  const onSubmit = async ({ email }) => {
    setError('');
    try {
      await sendReset(email);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to request password reset. Please try again.'));
    }
  };

  const handleResend = async () => {
    if (!sentEmail || cooldown > 0 || resending) return;
    setError('');
    setResending(true);
    try {
      await sendReset(sentEmail);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to resend reset link.'));
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="pf-auth-shell min-vh-100 d-flex flex-column position-relative overflow-hidden">
      {/* Top Bar */}
      <div
        className="container-fluid px-3 px-md-5 py-3 d-flex align-items-center justify-content-between position-relative"
        style={{ zIndex: 10 }}
      >
        <Link to="/" className="d-flex align-items-center gap-2 text-decoration-none fw-bold" style={{ color: 'var(--pf-text)' }}>
          <ProjectFlowLogoMark />
          <span style={{ letterSpacing: '-0.02em', fontSize: '1.05rem' }}>ProjectFlow</span>
        </Link>
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="pf-hdr-icon-btn"
            onClick={toggleTheme}
            aria-label="Toggle theme"
          >
            <i className={`bi ${theme === 'dark' ? 'bi-sun' : 'bi-moon-stars'}`} />
          </button>
          <Link to="/login" className="pf-hdr-login">
            Login
          </Link>
        </div>
      </div>

      {/* Main Split Architectural Layout */}
      <div
        className="container-fluid px-3 px-md-5 flex-grow-1 d-flex align-items-center position-relative py-4"
        style={{ zIndex: 5 }}
      >
        <div className="row w-100 g-4 align-items-center">
          {/* Left Visual Column */}
          <div
            className="col-lg-6 col-xl-7 d-none d-lg-flex flex-column justify-content-between position-relative"
            style={{ minHeight: '72vh' }}
          >
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.95, ease: EASE_CLASSY }}
              style={{ maxWidth: 460, zIndex: 2 }}
            >
              <span className="pf-pill-gold d-inline-block mb-3">
                Account Recovery
              </span>
              <h2
                className="fw-bold mb-2"
                style={{ fontSize: 'clamp(1.9rem, 3vw, 2.75rem)', letterSpacing: '-0.035em', lineHeight: 1.1 }}
              >
                Regain access{' '}
                <span style={{ color: '#C99A2E' }}>safely and quickly.</span>
              </h2>
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)', lineHeight: 1.65 }}>
                Reset links are cryptographically generated, single-use, and expire after 1 hour. Completing a reset automatically revokes all previous sessions.
              </p>
            </motion.div>

            <div className="flex-grow-1 position-relative" style={{ minHeight: 340 }}>
              <Suspense fallback={null}>
                <AuthBackground3D />
              </Suspense>
            </div>
          </div>

          {/* Right Column — Card */}
          <div className="col-lg-6 col-xl-5 d-flex justify-content-center justify-content-lg-end">
            <motion.div
              className="pf-auth-card w-100"
              style={{ maxWidth: 450 }}
              initial={{ opacity: 0, y: 26, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.85, delay: 0.1, ease: EASE_CLASSY }}
            >
              <div className="pf-auth-card-accent" />
              <div className="p-4 p-md-5">
                {sentEmail ? (
                  <div className="text-center">
                    <div
                      className="d-inline-flex align-items-center justify-content-center rounded-circle mb-3"
                      style={{ width: 58, height: 58, background: 'rgba(214, 165, 44, 0.14)', color: '#C99A2E' }}
                    >
                      <i className="bi bi-envelope-check fs-2" />
                    </div>
                    <h3 className="fw-bold mb-1" style={{ letterSpacing: '-0.03em' }}>
                      Check your inbox
                    </h3>
                    <p className="small mb-3" style={{ color: 'var(--pf-text-muted)', lineHeight: 1.6 }}>
                      {sentMessage}
                    </p>

                    <div
                      className="rounded-3 px-3 py-2 mb-3 small text-start"
                      style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}
                    >
                      <div className="d-flex justify-content-between align-items-center">
                        <span style={{ color: 'var(--pf-text-muted)' }}>Requested for</span>
                        <span className="fw-semibold text-truncate ms-2">{sentEmail}</span>
                      </div>
                      <div className="d-flex justify-content-between align-items-center mt-1">
                        <span style={{ color: 'var(--pf-text-muted)' }}>Link expires in</span>
                        <span className="fw-medium">1 hour (single-use)</span>
                      </div>
                    </div>

                    {error && (
                      <div className="alert alert-danger py-2 small rounded-3" role="alert">
                        {error}
                      </div>
                    )}

                    <div className="d-flex flex-column gap-2">
                      <Link
                        to="/reset-password"
                        className="pf-hdr-cta w-100 justify-content-center"
                        style={{ height: 44 }}
                      >
                        <span>Enter reset token</span>
                        <span className="pf-hdr-arrow" aria-hidden="true">→</span>
                      </Link>
                      <button
                        type="button"
                        className="btn pf-btn-ghost btn-sm"
                        disabled={cooldown > 0 || resending}
                        onClick={handleResend}
                      >
                        {resending
                          ? 'Sending...'
                          : cooldown > 0
                          ? `Resend available in ${cooldown}s`
                          : 'Resend reset link'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-link btn-sm text-decoration-none"
                        style={{ color: 'var(--pf-text-muted)' }}
                        onClick={() => {
                          setSentEmail('');
                          setError('');
                        }}
                      >
                        Use a different email address
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="mb-4">
                      <div
                        className="d-inline-flex align-items-center justify-content-center rounded-3 mb-3"
                        style={{ width: 44, height: 44, background: 'rgba(214, 165, 44, 0.14)', color: '#C99A2E' }}
                      >
                        <i className="bi bi-key fs-5" />
                      </div>
                      <h3 className="fw-bold mb-1" style={{ letterSpacing: '-0.03em' }}>
                        Forgot password?
                      </h3>
                      <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>
                        Enter your registered email and we&apos;ll send a secure link to reset your password.
                      </p>
                    </div>

                    {error && (
                      <div className="alert alert-danger py-2 small rounded-3" role="alert">
                        {error}
                      </div>
                    )}

                    <form onSubmit={handleSubmit(onSubmit)} noValidate>
                      <div className="mb-4">
                        <label className="form-label small fw-medium" htmlFor="forgotEmail">
                          Email Address <span className="text-danger">*</span>
                        </label>
                        <div className="pf-auth-input-wrap">
                          <i className="bi bi-envelope pf-auth-input-icon" />
                          <input
                            id="forgotEmail"
                            type="email"
                            autoComplete="email"
                            className={`form-control pf-auth-input ${errors.email ? 'is-invalid' : ''}`}
                            placeholder="you@company.com"
                            {...register('email', {
                              required: 'Email is required',
                              pattern: {
                                value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                                message: 'Enter a valid email address',
                              },
                            })}
                          />
                        </div>
                        {errors.email && (
                          <div className="text-danger small mt-1">{errors.email.message}</div>
                        )}
                      </div>

                      <button
                        type="submit"
                        className="pf-hdr-cta w-100 justify-content-center py-2"
                        style={{ height: 46 }}
                        disabled={isSubmitting}
                      >
                        <span>{isSubmitting ? 'Sending reset link...' : 'Send reset link'}</span>
                        {!isSubmitting && <span className="pf-hdr-arrow" aria-hidden="true">→</span>}
                      </button>
                    </form>

                    <div className="d-flex justify-content-between align-items-center mt-4 small">
                      <Link to="/login" className="text-decoration-none fw-medium" style={{ color: 'var(--pf-text-muted)' }}>
                        ← Back to sign in
                      </Link>
                      <Link to="/reset-password" className="text-decoration-none fw-medium" style={{ color: '#C99A2E' }}>
                        Have a token?
                      </Link>
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}
