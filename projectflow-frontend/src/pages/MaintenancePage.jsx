import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { systemApi } from '../api/services';

export default function MaintenancePage({ supportEmail, message, onResolved, onLogout, showSignOut = false }) {
  const [checking, setChecking] = useState(false);
  const [stillDown, setStillDown] = useState(false);

  const handleRetry = async () => {
    setChecking(true);
    setStillDown(false);
    try {
      const status = await systemApi.status();
      if (!status?.maintenanceMode) {
        onResolved?.(status);
        if (!onResolved) window.location.reload();
      } else {
        setStillDown(true);
      }
    } catch {
      setStillDown(true);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      className="min-vh-100 d-flex align-items-center justify-content-center p-4"
      style={{
        background: 'radial-gradient(circle at 20% 15%, rgba(201,154,46,0.14), transparent 42%), var(--pf-bg)',
      }}
    >
      <div className="pf-card overflow-hidden text-center w-100" style={{ maxWidth: 500 }}>
        <div style={{ height: 5, background: 'linear-gradient(90deg, #0c0d0e 0%, #c99a2e 55%, #0c0d0e 100%)' }} />
        <div className="p-4 p-md-5">
          <div
            className="mx-auto mb-3 d-inline-flex align-items-center justify-content-center rounded-circle"
            style={{ width: 64, height: 64, background: '#0f1012', color: '#e2b84e', border: '2px solid rgba(201,154,46,0.5)' }}
          >
            <i className="bi bi-tools fs-3" />
          </div>
          <span className="pf-pill-gold d-inline-block mb-2">Maintenance Mode</span>
          <h3 className="fw-bold mb-2">Scheduled Maintenance</h3>
          <p className="small mb-3" style={{ color: 'var(--pf-text-muted)', lineHeight: 1.65 }}>
            {message || 'ProjectFlow is currently undergoing scheduled maintenance. Normal access will return shortly.'}
          </p>

          {supportEmail && (
            <div
              className="p-2 px-3 rounded-3 small mb-3"
              style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}
            >
              Need urgent help? Contact{' '}
              <a href={`mailto:${supportEmail}`} className="fw-semibold text-decoration-none" style={{ color: 'var(--pf-gold-text)' }}>
                {supportEmail}
              </a>
            </div>
          )}

          {stillDown && (
            <div className="alert alert-warning py-2 small rounded-3 mb-3">
              Maintenance mode is still active. Please check back in a few moments.
            </div>
          )}

          <div className="d-flex flex-wrap justify-content-center gap-2">
            <button type="button" className="btn pf-btn-primary btn-sm px-4" onClick={handleRetry} disabled={checking}>
              <i className={`bi ${checking ? 'bi-hourglass-split' : 'bi-arrow-clockwise'} me-1`} />
              {checking ? 'Checking...' : 'Check Status'}
            </button>
            {showSignOut && onLogout && (
              <button type="button" className="btn pf-btn-ghost btn-sm px-3" onClick={onLogout}>
                Sign Out
              </button>
            )}
            <Link to="/login" className="btn pf-btn-ghost btn-sm px-3">
              Admin Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
