import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { authApi } from '../api/services';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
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

const ORG_TYPES = [
  'Software / SaaS',
  'Agency / Consulting',
  'Enterprise Corporate',
  'Startup',
  'Education / Research',
  'Non-Profit',
  'Other',
];

const REGISTRATION_CHOICES = [
  {
    key: 'organization',
    title: 'Register Organization',
    badge: 'Organization Admin',
    description: 'Create a workspace and manage your organization.',
    icon: 'bi-buildings',
  },
  {
    key: 'user',
    title: 'Register as Employee',
    badge: 'Employee / Invited Role',
    description: 'Join via invitation or request an organization role after login.',
    icon: 'bi-people',
  },
  {
    key: 'client',
    title: 'Register as Client',
    badge: 'Client Portal · Super Admin Approved',
    description: 'Open the Client Portal to register, connect with organizations, and track projects.',
    icon: 'bi-briefcase',
  },
];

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

function PasswordStrengthMeter({ password }) {
  const { score, label, color } = useMemo(() => computePasswordStrength(password), [password]);
  if (!password) {
    return (
      <div className="form-text small" style={{ color: 'var(--pf-text-muted)' }}>
        Minimum 12 characters. Longer passphrases are strongly encouraged.
      </div>
    );
  }
  return (
    <div className="mt-2" aria-live="polite">
      <div className="pf-strength-bars mb-1">
        {[1, 2, 3, 4].map((level) => (
          <div
            key={level}
            className="pf-strength-bar"
            style={{ backgroundColor: level <= score ? color : 'var(--pf-border)' }}
          />
        ))}
      </div>
      <div className="d-flex justify-content-between align-items-center small">
        <span style={{ color, fontWeight: 600 }}>{label}</span>
        <span style={{ color: 'var(--pf-text-muted)' }}>{password.length}/12+ chars</span>
      </div>
    </div>
  );
}

function PasswordField({
  label,
  name,
  placeholder,
  register,
  errors,
  show,
  onToggle,
  rules,
  showMeter = false,
  watchValue = '',
}) {
  return (
    <div className="mb-3">
      <label className="form-label small fw-medium" htmlFor={name}>
        {label} <span className="text-danger">*</span>
      </label>
      <div className="pf-auth-input-wrap">
        <i className="bi bi-lock pf-auth-input-icon" />
        <input
          id={name}
          type={show ? 'text' : 'password'}
          className={`form-control pf-auth-input pe-5 ${errors[name] ? 'is-invalid' : ''}`}
          placeholder={placeholder}
          {...register(name, rules)}
        />
        <button
          type="button"
          className="pf-auth-eye-btn"
          onClick={onToggle}
          aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        >
          <i className={`bi ${show ? 'bi-eye-slash' : 'bi-eye'}`} />
        </button>
      </div>
      {errors[name] && <div className="text-danger small mt-1">{errors[name].message}</div>}
      {showMeter && <PasswordStrengthMeter password={watchValue} />}
    </div>
  );
}

function SuccessCard({ result, email, accountType, onBackToSelection }) {
  const [resendState, setResendState] = useState({ sending: false, message: '', error: '' });

  const handleResend = async () => {
    setResendState({ sending: true, message: '', error: '' });
    try {
      await authApi.resendVerification(email);
      setResendState({
        sending: false,
        message: 'Verification email requested. Please check your inbox and spam folder.',
        error: '',
      });
    } catch (err) {
      setResendState({
        sending: false,
        message: '',
        error: extractErrorMessage(err, 'Unable to resend verification email.'),
      });
    }
  };

  return (
    <div className="text-center py-2">
      <div
        className="d-inline-flex align-items-center justify-content-center rounded-circle mb-3"
        style={{ width: 58, height: 58, background: 'rgba(22, 163, 74, 0.12)', color: '#16a34a' }}
      >
        <i className="bi bi-envelope-check fs-2" />
      </div>
      <h4 className="fw-bold mb-1">Verify your email address</h4>
      <p className="small mb-3" style={{ color: 'var(--pf-text-muted)' }}>
        {result.message || 'Your registration was received. Please verify your email to continue.'}
      </p>

      <div
        className="text-start rounded-3 p-3 mb-3 small"
        style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}
      >
        <div className="d-flex justify-content-between py-1">
          <span className="text-muted">Account Email</span>
          <span className="fw-medium">{email}</span>
        </div>
        {result.organizationName && (
          <div className="d-flex justify-content-between py-1">
            <span className="text-muted">Organization</span>
            <span className="fw-medium">{result.organizationName}</span>
          </div>
        )}
        {result.organizationStatus && (
          <div className="d-flex justify-content-between py-1">
            <span className="text-muted">Workspace Status</span>
            <span className="pf-pill-gold">{result.organizationStatus}</span>
          </div>
        )}
        {accountType === 'client' && (
          <div className="d-flex justify-content-between py-1">
            <span className="text-muted">Organization Link</span>
            <span className="fw-medium">
              {result.clientAccessStatus === 'APPROVED'
                ? 'Approved via invitation'
                : 'Request connection after sign-in'}
            </span>
          </div>
        )}
        <div className="d-flex justify-content-between py-1">
          <span className="text-muted">Email Verification</span>
          <span className="fw-semibold" style={{ color: '#c99a2e' }}>
            Pending Verification
          </span>
        </div>
      </div>

      {resendState.message && <div className="alert alert-success py-2 small rounded-3">{resendState.message}</div>}
      {resendState.error && <div className="alert alert-danger py-2 small rounded-3">{resendState.error}</div>}

      <div className="d-flex flex-column gap-2">
        <Link to="/login" className="pf-hdr-cta w-100 justify-content-center" style={{ height: 44 }}>
          <span>Go to Login</span>
          <span className="pf-hdr-arrow" aria-hidden="true">→</span>
        </Link>
        <button
          type="button"
          className="btn pf-btn-ghost btn-sm"
          disabled={resendState.sending}
          onClick={handleResend}
        >
          {resendState.sending ? 'Sending...' : 'Resend verification email'}
        </button>
        <button
          type="button"
          className="btn btn-link btn-sm text-decoration-none"
          style={{ color: 'var(--pf-text-muted)' }}
          onClick={onBackToSelection}
        >
          ← Back to registration selection
        </button>
      </div>
    </div>
  );
}

function InvitationBanner({ preview, loading, error }) {
  if (loading) {
    return (
      <div className="alert alert-light border py-2 small d-flex align-items-center gap-2 mb-3">
        <span className="spinner-border spinner-border-sm" />
        Validating invitation code...
      </div>
    );
  }
  if (error) {
    return (
      <div className="alert alert-danger py-2 small rounded-3 mb-3">
        <i className="bi bi-exclamation-triangle me-1" />
        {error}
      </div>
    );
  }
  if (!preview) return null;
  return (
    <div
      className="px-3 py-2 mb-3 rounded-3 small"
      style={{ background: 'rgba(22, 163, 74, 0.08)', border: '1px solid rgba(22, 163, 74, 0.3)' }}
    >
      <div className="fw-semibold text-success mb-1">
        <i className="bi bi-patch-check-fill me-1" />
        Valid Invitation for {preview.organizationName}
      </div>
      <div className="d-flex flex-wrap gap-2" style={{ color: 'var(--pf-text)' }}>
        <span>
          Assigned Role: <strong>{preview.invitedRole}</strong>
        </span>
        {preview.department && <span>· Dept: {preview.department}</span>}
        {preview.email && <span>· Locked to: {preview.email}</span>}
      </div>
    </div>
  );
}

export default function RegisterPage() {
  const { theme, toggleTheme } = useTheme();
  const { loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawInitialType = searchParams.get('type');
  const initialType = rawInitialType === 'employee' ? 'user' : rawInitialType;
  const initialInvite = searchParams.get('invite') || '';

  const [selectedType, setSelectedType] = useState(
    ['organization', 'user'].includes(initialType) ? initialType : null
  );
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [apiError, setApiError] = useState('');
  const [successData, setSuccessData] = useState(null);

  const [invitePreview, setInvitePreview] = useState(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState('');

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: {
      invitationToken: initialInvite,
      organizationType: ORG_TYPES[0],
    },
  });

  const watchedPassword = watch('password', '');
  const watchedInvite = watch('invitationToken', '');

  const validateInvitationCode = useCallback(
    async (rawCode) => {
      const code = (rawCode || '').trim();
      if (!code) {
        setInvitePreview(null);
        setInviteError('');
        return;
      }
      setInviteLoading(true);
      setInviteError('');
      try {
        const preview = await authApi.previewInvitation(code);
        setInvitePreview(preview);
        if (preview?.email) {
          setValue('email', preview.email, { shouldValidate: true });
        }
        if (preview?.department) {
          setValue('department', preview.department);
        }
        if (preview?.jobDesignation) {
          setValue('jobDesignation', preview.jobDesignation);
        }
      } catch (err) {
        setInvitePreview(null);
        setInviteError(extractErrorMessage(err, 'Invalid or expired invitation code.'));
      } finally {
        setInviteLoading(false);
      }
    },
    [setValue]
  );

  useEffect(() => {
    if (initialInvite && selectedType === 'user') {
      setValue('invitationToken', initialInvite);
      validateInvitationCode(initialInvite);
    }
  }, [initialInvite, selectedType, setValue, validateInvitationCode]);

  const handleSelectType = (type) => {
    if (type === 'client') {
      navigate('/client/register');
      return;
    }
    setSelectedType(type);
    setApiError('');
    setSuccessData(null);
    setInvitePreview(null);
    setInviteError('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    reset({
      invitationToken: type === initialType ? initialInvite : '',
      organizationType: ORG_TYPES[0],
    });
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('type', type);
    setSearchParams(nextParams, { replace: true });
  };

  const handleBackToSelection = () => {
    setSelectedType(null);
    setApiError('');
    setSuccessData(null);
    setInvitePreview(null);
    setInviteError('');
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('type');
    setSearchParams(nextParams, { replace: true });
  };

  const onSubmit = async (values) => {
    setApiError('');
    try {
      if (selectedType === 'organization') {
        const res = await authApi.registerOrganization({
          organizationName: values.organizationName.trim(),
          organizationType: values.organizationType,
          officialEmail: values.officialEmail.trim(),
          phoneNumber: values.phoneNumber.trim(),
          country: values.country.trim(),
          state: values.state.trim(),
          city: values.city.trim(),
          businessAddress: values.businessAddress.trim(),
          website: values.website?.trim() || undefined,
          logoUrl: values.logoUrl?.trim() || undefined,
          adminFullName: values.adminFullName.trim(),
          adminEmail: values.adminEmail.trim(),
          password: values.password,
          confirmPassword: values.confirmPassword,
        });
        setSuccessData({ result: res, email: values.adminEmail.trim() });
      } else if (selectedType === 'user') {
        const res = await authApi.registerUser({
          fullName: values.fullName.trim(),
          email: values.email.trim(),
          invitationToken: values.invitationToken?.trim() || undefined,
          department: values.department?.trim() || undefined,
          jobDesignation: values.jobDesignation?.trim() || undefined,
          password: values.password,
          confirmPassword: values.confirmPassword,
        });
        setSuccessData({ result: res, email: values.email.trim() });
      } else if (selectedType === 'client') {
        const res = await authApi.registerClient({
          fullName: values.fullName.trim(),
          companyName: values.companyName?.trim() || undefined,
          email: values.email.trim(),
          phoneNumber: values.phoneNumber?.trim() || undefined,
          country: values.country.trim(),
          invitationToken: values.invitationToken?.trim() || undefined,
          password: values.password,
          confirmPassword: values.confirmPassword,
        });
        setSuccessData({ result: res, email: values.email.trim() });
      }
    } catch (err) {
      setApiError(extractErrorMessage(err, 'Registration failed. Please review your details and try again.'));
    }
  };

  const isOrgForm = selectedType === 'organization' && !successData;
  const activeChoice = REGISTRATION_CHOICES.find((c) => c.key === selectedType);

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
            className={`${isOrgForm ? 'col-xl-5 d-none d-xl-flex' : 'col-lg-6 col-xl-6 d-none d-lg-flex'} flex-column justify-content-between position-relative`}
            style={{ minHeight: '72vh' }}
          >
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.95, ease: EASE_CLASSY }}
              style={{ maxWidth: 460, zIndex: 2 }}
            >
              <span className="pf-pill-gold d-inline-block mb-3">
                Multi-Organization SaaS
              </span>
              <h2
                className="fw-bold mb-2"
                style={{ fontSize: 'clamp(1.85rem, 2.8vw, 2.65rem)', letterSpacing: '-0.035em', lineHeight: 1.1 }}
              >
                One platform for{' '}
                <span style={{ color: '#C99A2E' }}>organizations &amp; teams.</span>
              </h2>
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)', lineHeight: 1.65 }}>
                Register a new company workspace or accept your team invitation with strict tenant isolation.
              </p>
            </motion.div>

            <div className="flex-grow-1 position-relative" style={{ minHeight: 340 }}>
              <Suspense fallback={null}>
                <AuthBackground3D />
              </Suspense>
            </div>
          </div>

          {/* Right Column — Selection / Registration Form Card */}
          <div
            className={`${isOrgForm ? 'col-12 col-xl-7' : 'col-12 col-lg-6 col-xl-6'} d-flex justify-content-center ${isOrgForm ? 'justify-content-xl-end' : 'justify-content-lg-end'}`}
          >
            <motion.div
              className="pf-auth-card w-100"
              style={{ maxWidth: isOrgForm ? 720 : 520 }}
              initial={{ opacity: 0, y: 24, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.7, ease: EASE_CLASSY }}
            >
              <div className="pf-auth-card-accent" />
              <div className="p-4 p-md-5">
                {successData ? (
                  <SuccessCard
                    result={successData.result}
                    email={successData.email}
                    accountType={selectedType}
                    onBackToSelection={handleBackToSelection}
                  />
                ) : !selectedType ? (
                  /* Step 1: Registration Type Selection */
                  <div>
                    <div className="mb-4">
                      <h3 className="fw-bold mb-1" style={{ letterSpacing: '-0.03em' }}>
                        Create your ProjectFlow account
                      </h3>
                      <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>
                        Choose how you want to use ProjectFlow.
                      </p>
                    </div>

                    <div className="d-flex flex-column gap-3 mb-4">
                      {REGISTRATION_CHOICES.map((choice) => (
                        <button
                          key={choice.key}
                          type="button"
                          className="pf-reg-choice-card"
                          onClick={() => handleSelectType(choice.key)}
                        >
                          <div className="flex-grow-1">
                            <div className="d-flex align-items-center gap-2 mb-1">
                              <i className={`bi ${choice.icon} fs-5`} style={{ color: 'var(--pf-text)' }} aria-hidden="true" />
                              <span className="fw-bold" style={{ fontSize: '1.02rem', letterSpacing: '-0.01em' }}>
                                {choice.title}
                              </span>
                            </div>
                            <div className="small mb-2" style={{ color: 'var(--pf-text-muted)' }}>
                              {choice.description}
                            </div>
                            <span className="pf-reg-role-pill">{choice.badge}</span>
                          </div>
                          <span className="pf-reg-choice-arrow" aria-hidden="true">
                            <i className="bi bi-arrow-right fs-5" />
                          </span>
                        </button>
                      ))}
                    </div>

                    <p className="text-center small mb-0" style={{ color: 'var(--pf-text-muted)' }}>
                      Already have an account?{' '}
                      <Link to="/login" className="fw-semibold text-decoration-none" style={{ color: 'var(--pf-text)' }}>
                        Sign in
                      </Link>
                    </p>
                  </div>
                ) : (
                  /* Step 2: Active Registration Form */
                  <div>
                    <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 text-decoration-none fw-medium"
                        style={{ color: 'var(--pf-text-muted)' }}
                        onClick={handleBackToSelection}
                      >
                        <i className="bi bi-arrow-left me-1" />
                        Back to registration selection
                      </button>
                      <span className="pf-pill-gold">
                        <i className={`bi ${activeChoice?.icon} me-1`} />
                        {activeChoice?.title}
                      </span>
                    </div>

                    <h3 className="fw-bold mb-1" style={{ letterSpacing: '-0.03em' }}>
                      {selectedType === 'organization' && 'Register an Organization'}
                      {selectedType === 'user' && 'Register as an Employee'}
                    </h3>
                    <p className="small mb-3" style={{ color: 'var(--pf-text-muted)' }}>
                      {selectedType === 'organization' &&
                        'Create a company workspace and your initial Organization Admin account. Email verification activates your workspace.'}
                      {selectedType === 'user' &&
                        'Join via an admin-issued invitation code, or leave it blank to browse organizations and request a role after signing in.'}
                    </p>

                    {apiError && (
                      <div className="alert alert-danger py-2 small rounded-3" role="alert">
                        {apiError}
                      </div>
                    )}

                    <form onSubmit={handleSubmit(onSubmit)} noValidate>
                      {/* A. ORGANIZATION REGISTRATION FORM */}
                      {selectedType === 'organization' && (
                        <>
                          <div className="small fw-semibold text-uppercase mb-2" style={{ color: '#C99A2E', letterSpacing: '0.06em' }}>
                            Organization Details
                          </div>
                          <div className="row g-2">
                            <div className="col-md-6 mb-2">
                              <label className="form-label small fw-medium" htmlFor="organizationName">
                                Organization Name <span className="text-danger">*</span>
                              </label>
                              <input
                                id="organizationName"
                                className={`form-control ${errors.organizationName ? 'is-invalid' : ''}`}
                                placeholder="Acme Engineering"
                                {...register('organizationName', { required: 'Organization name is required' })}
                              />
                              {errors.organizationName && <div className="text-danger small mt-1">{errors.organizationName.message}</div>}
                            </div>
                            <div className="col-md-6 mb-2">
                              <label className="form-label small fw-medium" htmlFor="organizationType">
                                Organization Type <span className="text-danger">*</span>
                              </label>
                              <select
                                id="organizationType"
                                className={`form-select ${errors.organizationType ? 'is-invalid' : ''}`}
                                {...register('organizationType', { required: 'Organization type is required' })}
                              >
                                {ORG_TYPES.map((t) => (
                                  <option key={t} value={t}>{t}</option>
                                ))}
                              </select>
                            </div>
                            <div className="col-md-6 mb-2">
                              <label className="form-label small fw-medium" htmlFor="officialEmail">
                                Official Business Email <span className="text-danger">*</span>
                              </label>
                              <input
                                id="officialEmail"
                                type="email"
                                className={`form-control ${errors.officialEmail ? 'is-invalid' : ''}`}
                                placeholder="contact@acme.com"
                                {...register('officialEmail', {
                                  required: 'Official business email is required',
                                  pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email address' },
                                })}
                              />
                              {errors.officialEmail && <div className="text-danger small mt-1">{errors.officialEmail.message}</div>}
                            </div>
                            <div className="col-md-6 mb-2">
                              <label className="form-label small fw-medium" htmlFor="phoneNumber">
                                Contact Phone Number <span className="text-danger">*</span>
                              </label>
                              <input
                                id="phoneNumber"
                                className={`form-control ${errors.phoneNumber ? 'is-invalid' : ''}`}
                                placeholder="+1 555 010 9900"
                                {...register('phoneNumber', { required: 'Phone number is required' })}
                              />
                              {errors.phoneNumber && <div className="text-danger small mt-1">{errors.phoneNumber.message}</div>}
                            </div>
                            <div className="col-md-4 mb-2">
                              <label className="form-label small fw-medium" htmlFor="country">
                                Country <span className="text-danger">*</span>
                              </label>
                              <input
                                id="country"
                                className={`form-control ${errors.country ? 'is-invalid' : ''}`}
                                placeholder="India"
                                {...register('country', { required: 'Country is required' })}
                              />
                              {errors.country && <div className="text-danger small mt-1">{errors.country.message}</div>}
                            </div>
                            <div className="col-md-4 mb-2">
                              <label className="form-label small fw-medium" htmlFor="state">
                                State <span className="text-danger">*</span>
                              </label>
                              <input
                                id="state"
                                className={`form-control ${errors.state ? 'is-invalid' : ''}`}
                                placeholder="West Bengal"
                                {...register('state', { required: 'State is required' })}
                              />
                              {errors.state && <div className="text-danger small mt-1">{errors.state.message}</div>}
                            </div>
                            <div className="col-md-4 mb-2">
                              <label className="form-label small fw-medium" htmlFor="city">
                                City <span className="text-danger">*</span>
                              </label>
                              <input
                                id="city"
                                className={`form-control ${errors.city ? 'is-invalid' : ''}`}
                                placeholder="Kolkata"
                                {...register('city', { required: 'City is required' })}
                              />
                              {errors.city && <div className="text-danger small mt-1">{errors.city.message}</div>}
                            </div>
                            <div className="col-12 mb-2">
                              <label className="form-label small fw-medium" htmlFor="businessAddress">
                                Business Address <span className="text-danger">*</span>
                              </label>
                              <input
                                id="businessAddress"
                                className={`form-control ${errors.businessAddress ? 'is-invalid' : ''}`}
                                placeholder="Street, Building, Postal Code"
                                {...register('businessAddress', { required: 'Business address is required' })}
                              />
                              {errors.businessAddress && <div className="text-danger small mt-1">{errors.businessAddress.message}</div>}
                            </div>
                            <div className="col-md-6 mb-3">
                              <label className="form-label small fw-medium" htmlFor="website">Website (optional)</label>
                              <input
                                id="website"
                                type="url"
                                className="form-control"
                                placeholder="https://acme.com"
                                {...register('website')}
                              />
                            </div>
                            <div className="col-md-6 mb-3">
                              <label className="form-label small fw-medium" htmlFor="logoUrl">Organization Logo URL (optional)</label>
                              <input
                                id="logoUrl"
                                type="url"
                                className="form-control"
                                placeholder="https://acme.com/logo.png"
                                {...register('logoUrl')}
                              />
                            </div>
                          </div>

                          <div className="small fw-semibold text-uppercase mb-2 pt-2 border-top" style={{ color: '#C99A2E', letterSpacing: '0.06em' }}>
                            Initial Organization Admin
                          </div>
                          <div className="row g-2">
                            <div className="col-md-6 mb-2">
                              <label className="form-label small fw-medium" htmlFor="adminFullName">
                                Full Name <span className="text-danger">*</span>
                              </label>
                              <input
                                id="adminFullName"
                                className={`form-control ${errors.adminFullName ? 'is-invalid' : ''}`}
                                placeholder="Alex Rivera"
                                {...register('adminFullName', { required: 'Admin full name is required' })}
                              />
                              {errors.adminFullName && <div className="text-danger small mt-1">{errors.adminFullName.message}</div>}
                            </div>
                            <div className="col-md-6 mb-2">
                              <label className="form-label small fw-medium" htmlFor="adminEmail">
                                Work Email <span className="text-danger">*</span>
                              </label>
                              <input
                                id="adminEmail"
                                type="email"
                                className={`form-control ${errors.adminEmail ? 'is-invalid' : ''}`}
                                placeholder="alex@acme.com"
                                {...register('adminEmail', {
                                  required: 'Admin work email is required',
                                  pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email address' },
                                })}
                              />
                              {errors.adminEmail && <div className="text-danger small mt-1">{errors.adminEmail.message}</div>}
                            </div>
                            <div className="col-md-6">
                              <PasswordField
                                label="Password"
                                name="password"
                                placeholder="Minimum 12 characters"
                                register={register}
                                errors={errors}
                                show={showPassword}
                                onToggle={() => setShowPassword((v) => !v)}
                                showMeter
                                watchValue={watchedPassword}
                                rules={{
                                  required: 'Password is required',
                                  minLength: { value: 12, message: 'Password must be at least 12 characters' },
                                }}
                              />
                            </div>
                            <div className="col-md-6">
                              <PasswordField
                                label="Confirm Password"
                                name="confirmPassword"
                                placeholder="Re-enter password"
                                register={register}
                                errors={errors}
                                show={showConfirmPassword}
                                onToggle={() => setShowConfirmPassword((v) => !v)}
                                rules={{
                                  required: 'Please confirm your password',
                                  validate: (val) => val === watchedPassword || 'Passwords do not match',
                                }}
                              />
                            </div>
                          </div>
                        </>
                      )}

                      {/* B. USER REGISTRATION FORM (Optional invitation or request after login) */}
                      {selectedType === 'user' && (
                        <>
                          <div className="mb-3">
                            <label className="form-label small fw-medium" htmlFor="invitationToken">
                              Organization Invitation Code (optional)
                            </label>
                            <div className="input-group">
                              <input
                                id="invitationToken"
                                className="form-control"
                                placeholder="Paste code if an organization invited you"
                                {...register('invitationToken')}
                              />
                              <button
                                type="button"
                                className="btn pf-btn-ghost btn-sm px-3"
                                disabled={inviteLoading || !watchedInvite?.trim()}
                                onClick={() => validateInvitationCode(watchedInvite)}
                              >
                                {inviteLoading ? 'Checking...' : 'Validate'}
                              </button>
                            </div>
                            <div className="form-text small" style={{ color: 'var(--pf-text-muted)' }}>
                              No code? After signing in, browse all organizations and request to join as an Employee or Project Manager.
                            </div>
                          </div>

                          <InvitationBanner preview={invitePreview} loading={inviteLoading} error={inviteError} />

                          <div className="mb-3">
                            <label className="form-label small fw-medium" htmlFor="fullName">
                              Full Name <span className="text-danger">*</span>
                            </label>
                            <div className="pf-auth-input-wrap">
                              <i className="bi bi-person pf-auth-input-icon" />
                              <input
                                id="fullName"
                                className={`form-control pf-auth-input ${errors.fullName ? 'is-invalid' : ''}`}
                                placeholder="Jordan Patel"
                                {...register('fullName', { required: 'Full name is required' })}
                              />
                            </div>
                            {errors.fullName && <div className="text-danger small mt-1">{errors.fullName.message}</div>}
                          </div>

                          <div className="mb-3">
                            <label className="form-label small fw-medium" htmlFor="email">
                              Work Email <span className="text-danger">*</span>
                            </label>
                            <div className="pf-auth-input-wrap">
                              <i className="bi bi-envelope pf-auth-input-icon" />
                              <input
                                id="email"
                                type="email"
                                readOnly={Boolean(invitePreview?.email)}
                                className={`form-control pf-auth-input ${errors.email ? 'is-invalid' : ''}`}
                                placeholder="jordan@company.com"
                                {...register('email', {
                                  required: 'Work email is required',
                                  pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email address' },
                                })}
                              />
                            </div>
                            {errors.email && <div className="text-danger small mt-1">{errors.email.message}</div>}
                          </div>

                          <div className="row g-2 mb-3">
                            <div className="col-md-6">
                              <label className="form-label small fw-medium" htmlFor="department">Department (optional)</label>
                              <input
                                id="department"
                                className="form-control"
                                placeholder="Engineering"
                                {...register('department')}
                              />
                            </div>
                            <div className="col-md-6">
                              <label className="form-label small fw-medium" htmlFor="jobDesignation">Job Designation (optional)</label>
                              <input
                                id="jobDesignation"
                                className="form-control"
                                placeholder="Software Engineer"
                                {...register('jobDesignation')}
                              />
                            </div>
                          </div>

                          <PasswordField
                            label="Password"
                            name="password"
                            placeholder="Minimum 12 characters"
                            register={register}
                            errors={errors}
                            show={showPassword}
                            onToggle={() => setShowPassword((v) => !v)}
                            showMeter
                            watchValue={watchedPassword}
                            rules={{
                              required: 'Password is required',
                              minLength: { value: 12, message: 'Password must be at least 12 characters' },
                            }}
                          />
                          <PasswordField
                            label="Confirm Password"
                            name="confirmPassword"
                            placeholder="Re-enter password"
                            register={register}
                            errors={errors}
                            show={showConfirmPassword}
                            onToggle={() => setShowConfirmPassword((v) => !v)}
                            rules={{
                              required: 'Please confirm your password',
                              validate: (val) => val === watchedPassword || 'Passwords do not match',
                            }}
                          />
                        </>
                      )}

                      {/* C. CLIENT REGISTRATION FORM */}
                      {selectedType === 'client' && (
                        <>
                          <div className="row g-2 mb-2">
                            <div className="col-md-6 mb-2">
                              <label className="form-label small fw-medium" htmlFor="fullName">
                                Full Name <span className="text-danger">*</span>
                              </label>
                              <input
                                id="fullName"
                                className={`form-control ${errors.fullName ? 'is-invalid' : ''}`}
                                placeholder="Priya Sharma"
                                {...register('fullName', { required: 'Full name is required' })}
                              />
                              {errors.fullName && <div className="text-danger small mt-1">{errors.fullName.message}</div>}
                            </div>
                            <div className="col-md-6 mb-2">
                              <label className="form-label small fw-medium" htmlFor="companyName">
                                Company / Business Name (optional)
                              </label>
                              <input
                                id="companyName"
                                className="form-control"
                                placeholder="Northstar Retail"
                                {...register('companyName')}
                              />
                            </div>
                            <div className="col-md-6 mb-2">
                              <label className="form-label small fw-medium" htmlFor="email">
                                Email Address <span className="text-danger">*</span>
                              </label>
                              <input
                                id="email"
                                type="email"
                                readOnly={Boolean(invitePreview?.email)}
                                className={`form-control ${errors.email ? 'is-invalid' : ''}`}
                                placeholder="priya@client.com"
                                {...register('email', {
                                  required: 'Email address is required',
                                  pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email address' },
                                })}
                              />
                              {errors.email && <div className="text-danger small mt-1">{errors.email.message}</div>}
                            </div>
                            <div className="col-md-6 mb-2">
                              <label className="form-label small fw-medium" htmlFor="phoneNumber">
                                Phone Number (optional)
                              </label>
                              <input
                                id="phoneNumber"
                                className="form-control"
                                placeholder="+1 555 014 2200"
                                {...register('phoneNumber')}
                              />
                            </div>
                            <div className="col-12 mb-2">
                              <label className="form-label small fw-medium" htmlFor="country">
                                Country <span className="text-danger">*</span>
                              </label>
                              <input
                                id="country"
                                className={`form-control ${errors.country ? 'is-invalid' : ''}`}
                                placeholder="India"
                                {...register('country', { required: 'Country is required' })}
                              />
                              {errors.country && <div className="text-danger small mt-1">{errors.country.message}</div>}
                            </div>
                          </div>

                          <div className="mb-3">
                            <label className="form-label small fw-medium" htmlFor="invitationToken">
                              Client Invitation Code (optional)
                            </label>
                            <div className="input-group">
                              <input
                                id="invitationToken"
                                className="form-control"
                                placeholder="Paste code if an organization invited you"
                                {...register('invitationToken')}
                              />
                              <button
                                type="button"
                                className="btn pf-btn-ghost btn-sm px-3"
                                disabled={inviteLoading || !watchedInvite?.trim()}
                                onClick={() => validateInvitationCode(watchedInvite)}
                              >
                                {inviteLoading ? 'Checking...' : 'Validate'}
                              </button>
                            </div>
                            <div className="form-text small" style={{ color: 'var(--pf-text-muted)' }}>
                              No code? After verifying your email, you can request access to an organization for approval.
                            </div>
                          </div>

                          <InvitationBanner preview={invitePreview} loading={inviteLoading} error={inviteError} />

                          <PasswordField
                            label="Password"
                            name="password"
                            placeholder="Minimum 12 characters"
                            register={register}
                            errors={errors}
                            show={showPassword}
                            onToggle={() => setShowPassword((v) => !v)}
                            showMeter
                            watchValue={watchedPassword}
                            rules={{
                              required: 'Password is required',
                              minLength: { value: 12, message: 'Password must be at least 12 characters' },
                            }}
                          />
                          <PasswordField
                            label="Confirm Password"
                            name="confirmPassword"
                            placeholder="Re-enter password"
                            register={register}
                            errors={errors}
                            show={showConfirmPassword}
                            onToggle={() => setShowConfirmPassword((v) => !v)}
                            rules={{
                              required: 'Please confirm your password',
                              validate: (val) => val === watchedPassword || 'Passwords do not match',
                            }}
                          />
                        </>
                      )}

                      <button
                        type="submit"
                        className="pf-hdr-cta w-100 justify-content-center py-2 mt-2"
                        style={{ height: 46 }}
                        disabled={isSubmitting}
                      >
                        <span>
                          {isSubmitting
                            ? 'Submitting registration...'
                            : selectedType === 'organization'
                            ? 'Register Organization'
                            : 'Register as Employee'}
                        </span>
                        {!isSubmitting && <span className="pf-hdr-arrow" aria-hidden="true">→</span>}
                      </button>
                    </form>

                    {selectedType === 'user' && (
                      <GoogleSignInButton
                        onCredential={async (idToken) => {
                          setApiError('');
                          try {
                            await loginWithGoogle(idToken, 'EMPLOYEE');
                            navigate('/employee/dashboard');
                          } catch (err) {
                            setApiError(extractErrorMessage(err, 'Google sign-up failed.'));
                          }
                        }}
                        onError={(msg) => setApiError(msg)}
                        text="signup_with"
                      />
                    )}

                    <p className="text-center small mt-4 mb-0" style={{ color: 'var(--pf-text-muted)' }}>
                      Already have an account?{' '}
                      <Link to="/login" className="fw-semibold text-decoration-none" style={{ color: 'var(--pf-text)' }}>
                        Sign in
                      </Link>
                    </p>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}
