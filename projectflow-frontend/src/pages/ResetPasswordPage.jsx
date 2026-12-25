import React, { Suspense, lazy, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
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

function computePasswordStrength(password = '') {
  if (!password) return { score: 0, label: '', color: 'var(--pf-border)' };
  let score = 0;
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;
  if (score <= 1) return { score: 1, label: 'Weak (use 12+ chars)', color: '#dc2626' };
  if (score === 2) return { score: 2, label: 'Fair', color: '#d97706' };
  if (score === 3) return { score: 3, label: 'Good', color: '#ca8a04' };
  return { score: 4, label: 'Strong', color: '#16a34a' };
}

export default function ResetPasswordPage() {
  const { theme, toggleTheme } = useTheme();
  const [params] = useSearchParams();
  const urlToken = params.get('token') || '';

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { token: urlToken } });

  const watchedPassword = watch('newPassword', '');
  const strength = useMemo(() => computePasswordStrength(watchedPassword), [watchedPassword]);

  const onSubmit = async (values) => {
    setError('');
    try {
      const res = await authApi.resetPassword({
        token: values.token.trim(),
        newPassword: values.newPassword,
      });
      setSuccessMsg(res.data?.message || 'Your password has been reset successfully.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid or expired password reset token.'));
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
                Security Update
              </span>
              <h2
                className="fw-bold mb-2"
                style={{ fontSize: 'clamp(1.9rem, 3vw, 2.75rem)', letterSpacing: '-0.035em', lineHeight: 1.1 }}
              >
                Choose a strong{' '}
                <span style={{ color: '#C99A2E' }}>new passphrase.</span>
              </h2>
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)', lineHeight: 1.65 }}>
                Use at least 12 characters. Once updated, all existing sessions will be signed out so your account stays protected.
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
                {successMsg ? (
                  <div className="text-center">
                    <div
                      className="d-inline-flex align-items-center justify-content-center rounded-circle mb-3"
                      style={{ width: 58, height: 58, background: 'rgba(22, 163, 74, 0.12)', color: '#16a34a' }}
                    >
                      <i className="bi bi-shield-check fs-2" />
                    </div>
                    <h3 className="fw-bold mb-1" style={{ letterSpacing: '-0.03em' }}>
                      Password updated
                    </h3>
                    <p className="small mb-4" style={{ color: 'var(--pf-text-muted)' }}>
                      {successMsg} Previous sessions have been revoked.
                    </p>
                    <Link
                      to="/login"
                      className="pf-hdr-cta w-100 justify-content-center"
                      style={{ height: 46 }}
                    >
                      <span>Sign in with new password</span>
                      <span className="pf-hdr-arrow" aria-hidden="true">→</span>
                    </Link>
                  </div>
                ) : (
                  <>
                    <div className="mb-4">
                      <div
                        className="d-inline-flex align-items-center justify-content-center rounded-3 mb-3"
                        style={{ width: 44, height: 44, background: 'rgba(214, 165, 44, 0.14)', color: '#C99A2E' }}
                      >
                        <i className="bi bi-shield-lock fs-5" />
                      </div>
                      <h3 className="fw-bold mb-1" style={{ letterSpacing: '-0.03em' }}>
                        Reset password
                      </h3>
                      <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>
                        Enter your reset token and choose a new 12+ character password.
                      </p>
                    </div>

                    {error && (
                      <div className="alert alert-danger py-2 small rounded-3" role="alert">
                        {error}
                      </div>
                    )}

                    <form onSubmit={handleSubmit(onSubmit)} noValidate>
                      <div className="mb-3">
                        <label className="form-label small fw-medium" htmlFor="resetToken">
                          Reset Token <span className="text-danger">*</span>
                        </label>
                        <div className="pf-auth-input-wrap">
                          <i className="bi bi-upc-scan pf-auth-input-icon" />
                          <input
                            id="resetToken"
                            type="text"
                            className={`form-control pf-auth-input ${errors.token ? 'is-invalid' : ''}`}
                            placeholder="Paste token from reset email"
                            {...register('token', { required: 'Reset token is required' })}
                          />
                        </div>
                        {errors.token && (
                          <div className="text-danger small mt-1">{errors.token.message}</div>
                        )}
                      </div>

                      <div className="mb-3">
                        <label className="form-label small fw-medium" htmlFor="newPassword">
                          New Password <span className="text-danger">*</span>
                        </label>
                        <div className="pf-auth-input-wrap">
                          <i className="bi bi-lock pf-auth-input-icon" />
                          <input
                            id="newPassword"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            className={`form-control pf-auth-input pe-5 ${errors.newPassword ? 'is-invalid' : ''}`}
                            placeholder="Minimum 12 characters"
                            {...register('newPassword', {
                              required: 'New password is required',
                              minLength: {
                                value: 12,
                                message: 'Password must be at least 12 characters',
                              },
                              maxLength: {
                                value: 128,
                                message: 'Password must be at most 128 characters',
                              },
                            })}
                          />
                          <button
                            type="button"
                            className="pf-auth-eye-btn"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? 'Hide new password' : 'Show new password'}
                          >
                            <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
                          </button>
                        </div>
                        {errors.newPassword && (
                          <div className="text-danger small mt-1">{errors.newPassword.message}</div>
                        )}
                        {watchedPassword ? (
                          <div className="mt-2" aria-live="polite">
                            <div className="pf-strength-bars mb-1">
                              {[1, 2, 3, 4].map((level) => (
                                <div
                                  key={level}
                                  className="pf-strength-bar"
                                  style={{ backgroundColor: level <= strength.score ? strength.color : 'var(--pf-border)' }}
                                />
                              ))}
                            </div>
                            <div className="d-flex justify-content-between small">
                              <span style={{ color: strength.color, fontWeight: 600 }}>{strength.label}</span>
                              <span style={{ color: 'var(--pf-text-muted)' }}>{watchedPassword.length}/12+ chars</span>
                            </div>
                          </div>
                        ) : (
                          <div className="form-text small" style={{ color: 'var(--pf-text-muted)' }}>
                            Minimum 12 characters. Longer passphrases are recommended.
                          </div>
                        )}
                      </div>

                      <div className="mb-4">
                        <label className="form-label small fw-medium" htmlFor="confirmNewPassword">
                          Confirm New Password <span className="text-danger">*</span>
                        </label>
                        <div className="pf-auth-input-wrap">
                          <i className="bi bi-lock pf-auth-input-icon" />
                          <input
                            id="confirmNewPassword"
                            type={showConfirm ? 'text' : 'password'}
                            autoComplete="new-password"
                            className={`form-control pf-auth-input pe-5 ${errors.confirmPassword ? 'is-invalid' : ''}`}
                            placeholder="Re-enter new password"
                            {...register('confirmPassword', {
                              required: 'Please confirm your new password',
                              validate: (val) => val === watchedPassword || 'Passwords do not match',
                            })}
                          />
                          <button
                            type="button"
                            className="pf-auth-eye-btn"
                            onClick={() => setShowConfirm((v) => !v)}
                            aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                          >
                            <i className={`bi ${showConfirm ? 'bi-eye-slash' : 'bi-eye'}`} />
                          </button>
                        </div>
                        {errors.confirmPassword && (
                          <div className="text-danger small mt-1">{errors.confirmPassword.message}</div>
                        )}
                      </div>

                      <button
                        type="submit"
                        className="pf-hdr-cta w-100 justify-content-center py-2"
                        style={{ height: 46 }}
                        disabled={isSubmitting}
                      >
                        <span>{isSubmitting ? 'Resetting password...' : 'Reset password'}</span>
                        {!isSubmitting && <span className="pf-hdr-arrow" aria-hidden="true">→</span>}
                      </button>
                    </form>

                    <div className="d-flex justify-content-between align-items-center mt-4 small">
                      <Link to="/forgot-password" className="text-decoration-none fw-medium" style={{ color: 'var(--pf-text-muted)' }}>
                        ← Request new link
                      </Link>
                      <Link to="/login" className="text-decoration-none fw-medium" style={{ color: 'var(--pf-text)' }}>
                        Sign in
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
