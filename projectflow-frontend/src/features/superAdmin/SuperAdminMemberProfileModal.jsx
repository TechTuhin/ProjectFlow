import React, { useEffect, useRef, useState } from 'react';
import { dashboardApi } from '../../api/services';
import { extractErrorMessage } from '../../api/axiosClient';
import { LoadingSpinner, StatusBadge } from '../../components/UiBits';
import { formatDate, formatDateTime } from '../../utils/formatters';

export default function SuperAdminMemberProfileModal({ member, orgName, onClose }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState(null);
  const [photoUrl, setPhotoUrl] = useState('');
  const objUrlRef = useRef('');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const data = await dashboardApi.superUserDetail(member.userId);
        if (cancelled) return;
        setDetail(data);

        if (data?.hasStoredPhoto) {
          try {
            const res = await dashboardApi.superUserPhotoBlob(member.userId);
            if (!cancelled && res?.data) {
              const url = URL.createObjectURL(res.data);
              objUrlRef.current = url;
              setPhotoUrl(url);
            }
          } catch {
            // Fall back cleanly to initials if photo cannot be read
          }
        } else if (data?.avatarUrl && /^https?:\/\//i.test(data.avatarUrl)) {
          setPhotoUrl(data.avatarUrl);
        }
      } catch (err) {
        if (!cancelled) setError(extractErrorMessage(err, 'Unable to load member profile details.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();

    return () => {
      cancelled = true;
      if (objUrlRef.current) {
        URL.revokeObjectURL(objUrlRef.current);
        objUrlRef.current = '';
      }
    };
  }, [member.userId]);

  const display = detail || member;
  const initials = (display?.fullName || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
  const fullAddress = [detail?.address, detail?.country]
    .filter((v, i, arr) => v && !arr.slice(0, i).some((prev) => String(prev).toLowerCase().includes(String(v).toLowerCase())))
    .join(', ');

  return (
    <div
      className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style={{ background: 'rgba(12, 13, 14, 0.62)', zIndex: 1080 }}
      role="dialog"
      aria-modal="true"
      aria-label="Employee Profile Details"
      onClick={onClose}
    >
      <div
        className="pf-card w-100 overflow-hidden shadow-lg"
        style={{ maxWidth: 680, maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ height: 5, background: 'linear-gradient(90deg, #0c0d0e 0%, #c99a2e 55%, #0c0d0e 100%)' }} />

        <div className="d-flex justify-content-between align-items-center px-4 py-3 border-bottom" style={{ borderColor: 'var(--pf-border)' }}>
          <div>
            <div className="small fw-semibold" style={{ color: 'var(--pf-gold-text)', fontSize: '0.68rem', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              {orgName ? `${orgName} · Member Profile` : 'Member Profile'}
            </div>
            <h6 className="fw-bold mb-0">{display?.fullName || 'Employee Profile'}</h6>
          </div>
          <button type="button" className="btn-close" aria-label="Close profile" onClick={onClose} />
        </div>

        <div className="p-4 overflow-y-auto">
          {loading ? (
            <LoadingSpinner label="Loading member profile..." />
          ) : error ? (
            <div className="alert alert-danger small rounded-3 mb-0">{error}</div>
          ) : (
            <div className="d-flex flex-column gap-3">
              {/* Photo + Identity Header */}
              <div className="d-flex flex-wrap align-items-center gap-3 pb-3 border-bottom" style={{ borderColor: 'var(--pf-border)' }}>
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={display.fullName}
                    className="rounded-circle object-fit-cover flex-shrink-0"
                    style={{ width: 84, height: 84, border: '2px solid var(--pf-gold)' }}
                  />
                ) : (
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center fw-bold flex-shrink-0"
                    style={{ width: 84, height: 84, background: '#0f1012', color: '#e2b84e', fontSize: '1.5rem', border: '2px solid var(--pf-gold)' }}
                  >
                    {initials}
                  </div>
                )}

                <div className="min-width-0">
                  <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                    <h5 className="fw-bold mb-0">{detail.fullName}</h5>
                    <span className="pf-pill-gold">{String(member.role || detail.role || '').replace(/_/g, ' ')}</span>
                    <span className={detail.active ? 'pf-pill-gold' : 'pf-pill-danger'}>
                      {detail.active ? 'ACTIVE' : 'INACTIVE'}
                    </span>
                  </div>
                  <div className="small text-muted">
                    {detail.username ? `@${detail.username} · ` : ''}
                    {detail.designation || detail.jobTitle || String(detail.role || '').replace(/_/g, ' ')}
                  </div>
                  <div className="d-flex flex-wrap gap-2 mt-2" style={{ fontSize: '0.72rem' }}>
                    <span className={detail.emailVerified ? 'pf-pill-muted' : 'pf-pill-danger'}>
                      <i className={`bi ${detail.emailVerified ? 'bi-patch-check-fill' : 'bi-exclamation-circle'} me-1`} />
                      {detail.emailVerified ? 'Email Verified' : 'Unverified'}
                    </span>
                    <span className="pf-pill-muted">{detail.authProvider || 'LOCAL'}</span>
                  </div>
                </div>
              </div>

              {/* Complete Safe Details Grid */}
              <div className="row g-2 small">
                <div className="col-sm-6">
                  <div className="p-2 px-3 rounded-3 h-100" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="text-muted" style={{ fontSize: '0.67rem' }}>Email Address</div>
                    <div className="fw-semibold text-break">{detail.email || '—'}</div>
                  </div>
                </div>
                <div className="col-sm-6">
                  <div className="p-2 px-3 rounded-3 h-100" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="text-muted" style={{ fontSize: '0.67rem' }}>Phone Number</div>
                    <div className="fw-semibold">{detail.phoneNumber || '—'}</div>
                  </div>
                </div>
                <div className="col-sm-6">
                  <div className="p-2 px-3 rounded-3 h-100" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="text-muted" style={{ fontSize: '0.67rem' }}>Designation</div>
                    <div className="fw-semibold">{detail.designation || detail.jobTitle || '—'}</div>
                  </div>
                </div>
                <div className="col-sm-6">
                  <div className="p-2 px-3 rounded-3 h-100" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="text-muted" style={{ fontSize: '0.67rem' }}>Department</div>
                    <div className="fw-semibold">{detail.department || '—'}</div>
                  </div>
                </div>
                <div className="col-sm-6">
                  <div className="p-2 px-3 rounded-3 h-100" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="text-muted" style={{ fontSize: '0.67rem' }}>Join Date</div>
                    <div className="fw-semibold">{detail.createdAt ? formatDate(detail.createdAt) : '—'}</div>
                  </div>
                </div>
                <div className="col-sm-6">
                  <div className="p-2 px-3 rounded-3 h-100" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="text-muted" style={{ fontSize: '0.67rem' }}>Last Login</div>
                    <div className="fw-semibold">{detail.lastLoginAt ? formatDateTime(detail.lastLoginAt) : '—'}</div>
                  </div>
                </div>
                <div className="col-12">
                  <div className="p-2 px-3 rounded-3" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="text-muted" style={{ fontSize: '0.67rem' }}>Address</div>
                    <div className="fw-semibold">{fullAddress || 'Not added'}</div>
                  </div>
                </div>
                {detail.bio && (
                  <div className="col-12">
                    <div className="p-2 px-3 rounded-3" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                      <div className="text-muted" style={{ fontSize: '0.67rem' }}>Bio</div>
                      <div>{detail.bio}</div>
                    </div>
                  </div>
                )}
              </div>

              {/* Organization Memberships */}
              <div>
                <div className="fw-bold small mb-2">Organization Memberships ({(detail.memberships || []).length})</div>
                {(detail.memberships || []).length === 0 ? (
                  <div className="small text-muted">No organization memberships recorded.</div>
                ) : (
                  <div className="d-flex flex-column gap-1">
                    {detail.memberships.map((ms) => (
                      <div
                        key={`${ms.organizationId}-${ms.role}`}
                        className="d-flex justify-content-between align-items-center p-2 px-3 rounded-3 small"
                        style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}
                      >
                        <div>
                          <div className="fw-semibold">{ms.organizationName}</div>
                          <div className="text-muted" style={{ fontSize: '0.68rem' }}>
                            Joined {ms.joinedAt ? formatDate(ms.joinedAt) : '—'}
                          </div>
                        </div>
                        <span className="pf-pill-gold">{String(ms.role || '').replace(/_/g, ' ')}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="d-flex justify-content-end px-4 py-2 border-top" style={{ borderColor: 'var(--pf-border)' }}>
          <button type="button" className="btn pf-btn-primary btn-sm px-4" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
