import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from '../api/services';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { extractErrorMessage } from '../api/axiosClient';
import GoogleSignInButton from '../components/GoogleSignInButton';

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

const PORTAL_FEATURES = [
  { icon: 'bi-diagram-3', title: 'Multi-Org Connections', desc: 'Connect with multiple approved organizations from one client account.' },
  { icon: 'bi-envelope-open', title: 'Proposals & Approvals', desc: 'Accept, reject, or request revisions on proposals.' },
  { icon: 'bi-kanban', title: 'Live Project Progress', desc: 'Monitor shared milestones, timelines, and status updates.' },
  { icon: 'bi-file-earmark-bar-graph', title: 'Monthly Reports', desc: 'Review published monthly progress summaries and deliverables.' },
  { icon: 'bi-box-seam', title: 'Deliverables & Reviews', desc: 'Download deliverables, approve work, or request changes.' },
];

function computeStrength(password = '') {
  if (!password) return { score: 0, label: '', color: 'var(--pf-border)' };
  let score = 0;
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;
  if (score <= 1) return { score: 1, label: 'Weak (min 12 chars)', color: '#dc2626' };
  if (score === 2) return { score: 2, label: 'Fair', color: '#d97706' };
  if (score === 3) return { score: 3, label: 'Good', color: '#ca8a04' };
  return { score: 4, label: 'Strong', color: '#16a34a' };
}

export default function ClientPortalPage() {
  const { user, loginWithGoogle, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState('');

  const [reg, setReg] = useState({
    fullName: '',
    companyName: '',
    email: '',
    phoneNumber: '',
    country: '',
    invitationToken: '',
    password: '',
    confirmPassword: '',
  });

  const strength = useMemo(() => computeStrength(reg.password), [reg.password]);

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!reg.fullName.trim() || !reg.email.trim() || !reg.country.trim()) {
      setError('Full name, email, and country are required.');
      return;
    }
    if (reg.password.length < 12) {
      setError('Password must be at least 12 characters.');
      return;
    }
    if (reg.password !== reg.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authApi.registerClient({
        fullName: reg.fullName.trim(),
        companyName: reg.companyName.trim() || undefined,
        email: reg.email.trim(),
        phoneNumber: reg.phoneNumber.trim() || undefined,
        country: reg.country.trim(),
        invitationToken: reg.invitationToken.trim() || undefined,
        password: reg.password,
        confirmPassword: reg.confirmPassword,
      });
      setRegisteredEmail(reg.email.trim());
      setNotice(
        res?.message || 'Client account created. Please verify your email address, then sign in via the User login option.'
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Client registration failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async (email) => {
    if (!email) return;
    setError('');
    try {
      await authApi.resendVerification(email);
      setNotice(`Verification email sent to ${email}. Please check your inbox.`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to resend verification email.'));
    }
  };

  const handleGoogle = async (idToken) => {
    setError('');
    setNotice('');
    try {
      const data = await loginWithGoogle(idToken, 'CLIENT');
      if (data?.user?.role === 'SUPER_ADMIN') {
        await logout();
        setError('Super Admin accounts must sign in using the Admin login page.');
        return;
      }
      navigate('/client/dashboard');
    } catch (err) {
      setError(extractErrorMessage(err, 'Google authentication failed.'));
    }
  };

  return (
    <div className="pf-auth-shell min-vh-100 d-flex flex-column">
      {/* Top Bar */}
      <header className="container-fluid px-3 px-md-5 py-3 d-flex align-items-center justify-content-between">
        <Link to="/" className="d-flex align-items-center gap-2 text-decoration-none fw-bold" style={{ color: 'var(--pf-text)' }}>
          <ProjectFlowLogoMark />
          <span style={{ letterSpacing: '-0.02em', fontSize: '1.05rem' }}>ProjectFlow</span>
          <span className="pf-pill-gold d-none d-sm-inline-block ms-1">Client Registration</span>
        </Link>
        <div className="d-flex align-items-center gap-2">
          <button type="button" className="pf-hdr-icon-btn" onClick={toggleTheme} aria-label="Toggle theme">
            <i className={`bi ${theme === 'dark' ? 'bi-sun' : 'bi-moon-stars'}`} />
          </button>
          <Link to="/login" className="pf-hdr-login">Sign in</Link>
          <Link to="/" className="pf-hdr-login">← Home</Link>
        </div>
      </header>

      {/* Main Split Registration Layout */}
      <main className="container-fluid px-3 px-md-5 flex-grow-1 d-flex align-items-center py-4">
        <div className="row w-100 g-4 align-items-center">
          {/* Left: Client Portal Highlights */}
          <div className="col-lg-6">
            <span className="pf-pill-gold d-inline-block mb-3">Client Registration</span>
            <h1 className="fw-bold mb-2" style={{ fontSize: 'clamp(1.85rem, 3vw, 2.7rem)', letterSpacing: '-0.035em', lineHeight: 1.12 }}>
              Create your client account to{' '}
              <span style={{ color: '#C99A2E' }}>track every deliverable.</span>
            </h1>
            <p className="small mb-4" style={{ color: 'var(--pf-text-muted)', maxWidth: 520, lineHeight: 1.65 }}>
              Register once with ProjectFlow. After email verification and first-time Super Admin approval, sign in through the standard <strong>User</strong> login option to connect with approved organizations and monitor your projects.
            </p>

            <div className="row g-2" style={{ maxWidth: 560 }}>
              {PORTAL_FEATURES.map((f) => (
                <div key={f.title} className="col-sm-6">
                  <div className="pf-card p-3 h-100 d-flex align-items-start gap-2">
                    <span
                      className="d-inline-flex align-items-center justify-content-center rounded-2 flex-shrink-0"
                      style={{ width: 32, height: 32, background: '#0f1012', color: '#E2B84E' }}
                    >
                      <i className={`bi ${f.icon}`} style={{ fontSize: '0.9rem' }} />
                    </span>
                    <div className="min-width-0">
                      <div className="fw-semibold" style={{ fontSize: '0.78rem' }}>{f.title}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--pf-text-muted)' }}>{f.desc}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Dedicated Client Registration Card (NO login tab on same page) */}
          <div className="col-lg-6 d-flex justify-content-center justify-content-lg-end">
            <div className="pf-auth-card w-100" style={{ maxWidth: 500 }}>
              <div className="pf-auth-card-accent" />
              <div className="p-4 p-md-5">
                {user ? (
                  <div className="text-center py-2">
                    <div
                      className="mx-auto mb-3 d-flex align-items-center justify-content-center rounded-circle"
                      style={{ width: 56, height: 56, background: '#0f1012', color: '#E2B84E' }}
                    >
                      <i className="bi bi-check2-circle fs-3" />
                    </div>
                    <h4 className="fw-bold mb-1">Signed in as {user.fullName}</h4>
                    <p className="small mb-4" style={{ color: 'var(--pf-text-muted)' }}>
                      {user.email} · <span className="pf-pill-gold">{String(user.role || '').replace(/_/g, ' ')}</span>
                    </p>
                    <div className="d-flex flex-column gap-2">
                      <Link to="/client/dashboard" className="pf-hdr-cta w-100 justify-content-center" style={{ height: 44 }}>
                        <span>Open Client Dashboard</span>
                        <span className="pf-hdr-arrow" aria-hidden="true">→</span>
                      </Link>
                      <button type="button" className="btn pf-btn-ghost btn-sm" onClick={() => logout()}>
                        Sign out &amp; register a different account
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {notice && (
                      <div className="alert alert-success py-2 small rounded-3">
                        <div>{notice}</div>
                        {registeredEmail && (
                          <button
                            type="button"
                            className="btn btn-link btn-sm p-0 mt-1 fw-semibold text-decoration-none text-success"
                            onClick={() => handleResend(registeredEmail)}
                          >
                            Resend verification email
                          </button>
                        )}
                      </div>
                    )}
                    {error && (
                      <div className="alert alert-danger py-2 small rounded-3">
                        <div>{error}</div>
                      </div>
                    )}

                    {registeredEmail ? (
                      <div className="text-center py-3">
                        <i className="bi bi-envelope-check fs-1 text-success d-block mb-2" />
                        <h5 className="fw-bold mb-1">Confirm Your Email</h5>
                        <p className="small mb-3" style={{ color: 'var(--pf-text-muted)' }}>
                          We sent a verification link to <strong>{registeredEmail}</strong>. Once verified and approved, sign in using the <strong>User</strong> option on the Login page.
                        </p>
                        <Link to="/login" className="pf-hdr-cta w-100 justify-content-center" style={{ height: 44 }}>
                          <span>Go to Sign in</span>
                          <span className="pf-hdr-arrow" aria-hidden="true">→</span>
                        </Link>
                      </div>
                    ) : (
                      <form onSubmit={handleRegister} noValidate>
                        <div className="d-flex align-items-center gap-2 mb-2">
                          <span className="pf-pill-gold">Client Account</span>
                          <span className="small" style={{ color: 'var(--pf-text-muted)', fontSize: '0.72rem' }}>
                            Registration only
                          </span>
                        </div>
                        <h4 className="fw-bold mb-1">Create Client Account</h4>
                        <p className="small mb-3" style={{ color: 'var(--pf-text-muted)' }}>
                          Register to request projects, review proposals &amp; track deliverables.
                        </p>

                        <div className="row g-2">
                          <div className="col-sm-6 mb-1">
                            <label className="form-label small fw-medium mb-1" htmlFor="cp-name">Full Name *</label>
                            <input id="cp-name" className="form-control form-control-sm" placeholder="Priya Sharma" value={reg.fullName} onChange={(e) => setReg({ ...reg, fullName: e.target.value })} required />
                          </div>
                          <div className="col-sm-6 mb-1">
                            <label className="form-label small fw-medium mb-1" htmlFor="cp-company">Company (optional)</label>
                            <input id="cp-company" className="form-control form-control-sm" placeholder="Northstar Retail" value={reg.companyName} onChange={(e) => setReg({ ...reg, companyName: e.target.value })} />
                          </div>
                          <div className="col-sm-6 mb-1">
                            <label className="form-label small fw-medium mb-1" htmlFor="cp-email">Email Address *</label>
                            <input id="cp-email" type="email" className="form-control form-control-sm" placeholder="priya@client.com" value={reg.email} onChange={(e) => setReg({ ...reg, email: e.target.value })} required />
                          </div>
                          <div className="col-sm-6 mb-1">
                            <label className="form-label small fw-medium mb-1" htmlFor="cp-phone">Phone (optional)</label>
                            <input id="cp-phone" className="form-control form-control-sm" placeholder="+91 9800000000" value={reg.phoneNumber} onChange={(e) => setReg({ ...reg, phoneNumber: e.target.value })} />
                          </div>
                          <div className="col-sm-6 mb-1">
                            <label className="form-label small fw-medium mb-1" htmlFor="cp-country">Country *</label>
                            <input id="cp-country" className="form-control form-control-sm" placeholder="India" value={reg.country} onChange={(e) => setReg({ ...reg, country: e.target.value })} required />
                          </div>
                          <div className="col-sm-6 mb-1">
                            <label className="form-label small fw-medium mb-1" htmlFor="cp-invite">Invite Code (optional)</label>
                            <input id="cp-invite" className="form-control form-control-sm" placeholder="If invited by an org" value={reg.invitationToken} onChange={(e) => setReg({ ...reg, invitationToken: e.target.value })} />
                          </div>
                          <div className="col-sm-6 mb-1">
                            <label className="form-label small fw-medium mb-1" htmlFor="cp-pass">Password *</label>
                            <input id="cp-pass" type="password" className="form-control form-control-sm" placeholder="Min 12 characters" value={reg.password} onChange={(e) => setReg({ ...reg, password: e.target.value })} required />
                          </div>
                          <div className="col-sm-6 mb-1">
                            <label className="form-label small fw-medium mb-1" htmlFor="cp-confirm">Confirm Password *</label>
                            <input id="cp-confirm" type="password" className="form-control form-control-sm" placeholder="Re-enter password" value={reg.confirmPassword} onChange={(e) => setReg({ ...reg, confirmPassword: e.target.value })} required />
                          </div>
                        </div>

                        {reg.password && (
                          <div className="mt-2 mb-2">
                            <div className="pf-strength-bars mb-1">
                              {[1, 2, 3, 4].map((lvl) => (
                                <div key={lvl} className="pf-strength-bar" style={{ backgroundColor: lvl <= strength.score ? strength.color : 'var(--pf-border)' }} />
                              ))}
                            </div>
                            <div className="d-flex justify-content-between small">
                              <span style={{ color: strength.color, fontWeight: 600 }}>{strength.label}</span>
                              <span style={{ color: 'var(--pf-text-muted)' }}>{reg.password.length}/12+</span>
                            </div>
                          </div>
                        )}

                        <button type="submit" className="pf-hdr-cta w-100 justify-content-center mt-2" style={{ height: 44 }} disabled={submitting}>
                          <span>{submitting ? 'Creating account...' : 'Register Client Account'}</span>
                          {!submitting && <span className="pf-hdr-arrow" aria-hidden="true">→</span>}
                        </button>
                      </form>
                    )}

                    <GoogleSignInButton
                      onCredential={handleGoogle}
                      onError={(msg) => setError(msg)}
                      text="signup_with"
                    />

                    <p className="text-center small mt-3 mb-0" style={{ color: 'var(--pf-text-muted)' }}>
                      Already have a client account?{' '}
                      <Link to="/login" className="fw-semibold text-decoration-none" style={{ color: 'var(--pf-text)' }}>
                        Sign in
                      </Link>
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
