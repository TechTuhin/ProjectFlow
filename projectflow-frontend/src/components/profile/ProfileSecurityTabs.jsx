import React, { useState } from 'react';
import { EmptyState, StatusBadge } from '../UiBits';
import { formatDateTime } from '../../utils/formatters';

export function ProfileSecurityTab({ profile, onChangePassword, onResendVerification, busy }) {
  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
    revokeOtherSessions: true,
  });
  const [pwdErr, setPwdErr] = useState('');
  const [pwdOk, setPwdOk] = useState('');
  const [verifyMsg, setVerifyMsg] = useState('');
  const [verifyErr, setVerifyErr] = useState('');
  const [verifying, setVerifying] = useState(false);

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPwdErr('');
    setPwdOk('');
    if (pwdForm.newPassword.length < 8) {
      setPwdErr('New password must be at least 8 characters long.');
      return;
    }
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      setPwdErr('New password and confirmation do not match.');
      return;
    }
    const ok = await onChangePassword({
      currentPassword: pwdForm.currentPassword,
      newPassword: pwdForm.newPassword,
      revokeOtherSessions: pwdForm.revokeOtherSessions,
    });
    if (ok) {
      setPwdOk('Password updated successfully.');
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '', revokeOtherSessions: true });
    }
  };

  const handleResend = async () => {
    setVerifyMsg('');
    setVerifyErr('');
    setVerifying(true);
    try {
      await onResendVerification();
      setVerifyMsg('Verification email sent. Please check your inbox and spam folder.');
    } catch (ex) {
      setVerifyErr(ex?.message || 'Unable to send verification email.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="row g-3">
      <div className="col-lg-5">
        <div className="pf-card p-3 p-md-4 h-100 d-flex flex-column justify-content-between">
          <div>
            <div className="d-flex align-items-center gap-2 mb-3">
              <div className="pf-kpi-icon pf-kpi-icon-gold" style={{ width: 38, height: 38 }}>
                <i className="bi bi-envelope-check" />
              </div>
              <div>
                <h6 className="fw-bold mb-0">Email Verification</h6>
                <div className="small" style={{ color: 'var(--pf-text-muted)', fontSize: '0.73rem' }}>
                  Account ownership &amp; security alerts
                </div>
              </div>
            </div>

            <div
              className="p-3 rounded-3 mb-3"
              style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}
            >
              <div className="d-flex justify-content-between align-items-center gap-2 mb-1">
                <span className="small fw-semibold text-truncate">{profile.email}</span>
                <span className={profile.emailVerified ? 'pf-pill-gold' : 'pf-pill-danger'}>
                  {profile.emailVerified ? 'Verified' : 'Unverified'}
                </span>
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--pf-text-muted)' }}>
                {profile.emailVerified
                  ? 'Your email address is verified and receives security notifications.'
                  : 'Please verify your email to protect your account and receive project updates.'}
              </div>
            </div>

            {verifyMsg && <div className="alert alert-success py-2 small rounded-3">{verifyMsg}</div>}
            {verifyErr && <div className="alert alert-danger py-2 small rounded-3">{verifyErr}</div>}

            <div className="d-flex flex-column gap-2" style={{ fontSize: '0.78rem' }}>
              <div className="d-flex justify-content-between">
                <span style={{ color: 'var(--pf-text-muted)' }}>Sign-In Provider</span>
                <strong>{profile.authProvider === 'GOOGLE' ? 'Google OAuth 2.0' : 'Email & Password'}</strong>
              </div>
              <div className="d-flex justify-content-between">
                <span style={{ color: 'var(--pf-text-muted)' }}>Account Status</span>
                <StatusBadge value={profile.active ? 'ACTIVE' : 'DISABLED'} />
              </div>
              <div className="d-flex justify-content-between">
                <span style={{ color: 'var(--pf-text-muted)' }}>Last Sign-In</span>
                <strong className="pf-tabular">{profile.lastLoginAt ? formatDateTime(profile.lastLoginAt) : '—'}</strong>
              </div>
            </div>
          </div>

          {!profile.emailVerified && (
            <button
              type="button"
              className="btn pf-btn-primary btn-sm w-100 mt-3"
              onClick={handleResend}
              disabled={verifying}
            >
              <i className="bi bi-send me-1" />
              {verifying ? 'Sending link...' : 'Resend Verification Email'}
            </button>
          )}
        </div>
      </div>

      <div className="col-lg-7">
        <div className="pf-card p-3 p-md-4 h-100">
          <div className="d-flex align-items-center gap-2 mb-3">
            <div className="pf-kpi-icon pf-kpi-icon-dark" style={{ width: 38, height: 38 }}>
              <i className="bi bi-shield-lock" />
            </div>
            <div>
              <h6 className="fw-bold mb-0">Change Password</h6>
              <div className="small" style={{ color: 'var(--pf-text-muted)', fontSize: '0.73rem' }}>
                Use 8+ characters mixing uppercase, lowercase, numbers, and symbols
              </div>
            </div>
          </div>

          {pwdErr && <div className="alert alert-danger py-2 small rounded-3">{pwdErr}</div>}
          {pwdOk && <div className="alert alert-success py-2 small rounded-3">{pwdOk}</div>}

          <form onSubmit={handlePasswordSubmit}>
            <div className="row g-3">
              <div className="col-12">
                <label className="form-label small fw-medium" htmlFor="pf-current-password">Current Password</label>
                <input
                  id="pf-current-password"
                  type="password"
                  className="form-control form-control-sm"
                  autoComplete="current-password"
                  value={pwdForm.currentPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-medium" htmlFor="pf-new-password">New Password</label>
                <input
                  id="pf-new-password"
                  type="password"
                  className="form-control form-control-sm"
                  autoComplete="new-password"
                  value={pwdForm.newPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-medium" htmlFor="pf-confirm-password">Confirm New Password</label>
                <input
                  id="pf-confirm-password"
                  type="password"
                  className="form-control form-control-sm"
                  autoComplete="new-password"
                  value={pwdForm.confirmPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
                  required
                />
              </div>
              <div className="col-12">
                <div className="form-check">
                  <input
                    id="pf-revoke-others"
                    type="checkbox"
                    className="form-check-input"
                    checked={pwdForm.revokeOtherSessions}
                    onChange={(e) => setPwdForm({ ...pwdForm, revokeOtherSessions: e.target.checked })}
                  />
                  <label className="form-check-label small" htmlFor="pf-revoke-others">
                    Sign out from all other active devices after updating password
                  </label>
                </div>
              </div>
            </div>
            <div className="text-end mt-3">
              <button type="submit" className="btn pf-btn-primary btn-sm px-4" disabled={busy}>
                {busy ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export function ProfileSessionsTab({ sessions, onRevoke, onRevokeOthers, busy }) {
  const otherCount = (sessions || []).filter((s) => !s.current).length;

  return (
    <div className="pf-card p-3 p-md-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h6 className="fw-bold mb-0">Active Sessions ({(sessions || []).length})</h6>
          <div className="small" style={{ color: 'var(--pf-text-muted)', fontSize: '0.73rem' }}>
            Devices currently authenticated with your JWT refresh tokens
          </div>
        </div>
        {otherCount > 0 && (
          <button
            type="button"
            className="btn pf-btn-ghost btn-sm px-3"
            onClick={onRevokeOthers}
            disabled={busy}
          >
            <i className="bi bi-box-arrow-right me-1" />
            Sign Out Other Sessions ({otherCount})
          </button>
        )}
      </div>

      {(sessions || []).length === 0 ? (
        <EmptyState
          icon="bi-laptop"
          title="No active sessions found"
          description="Active browser and device sessions will appear here after signing in."
        />
      ) : (
        <div className="d-flex flex-column gap-2">
          {sessions.map((s) => (
            <div
              key={s.sessionId}
              className="p-3 rounded-3 d-flex flex-wrap justify-content-between align-items-center gap-3"
              style={{
                background: 'var(--pf-surface-muted)',
                border: `1px solid ${s.current ? 'var(--pf-gold)' : 'var(--pf-border)'}`,
              }}
            >
              <div className="d-flex align-items-center gap-3 min-width-0">
                <div className={`pf-kpi-icon ${s.current ? 'pf-kpi-icon-gold' : 'pf-kpi-icon-dark'}`} style={{ width: 38, height: 38 }}>
                  <i className={`bi ${String(s.deviceLabel || '').toLowerCase().includes('android') || String(s.deviceLabel || '').toLowerCase().includes('ios') ? 'bi-phone' : 'bi-laptop'}`} />
                </div>
                <div className="min-width-0">
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <strong className="small">{s.deviceLabel || 'Unknown Device'}</strong>
                    {s.current && <span className="pf-pill-gold">Current Session</span>}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--pf-text-muted)' }}>
                    IP: {s.ipAddress || 'Unknown'} · Started: {s.createdAt ? formatDateTime(s.createdAt) : '—'} · Expires: {s.expiresAt ? formatDateTime(s.expiresAt) : '—'}
                  </div>
                </div>
              </div>
              {!s.current && (
                <button
                  type="button"
                  className="btn pf-btn-ghost btn-sm px-3"
                  onClick={() => onRevoke(s.sessionId)}
                  disabled={busy}
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProfileLoginHistoryTab({ history }) {
  return (
    <div className="pf-card p-3 p-md-4">
      <div className="mb-3">
        <h6 className="fw-bold mb-0">Login &amp; Security History ({(history || []).length})</h6>
        <div className="small" style={{ color: 'var(--pf-text-muted)', fontSize: '0.73rem' }}>
          Recent authentication, password, profile, and session activity recorded for your account
        </div>
      </div>

      {(history || []).length === 0 ? (
        <EmptyState
          icon="bi-clock-history"
          title="No login history yet"
          description="Your recent sign-ins and account security events will appear here."
        />
      ) : (
        <div className="table-responsive">
          <table className="table table-hover align-middle small mb-0">
            <thead>
              <tr>
                <th>Event</th>
                <th>Status</th>
                <th>Details</th>
                <th>IP Address</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {history.map((item) => (
                <tr key={item.id}>
                  <td className="fw-semibold text-nowrap">{String(item.action || '').replace(/_/g, ' ')}</td>
                  <td>
                    <span className={item.status === 'REVOKED' ? 'pf-pill-danger' : 'pf-pill-gold'}>
                      {item.status || 'SUCCESS'}
                    </span>
                  </td>
                  <td style={{ color: 'var(--pf-text-muted)' }}>{item.details || '—'}</td>
                  <td className="pf-tabular text-nowrap">{item.ipAddress || '—'}</td>
                  <td className="pf-tabular text-nowrap" style={{ color: 'var(--pf-text-muted)' }}>
                    {item.timestamp ? formatDateTime(item.timestamp) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
