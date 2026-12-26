import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { authApi, systemApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosClient';
import GoogleSignInButton from '../components/GoogleSignInButton';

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
const SUPER_ADMIN_ROLE = 'SUPER_ADMIN';
const ORG_WORKSPACE_ROLES = ['ORGANIZATION_ADMIN', 'CEO'];

export default function LoginPage() {
  const { login, loginWithGoogle, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [loginMode, setLoginMode] = useState('user'); // 'user' | 'admin'
  const [error, setError] = useState('');
  const [resendNotice, setResendNotice] = useState('');
  const [resending, setResending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState(false);

  useEffect(() => {
    let active = true;
    systemApi
      .status()
      .then((res) => {
        if (active) setMaintenanceMode(Boolean(res?.maintenanceMode));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm();

  const handleAuthSuccess = async (data) => {
    const role = data?.user?.role;
    if (loginMode === 'admin') {
      if (role !== SUPER_ADMIN_ROLE) {
        await logout();
        setError('Only Super Admin accounts can sign in here. Please sign in using the User tab.');
        return;
      }
      navigate('/admin/super');
    } else {
      if (role === SUPER_ADMIN_ROLE) {
        await logout();
        setError('Super Admin accounts must sign in using the Admin tab.');
        return;
      }
      if (role === 'CEO') {
        navigate('/executive/dashboard');
      } else if (role === 'ORGANIZATION_ADMIN') {
        navigate('/organization/dashboard');
      } else if (role === 'PROJECT_MANAGER') {
        navigate('/project-manager/dashboard');
      } else if (role === 'MARKETING_MANAGER' || role === 'CLIENT') {
        navigate('/client/dashboard');
      } else if (role === 'EMPLOYEE' || role === 'TEAM_MEMBER') {
        navigate('/employee/dashboard');
      } else {
        navigate('/dashboard');
      }
    }
  };

  const onSubmit = async (values) => {
    setError('');
    try {
      const data = await login(values);
      await handleAuthSuccess(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to sign in'));
    }
  };

  const handleGoogleCredential = async (idToken) => {
    setError('');
    try {
      const data = await loginWithGoogle(idToken);
      await handleAuthSuccess(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Google sign-in failed'));
    }
  };

  return (
    <div className="pf-auth-shell min-vh-100 d-flex flex-column position-relative overflow-hidden">
      {/* Subtle Top Bar */}
      <div className="container-fluid px-3 px-md-5 py-3 d-flex align-items-center justify-content-between position-relative" style={{ zIndex: 10 }}>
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
          <Link to="/" className="pf-hdr-login">
            ← Home
          </Link>
        </div>
      </div>

      {/* Main Split Architectural Layout */}
      <div className="container-fluid px-3 px-md-5 flex-grow-1 d-flex align-items-center position-relative py-4" style={{ zIndex: 5 }}>
        <div className="row w-100 g-4 align-items-center">
          {/* Left Visual Column — Slow 3D Workspace Showcase */}
          <div className="col-lg-6 col-xl-7 d-none d-lg-flex flex-column justify-content-between position-relative" style={{ minHeight: '72vh' }}>
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.95, ease: EASE_CLASSY }}
              style={{ maxWidth: 460, zIndex: 2 }}
            >
              <span className="pf-pill-gold d-inline-block mb-3">
                Secure Workspace Access
              </span>
              <h2
                className="fw-bold mb-2"
                style={{ fontSize: 'clamp(1.9rem, 3vw, 2.75rem)', letterSpacing: '-0.035em', lineHeight: 1.1 }}
              >
                Every team and project{' '}
                <span style={{ color: '#C99A2E' }}>in calm focus.</span>
              </h2>
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)', lineHeight: 1.65 }}>
                Sign in to manage tasks, collaborate in real time, review AI plans, and monitor executive progress.
              </p>
            </motion.div>

            {/* Transparent Slow-Orbiting 3D Model */}
            <div className="flex-grow-1 position-relative" style={{ minHeight: 360 }}>
              <Suspense fallback={null}>
                <AuthBackground3D />
              </Suspense>
            </div>
          </div>

          {/* Right Column — Slow Classy Login Card */}
          <div className="col-lg-6 col-xl-5 d-flex justify-content-center justify-content-lg-end">
            <motion.div
              className="pf-auth-card w-100"
              style={{ maxWidth: 440 }}
              initial={{ opacity: 0, y: 28, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.85, delay: 0.12, ease: EASE_CLASSY }}
            >
              <div className="pf-auth-card-accent" />
              <div className="p-4 p-md-5">
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.7, delay: 0.28, ease: EASE_CLASSY }}
                  className="mb-4"
                >
                  <div className="pf-auth-mode-switch mb-3" role="tablist" aria-label="Login type">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={loginMode === 'user'}
                      className={`pf-auth-mode-btn ${loginMode === 'user' ? 'active' : ''}`}
                      onClick={() => {
                        setLoginMode('user');
                        setError('');
                      }}
                    >
                      <i className="bi bi-person me-1" /> User
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={loginMode === 'admin'}
                      className={`pf-auth-mode-btn ${loginMode === 'admin' ? 'active' : ''}`}
                      onClick={() => {
                        setLoginMode('admin');
                        setError('');
                      }}
                    >
                      <i className="bi bi-shield-lock me-1" /> Admin
                    </button>
                  </div>

                  <h3 className="fw-bold mb-1" style={{ letterSpacing: '-0.03em' }}>
                    {loginMode === 'admin' ? 'Admin Portal' : 'Welcome back'}
                  </h3>
                  <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>
                    {loginMode === 'admin'
                      ? 'Super Admin console access only.'
                      : 'Sign in as Employee, Organization, or Client.'}
                  </p>
                </motion.div>

                {maintenanceMode && loginMode === 'user' && (
                  <div
                    className="p-2 px-3 rounded-3 small mb-3"
                    style={{ background: 'rgba(201,154,46,0.12)', border: '1px solid rgba(201,154,46,0.4)' }}
                    role="alert"
                  >
                    <i className="bi bi-tools me-1" style={{ color: 'var(--pf-gold-text)' }} />
                    <strong>Scheduled Maintenance:</strong> Regular user sign-in is temporarily paused. Only Super Admin can sign in via the <strong>Admin</strong> tab.
                  </div>
                )}
                {resendNotice && <div className="alert alert-success py-2 small rounded-3">{resendNotice}</div>}
                {error && (
                  <div className="alert alert-danger py-2 small rounded-3">
                    <div>{error}</div>
                    {/verify|confirm/i.test(error) && (
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 mt-1 fw-semibold text-decoration-none"
                        style={{ color: '#991b1b' }}
                        disabled={resending}
                        onClick={async () => {
                          const email = (getValues('email') || '').trim();
                          if (!email) return;
                          setResending(true);
                          setResendNotice('');
                          try {
                            await authApi.resendVerification(email);
                            setResendNotice(`Confirmation email resent to ${email}. Please check your inbox.`);
                          } catch (err) {
                            setError(extractErrorMessage(err, 'Unable to resend confirmation email.'));
                          } finally {
                            setResending(false);
                          }
                        }}
                      >
                        {resending ? 'Sending...' : 'Resend confirmation email'}
                      </button>
                    )}
                  </div>
                )}

                <motion.form
                  onSubmit={handleSubmit(onSubmit)}
                  noValidate
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.75, delay: 0.38, ease: EASE_CLASSY }}
                >
                  <div className="mb-3">
                    <label className="form-label small fw-medium">Email</label>
                    <div className="pf-auth-input-wrap">
                      <i className="bi bi-envelope pf-auth-input-icon" />
                      <input
                        type="email"
                        className={`form-control pf-auth-input ${errors.email ? 'is-invalid' : ''}`}
                        placeholder="you@company.com"
                        {...register('email', { required: 'Email is required' })}
                      />
                    </div>
                    {errors.email && <div className="text-danger small mt-1">{errors.email.message}</div>}
                  </div>

                  <div className="mb-2">
                    <label className="form-label small fw-medium">Password</label>
                    <div className="pf-auth-input-wrap">
                      <i className="bi bi-lock pf-auth-input-icon" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        className={`form-control pf-auth-input pe-5 ${errors.password ? 'is-invalid' : ''}`}
                        placeholder="Enter password"
                        {...register('password', { required: 'Password is required' })}
                      />
                      <button
                        type="button"
                        className="pf-auth-eye-btn"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
                      </button>
                    </div>
                    {errors.password && <div className="text-danger small mt-1">{errors.password.message}</div>}
                  </div>

                  <div className="text-end mb-4">
                    <Link to="/forgot-password" className="pf-arch-nav-link small fw-medium">
                      Forgot password?
                    </Link>
                  </div>

                  <button
                    type="submit"
                    className="pf-hdr-cta w-100 justify-content-center py-2"
                    style={{ height: 46 }}
                    disabled={isSubmitting}
                  >
                    <span>
                      {isSubmitting
                        ? 'Signing in...'
                        : loginMode === 'admin'
                        ? 'Sign in as Admin'
                        : 'Sign in'}
                    </span>
                    {!isSubmitting && <span className="pf-hdr-arrow" aria-hidden="true">→</span>}
                  </button>
                </motion.form>

                {loginMode === 'user' && (
                  <GoogleSignInButton
                    onCredential={handleGoogleCredential}
                    onError={(msg) => setError(msg)}
                    text="continue_with"
                  />
                )}

                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.7, delay: 0.52 }}
                  className="text-center small mt-4 mb-0"
                  style={{ color: 'var(--pf-text-muted)' }}
                >
                  Don&apos;t have an account?{' '}
                  <Link to="/register" className="fw-semibold text-decoration-none" style={{ color: 'var(--pf-text)' }}>
                    Create one
                  </Link>
                </motion.p>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}
