import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { authApi } from '../api/services';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../api/axiosClient';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const type = params.get('type');
  const isOrganization = type === 'organization';
  const { persistAuth } = useAuth();
  const executedRef = useRef(false);

  const [state, setState] = useState({
    loading: true,
    ok: false,
    message: '',
    orgName: '',
    signedIn: false,
  });

  useEffect(() => {
    if (executedRef.current) return;
    executedRef.current = true;

    if (!token) {
      setState({
        loading: false,
        ok: false,
        message: 'Verification token is missing.',
        orgName: '',
        signedIn: false,
      });
      return;
    }

    if (isOrganization) {
      authApi
        .verifyOrganizationEmail(token)
        .then((res) => {
          const hasAuth = Boolean(res?.auth?.accessToken);
          if (hasAuth && persistAuth) {
            persistAuth(res.auth);
          }
          setState({
            loading: false,
            ok: true,
            message: res?.message || 'Email verified and organization workspace activated.',
            orgName: res?.organizationName || '',
            signedIn: hasAuth,
          });
        })
        .catch((err) =>
          setState({
            loading: false,
            ok: false,
            message: extractErrorMessage(err, 'Organization email verification failed.'),
            orgName: '',
            signedIn: false,
          })
        );
    } else {
      authApi
        .verifyEmail(token)
        .then((res) =>
          setState({
            loading: false,
            ok: true,
            message: res.data?.message || 'Email verified successfully.',
            orgName: '',
            signedIn: false,
          })
        )
        .catch((err) =>
          setState({
            loading: false,
            ok: false,
            message: extractErrorMessage(err, 'Verification failed.'),
            orgName: '',
            signedIn: false,
          })
        );
    }
  }, [token, isOrganization, persistAuth]);

  const targetLink = state.ok
    ? isOrganization && state.signedIn
      ? '/organization/dashboard'
      : '/login'
    : '/login';

  const targetLabel = state.ok
    ? isOrganization && state.signedIn
      ? 'Open Organization Dashboard'
      : 'Continue to Sign In'
    : 'Back to Sign In';

  return (
    <div className="pf-auth-shell min-vh-100 d-flex align-items-center justify-content-center p-3">
      <div className="pf-auth-card w-100" style={{ maxWidth: 460 }}>
        <div className="pf-auth-card-accent" />
        <div className="p-4 p-md-5 text-center">
          {state.loading ? (
            <div className="py-4">
              <div className="spinner-border" style={{ color: '#D6A52C' }} />
              <p className="small text-muted mt-3 mb-0">
                {isOrganization ? 'Verifying email and activating your workspace...' : 'Verifying your email address...'}
              </p>
            </div>
          ) : (
            <>
              <i
                className={`bi ${state.ok ? 'bi-check-circle-fill text-success' : 'bi-x-circle-fill text-danger'} fs-1 mb-3 d-block`}
              />
              <h4 className="fw-bold mb-1">
                {state.ok
                  ? isOrganization
                    ? 'Workspace Activated'
                    : 'Email Verified'
                  : 'Verification Failed'}
              </h4>
              {state.orgName && (
                <span className="pf-pill-gold d-inline-block my-2">
                  <i className="bi bi-buildings me-1" />
                  {state.orgName}
                </span>
              )}
              <p className="small mb-4" style={{ color: 'var(--pf-text-muted)' }}>
                {state.message}
              </p>
              <Link to={targetLink} className="pf-hdr-cta d-inline-flex align-items-center justify-content-center px-4">
                <span>{targetLabel}</span>
                <span className="pf-hdr-arrow ms-2" aria-hidden="true">→</span>
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
