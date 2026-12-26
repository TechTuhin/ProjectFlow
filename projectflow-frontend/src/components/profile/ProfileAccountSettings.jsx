import React, { useCallback, useEffect, useRef, useState } from 'react';
import { profileApi } from '../../api/services';
import { extractErrorMessage, TOKEN_KEYS } from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { useOrg } from '../../context/OrgContext';
import { useTheme } from '../../context/ThemeContext';
import { LoadingSpinner, StatusBadge } from '../UiBits';
import { ProfileLoginHistoryTab, ProfileSecurityTab, ProfileSessionsTab } from './ProfileSecurityTabs';
import { formatDate } from '../../utils/formatters';

export const PROFILE_ELIGIBLE_ROLES = ['CEO', 'PROJECT_MANAGER', 'EMPLOYEE', 'CLIENT'];

function resolveRoleLabel(role) {
  switch (role) {
    case 'CEO':
      return 'CEO';
    case 'PROJECT_MANAGER':
      return 'Project Manager';
    case 'EMPLOYEE':
      return 'Employee';
    case 'CLIENT':
      return 'Client';
    default:
      return String(role || '').replace(/_/g, ' ');
  }
}

function buildRoleHighlights(profile) {
  const s = profile?.roleSummary || {};
  switch (profile?.role) {
    case 'CEO':
      return [
        { label: 'Executive Limit', value: s.ceoLimit || '1 / org', icon: 'bi-award' },
        { label: 'Org Members', value: s.memberCount ?? 0, icon: 'bi-people' },
        { label: 'Total Projects', value: s.projectCount ?? 0, icon: 'bi-kanban' },
        { label: 'Pending Join Requests', value: s.pendingJoinRequestsCount ?? 0, icon: 'bi-person-plus' },
      ];
    case 'PROJECT_MANAGER':
      return [
        { label: 'Managed Projects', value: s.managedProjectsCount ?? 0, icon: 'bi-kanban' },
        { label: 'Active Projects', value: s.activeProjectsCount ?? 0, icon: 'bi-lightning-charge' },
        { label: 'Team Members', value: s.teamMembersCount ?? 0, icon: 'bi-people' },
        { label: 'Pending Reviews', value: s.pendingReviewsCount ?? 0, icon: 'bi-list-check' },
      ];
    case 'EMPLOYEE':
      return [
        { label: 'Assigned Projects', value: s.assignedProjectsCount ?? 0, icon: 'bi-folder2-open' },
        { label: 'Assigned Tasks', value: s.assignedTasksCount ?? 0, icon: 'bi-list-task' },
        { label: 'Completed Tasks', value: s.completedTasksCount ?? 0, icon: 'bi-check2-circle' },
        { label: 'On-Time Rate', value: `${s.onTimeRate ?? 0}%`, icon: 'bi-graph-up-arrow' },
      ];
    case 'CLIENT':
      return [
        { label: 'Account Approval', value: s.approvalStatus || 'PENDING', icon: 'bi-shield-check' },
        { label: 'Connected Orgs', value: s.connectedOrganizationsCount ?? 0, icon: 'bi-diagram-3' },
        { label: 'Active Projects', value: s.activeProjectsCount ?? 0, icon: 'bi-kanban' },
        { label: 'Monthly Reports', value: s.monthlyReportsCount ?? 0, icon: 'bi-file-earmark-bar-graph' },
      ];
    default:
      return [];
  }
}

const SECTION_TABS = [
  { key: 'profile', label: 'Profile & Info', icon: 'bi-person-badge' },
  { key: 'security', label: 'Security & Password', icon: 'bi-shield-lock' },
  { key: 'sessions', label: 'Active Sessions', icon: 'bi-laptop' },
  { key: 'history', label: 'Login History', icon: 'bi-clock-history' },
];

export default function ProfileAccountSettings({ embedded = false, onProfileUpdated }) {
  const { user, refreshProfile } = useAuth() || {};
  const { activeOrgId, activeOrg } = useOrg() || {};
  const { setTheme } = useTheme() || {};

  const effectiveRole = user?.role === 'CLIENT'
    ? 'CLIENT'
    : activeOrg?.myRole || user?.role;
  const isExcluded = user?.role === 'SUPER_ADMIN'
    || user?.role === 'ORGANIZATION_ADMIN'
    || (user?.role !== 'CLIENT' && activeOrg?.myRole === 'ORGANIZATION_ADMIN');
  const isEligible = !isExcluded && PROFILE_ELIGIBLE_ROLES.includes(effectiveRole);

  const [tab, setTab] = useState('profile');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [secBusy, setSecBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [profile, setProfile] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [history, setHistory] = useState([]);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
  const photoObjectUrlRef = useRef('');
  const fileInputRef = useRef(null);

  const [form, setForm] = useState({
    fullName: '',
    username: '',
    phoneNumber: '',
    designation: '',
    department: '',
    companyName: '',
    country: '',
    address: '',
    bio: '',
    themePreference: 'light',
  });

  const syncForm = (data) => {
    setForm({
      fullName: data?.fullName || '',
      username: data?.username || '',
      phoneNumber: data?.phoneNumber || '',
      designation: data?.designation || '',
      department: data?.department || '',
      companyName: data?.companyName || '',
      country: data?.country || '',
      address: data?.address || '',
      bio: data?.bio || '',
      themePreference: data?.themePreference || 'light',
    });
  };

  const loadPhoto = useCallback(async (data) => {
    if (photoObjectUrlRef.current) {
      URL.revokeObjectURL(photoObjectUrlRef.current);
      photoObjectUrlRef.current = '';
    }
    if (data?.hasStoredPhoto) {
      try {
        const res = await profileApi.photoBlob();
        const objUrl = URL.createObjectURL(res.data);
        photoObjectUrlRef.current = objUrl;
        setPhotoPreviewUrl(objUrl);
      } catch {
        setPhotoPreviewUrl('');
      }
    } else if (data?.avatarUrl && /^https?:\/\//i.test(data.avatarUrl)) {
      setPhotoPreviewUrl(data.avatarUrl);
    } else {
      setPhotoPreviewUrl('');
    }
  }, []);

  const loadAll = useCallback(async () => {
    if (!isEligible) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const refreshToken = (() => {
        try { return localStorage.getItem(TOKEN_KEYS.refresh) || ''; } catch { return ''; }
      })();
      const orgParam = effectiveRole === 'CLIENT' ? undefined : (activeOrgId || undefined);
      const [prof, sess, hist] = await Promise.all([
        profileApi.get(orgParam),
        profileApi.sessions(refreshToken).catch(() => []),
        profileApi.loginHistory().catch(() => []),
      ]);
      setProfile(prof);
      syncForm(prof);
      setSessions(sess || []);
      setHistory(hist || []);
      await loadPhoto(prof);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load Profile & Account Settings.'));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId, effectiveRole, isEligible, loadPhoto]);

  useEffect(() => {
    loadAll();
    return () => {
      if (photoObjectUrlRef.current) {
        URL.revokeObjectURL(photoObjectUrlRef.current);
        photoObjectUrlRef.current = '';
      }
    };
  }, [loadAll]);

  if (!isEligible) {
    return (
      <div className="pf-card p-4 text-center">
        <div
          className="rounded-circle d-inline-flex align-items-center justify-content-center mb-3"
          style={{ width: 52, height: 52, background: 'var(--pf-gold-soft)', color: 'var(--pf-gold-text)' }}
        >
          <i className="bi bi-shield-exclamation fs-4" />
        </div>
        <h6 className="fw-bold mb-1">Module Not Applicable for This Role</h6>
        <p className="small mb-0 mx-auto" style={{ color: 'var(--pf-text-muted)', maxWidth: 460 }}>
          The shared Profile &amp; Account Settings module is exclusively available for <strong>CEO</strong>,{' '}
          <strong>Project Manager</strong>, <strong>Employee</strong>, and <strong>Client</strong> accounts.
          Super Admin and Organization Admin accounts are excluded.
        </p>
      </div>
    );
  }

  if (loading) return <LoadingSpinner label="Loading profile & account settings..." />;

  const displayProfile = profile || user || {};
  const initials = (displayProfile?.fullName || user?.fullName || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
  const displayRole = displayProfile?.role || effectiveRole;
  const displayAddress = [displayProfile?.address, displayProfile?.country]
    .filter((v, i, arr) => v && !arr.slice(0, i).some((prev) => String(prev).toLowerCase().includes(String(v).toLowerCase())))
    .join(', ');
  const highlights = buildRoleHighlights(profile);
  const isClient = displayRole === 'CLIENT';

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const orgParam = isClient ? undefined : (activeOrgId || undefined);
      const updated = await profileApi.update(form, orgParam);
      setProfile(updated);
      syncForm(updated);
      if (updated.themePreference && setTheme) setTheme(updated.themePreference);
      if (refreshProfile) await refreshProfile().catch(() => {});
      if (onProfileUpdated) onProfileUpdated(updated);
      setNotice('Profile & account settings saved.');
      const hist = await profileApi.loginHistory().catch(() => history);
      setHistory(hist || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const ALLOWED_IMAGE_TYPES = new Set([
    'image/jpeg', 'image/jpg', 'image/pjpeg', 'image/jfif',
    'image/png', 'image/x-png', 'image/webp', 'image/gif',
    'image/bmp', 'image/x-ms-bmp', 'image/avif', 'image/heic', 'image/heif',
  ]);
  const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|jfif|png|webp|gif|bmp|avif|heic|heif)$/i;

  const handlePhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const typeLower = (file.type || '').toLowerCase();
    const isSvg = typeLower === 'image/svg+xml' || /\.svgz?$/i.test(file.name || '');
    const isValidType = !isSvg && (ALLOWED_IMAGE_TYPES.has(typeLower) || ALLOWED_IMAGE_EXT_RE.test(file.name || ''));
    if (!isValidType) {
      setError('Please select a valid image file (JPG, JPEG, PNG, WebP, GIF, BMP, AVIF, or HEIC). SVG files are not allowed.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Profile photo must be 10 MB or smaller.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setPhotoBusy(true);
    setError('');
    setNotice('');
    try {
      const uploadRes = await profileApi.uploadPhoto(file);
      if (photoObjectUrlRef.current) {
        URL.revokeObjectURL(photoObjectUrlRef.current);
      }
      const instantUrl = URL.createObjectURL(file);
      photoObjectUrlRef.current = instantUrl;
      setPhotoPreviewUrl(instantUrl);
      setProfile((prev) => (prev ? {
        ...prev,
        hasStoredPhoto: true,
        avatarUrl: uploadRes?.avatarUrl || prev.avatarUrl,
        storageProvider: uploadRes?.storageProvider || prev.storageProvider,
      } : prev));
      const orgParam = isClient ? undefined : (activeOrgId || undefined);
      const updated = await profileApi.get(orgParam).catch(() => null);
      if (updated) {
        setProfile(updated);
      }
      if (refreshProfile) await refreshProfile().catch(() => {});
      setNotice(`Profile photo updated successfully (${uploadRes?.storageProvider || updated?.storageProvider || 'LOCAL'} storage).`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to upload profile photo.'));
    } finally {
      setPhotoBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = async () => {
    setPhotoBusy(true);
    setError('');
    setNotice('');
    try {
      await profileApi.deletePhoto();
      if (photoObjectUrlRef.current) {
        URL.revokeObjectURL(photoObjectUrlRef.current);
        photoObjectUrlRef.current = '';
      }
      setPhotoPreviewUrl('');
      setProfile((prev) => (prev ? { ...prev, hasStoredPhoto: false, avatarUrl: null } : prev));
      if (refreshProfile) await refreshProfile().catch(() => {});
      setNotice('Profile photo removed.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleChangePassword = async (payload) => {
    setSecBusy(true);
    setError('');
    setNotice('');
    try {
      const refreshToken = (() => {
        try { return localStorage.getItem(TOKEN_KEYS.refresh) || ''; } catch { return ''; }
      })();
      await profileApi.changePassword({ ...payload, currentRefreshToken: refreshToken || undefined });
      const [sess, hist] = await Promise.all([
        profileApi.sessions(refreshToken).catch(() => sessions),
        profileApi.loginHistory().catch(() => history),
      ]);
      setSessions(sess || []);
      setHistory(hist || []);
      return true;
    } catch (err) {
      setError(extractErrorMessage(err));
      return false;
    } finally {
      setSecBusy(false);
    }
  };

  const handleRevokeSession = async (sessionId) => {
    setSecBusy(true);
    setError('');
    setNotice('');
    try {
      await profileApi.revokeSession(sessionId);
      const refreshToken = (() => {
        try { return localStorage.getItem(TOKEN_KEYS.refresh) || ''; } catch { return ''; }
      })();
      const [sess, hist] = await Promise.all([
        profileApi.sessions(refreshToken).catch(() => []),
        profileApi.loginHistory().catch(() => []),
      ]);
      setSessions(sess || []);
      setHistory(hist || []);
      setNotice('Session revoked.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSecBusy(false);
    }
  };

  const handleRevokeOthers = async () => {
    setSecBusy(true);
    setError('');
    setNotice('');
    try {
      const refreshToken = (() => {
        try { return localStorage.getItem(TOKEN_KEYS.refresh) || ''; } catch { return ''; }
      })();
      await profileApi.revokeOtherSessions(refreshToken || undefined);
      const [sess, hist] = await Promise.all([
        profileApi.sessions(refreshToken).catch(() => []),
        profileApi.loginHistory().catch(() => []),
      ]);
      setSessions(sess || []);
      setHistory(hist || []);
      setNotice('All other active sessions have been signed out.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSecBusy(false);
    }
  };

  return (
    <div className="d-flex flex-column gap-3">
      {!embedded && (
        <div className="pf-dash-hero mb-1">
          <div>
            <div className="pf-breadcrumb">
              <span className="pf-breadcrumb-root">{resolveRoleLabel(profile?.role)}</span>
              <span>/</span>
              <span>Profile &amp; Account Settings</span>
            </div>
            <h1 className="pf-dash-title">Profile &amp; Account Settings</h1>
          </div>
          <button type="button" className="pf-icon-action" onClick={loadAll} aria-label="Refresh profile" title="Refresh profile">
            <i className="bi bi-arrow-clockwise" />
          </button>
        </div>
      )}

      {error && (
        <div className="alert alert-danger py-2 small rounded-3 mb-0 d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span>
            {error}
            {!profile && (
              <span className="d-block mt-1 opacity-75">
                Restart your Spring Boot backend if you recently updated so migration V11 and /api/v1/profile are active.
              </span>
            )}
          </span>
          <button type="button" className="btn btn-sm btn-outline-danger py-0 px-2" onClick={loadAll}>
            Retry
          </button>
        </div>
      )}
      {notice && <div className="alert alert-success py-2 small rounded-3 mb-0">{notice}</div>}

      {/* Identity Hero Card */}
      <div className="pf-card overflow-hidden">
        <div
          style={{
            height: 6,
            background: 'linear-gradient(90deg, #0c0d0e 0%, #c99a2e 55%, #0c0d0e 100%)',
          }}
        />
        <div className="p-3 p-md-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div className="d-flex align-items-center gap-3 min-width-0">
              <div className="position-relative flex-shrink-0">
                {photoPreviewUrl ? (
                  <img
                    src={photoPreviewUrl}
                    alt={profile?.fullName || 'Profile photo'}
                    className="rounded-circle object-fit-cover"
                    style={{ width: 82, height: 82, border: '2px solid var(--pf-gold)' }}
                  />
                ) : (
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center fw-bold"
                    style={{
                      width: 82,
                      height: 82,
                      background: '#0f1012',
                      color: '#e2b84e',
                      fontSize: '1.45rem',
                      border: '2px solid var(--pf-gold)',
                    }}
                  >
                    {initials}
                  </div>
                )}
                <button
                  type="button"
                  className="btn btn-sm rounded-circle position-absolute bottom-0 end-0 d-flex align-items-center justify-content-center"
                  style={{
                    width: 28,
                    height: 28,
                    background: 'var(--pf-gold)',
                    color: '#0c0d0e',
                    border: '2px solid var(--pf-surface)',
                    padding: 0,
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  disabled={photoBusy}
                  aria-label="Upload profile photo"
                  title="Upload profile photo"
                >
                  <i className={`bi ${photoBusy ? 'bi-hourglass-split' : 'bi-camera-fill'}`} style={{ fontSize: '0.72rem' }} />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="d-none"
                  onChange={handlePhotoSelect}
                />
              </div>

              <div className="min-width-0">
                <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                  <h5 className="fw-bold mb-0">{displayProfile?.fullName || '—'}</h5>
                  <span className="pf-pill-gold">{resolveRoleLabel(displayRole)}</span>
                  <span className={displayProfile?.emailVerified ? 'pf-pill-muted' : 'pf-pill-danger'}>
                    <i className={`bi ${displayProfile?.emailVerified ? 'bi-patch-check-fill' : 'bi-exclamation-circle'} me-1`} />
                    {displayProfile?.emailVerified ? 'Verified' : 'Unverified'}
                  </span>
                </div>
                <div className="small text-truncate" style={{ color: 'var(--pf-text-muted)' }}>
                  {displayProfile?.username ? `@${displayProfile.username} · ` : ''}
                  {displayProfile?.designation || resolveRoleLabel(displayRole)}
                </div>
                <div className="d-flex flex-wrap gap-3 mt-2" style={{ fontSize: '0.74rem', color: 'var(--pf-text-muted)' }}>
                  <span>
                    <i className="bi bi-envelope me-1" style={{ color: 'var(--pf-gold-text)' }} />
                    <strong style={{ color: 'var(--pf-text)' }}>{displayProfile?.email || '—'}</strong>
                  </span>
                  <span>
                    <i className="bi bi-calendar3 me-1" style={{ color: 'var(--pf-gold-text)' }} />
                    Joined: <strong style={{ color: 'var(--pf-text)' }}>{displayProfile?.createdAt ? formatDate(displayProfile.createdAt) : '—'}</strong>
                  </span>
                  <span>
                    <i className="bi bi-geo-alt me-1" style={{ color: 'var(--pf-gold-text)' }} />
                    <strong style={{ color: 'var(--pf-text)' }}>{displayAddress || 'Address not added'}</strong>
                  </span>
                  <span>
                    <i className="bi bi-cloud-check me-1" />
                    Storage: <strong>{displayProfile?.storageProvider === 'S3' ? 'AWS S3' : 'Local Storage'}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="d-flex flex-wrap gap-2">
              <button
                type="button"
                className="btn pf-btn-primary btn-sm px-3"
                onClick={() => fileInputRef.current?.click()}
                disabled={photoBusy}
              >
                <i className="bi bi-upload me-1" /> {photoBusy ? 'Uploading...' : 'Change Photo'}
              </button>
              {profile?.hasStoredPhoto && (
                <button
                  type="button"
                  className="btn pf-btn-ghost btn-sm px-3"
                  onClick={handleRemovePhoto}
                  disabled={photoBusy}
                >
                  Remove
                </button>
              )}
            </div>
          </div>

          {highlights.length > 0 && (
            <div className="row g-2 mt-3 pt-3 border-top" style={{ borderColor: 'var(--pf-border)' }}>
              {highlights.map((h) => (
                <div key={h.label} className="col-6 col-md-3">
                  <div
                    className="p-2 px-3 rounded-3 d-flex align-items-center gap-2 h-100"
                    style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}
                  >
                    <i className={`bi ${h.icon}`} style={{ color: 'var(--pf-gold-text)', fontSize: '1rem' }} />
                    <div className="min-width-0">
                      <div className="fw-bold pf-tabular text-truncate" style={{ fontSize: '0.88rem' }}>{h.value}</div>
                      <div className="text-truncate" style={{ fontSize: '0.66rem', color: 'var(--pf-text-muted)' }}>{h.label}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="pf-section-tabs" role="tablist" aria-label="Profile and account settings sections">
        {SECTION_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={`pf-section-tab ${tab === t.key ? 'active' : ''}`}
            onClick={() => {
              setError('');
              setNotice('');
              setTab(t.key);
            }}
          >
            <i className={`bi ${t.icon}`} />
            {t.label}
          </button>
        ))}
      </div>

      {/* Profile & Edit Form Tab */}
      {tab === 'profile' && (
        <div className="row g-3">
          <div className="col-lg-8">
            <div className="pf-card p-3 p-md-4 h-100">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <div>
                  <h6 className="fw-bold mb-0">Edit Personal Information</h6>
                  <div className="small" style={{ color: 'var(--pf-text-muted)', fontSize: '0.73rem' }}>
                    You can update only your own permitted fields. Role, email, and verification status are server-protected.
                  </div>
                </div>
              </div>

              <form onSubmit={handleSaveProfile}>
                <div className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label small fw-medium" htmlFor="pf-full-name">Full Name *</label>
                    <input
                      id="pf-full-name"
                      className="form-control form-control-sm"
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-medium" htmlFor="pf-username">Username</label>
                    <div className="input-group input-group-sm">
                      <span className="input-group-text">@</span>
                      <input
                        id="pf-username"
                        className="form-control form-control-sm"
                        placeholder="your.handle"
                        value={form.username}
                        onChange={(e) => setForm({ ...form, username: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-medium" htmlFor="pf-email">Email Address (Read-only)</label>
                    <input id="pf-email" className="form-control form-control-sm" value={profile?.email || ''} disabled />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-medium" htmlFor="pf-phone">Phone Number</label>
                    <input
                      id="pf-phone"
                      className="form-control form-control-sm"
                      placeholder="+91 98765 43210"
                      value={form.phoneNumber}
                      onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-medium" htmlFor="pf-designation">Designation</label>
                    <input
                      id="pf-designation"
                      className="form-control form-control-sm"
                      placeholder={isClient ? 'Founder, Product Lead...' : 'Senior Engineer, PM...'}
                      value={form.designation}
                      onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    />
                  </div>
                  {isClient ? (
                    <div className="col-md-6">
                      <label className="form-label small fw-medium" htmlFor="pf-company">Company Name</label>
                      <input
                        id="pf-company"
                        className="form-control form-control-sm"
                        value={form.companyName}
                        onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                      />
                    </div>
                  ) : (
                    <div className="col-md-6">
                      <label className="form-label small fw-medium" htmlFor="pf-department">Department</label>
                      <input
                        id="pf-department"
                        className="form-control form-control-sm"
                        value={form.department}
                        onChange={(e) => setForm({ ...form, department: e.target.value })}
                      />
                    </div>
                  )}
                  <div className="col-md-6">
                    <label className="form-label small fw-medium" htmlFor="pf-country">Country</label>
                    <input
                      id="pf-country"
                      className="form-control form-control-sm"
                      value={form.country}
                      onChange={(e) => setForm({ ...form, country: e.target.value })}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-medium" htmlFor="pf-theme">Theme Preference</label>
                    <select
                      id="pf-theme"
                      className="form-select form-select-sm"
                      value={form.themePreference}
                      onChange={(e) => setForm({ ...form, themePreference: e.target.value })}
                    >
                      <option value="light">Light Mode</option>
                      <option value="dark">Dark Mode</option>
                    </select>
                  </div>
                  <div className="col-12">
                    <label className="form-label small fw-medium" htmlFor="pf-address">Address</label>
                    <input
                      id="pf-address"
                      className="form-control form-control-sm"
                      placeholder="Street, City, State, Postal Code"
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label small fw-medium" htmlFor="pf-bio">Bio</label>
                    <textarea
                      id="pf-bio"
                      className="form-control form-control-sm"
                      rows={3}
                      maxLength={1000}
                      placeholder="Write a brief overview of your background, responsibilities, or goals..."
                      value={form.bio}
                      onChange={(e) => setForm({ ...form, bio: e.target.value })}
                    />
                    <div className="text-end mt-1" style={{ fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>
                      {(form.bio || '').length}/1000
                    </div>
                  </div>
                </div>
                <div className="d-flex justify-content-end mt-2">
                  <button type="submit" className="btn pf-btn-primary btn-sm px-4" disabled={saving}>
                    <i className="bi bi-check2-circle me-1" />
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>

          <div className="col-lg-4 d-flex flex-column gap-3">
            {/* Read-only Account Summary */}
            <div className="pf-card p-3 p-md-4">
              <h6 className="fw-bold mb-3">Account Details (Read-only)</h6>
              <div className="d-flex flex-column gap-2" style={{ fontSize: '0.79rem' }}>
                <div className="d-flex justify-content-between gap-2">
                  <span style={{ color: 'var(--pf-text-muted)' }}>Name</span>
                  <strong className="text-end">{displayProfile?.fullName || '—'}</strong>
                </div>
                <div className="d-flex justify-content-between gap-2">
                  <span style={{ color: 'var(--pf-text-muted)' }}>Email Address</span>
                  <strong className="text-truncate text-end">{displayProfile?.email || '—'}</strong>
                </div>
                <div className="d-flex justify-content-between gap-2">
                  <span style={{ color: 'var(--pf-text-muted)' }}>Join Date</span>
                  <strong className="pf-tabular text-end">{displayProfile?.createdAt ? formatDate(displayProfile.createdAt) : '—'}</strong>
                </div>
                <div className="d-flex justify-content-between gap-2">
                  <span style={{ color: 'var(--pf-text-muted)' }}>Address</span>
                  <strong className="text-end">{displayAddress || 'Not added'}</strong>
                </div>
                <div className="d-flex justify-content-between gap-2 pt-2 border-top" style={{ borderColor: 'var(--pf-border)' }}>
                  <span style={{ color: 'var(--pf-text-muted)' }}>Role</span>
                  <span className="pf-pill-gold">{resolveRoleLabel(displayRole)}</span>
                </div>
                <div className="d-flex justify-content-between gap-2">
                  <span style={{ color: 'var(--pf-text-muted)' }}>Auth Provider</span>
                  <strong>{displayProfile?.authProvider || '—'}</strong>
                </div>
                <div className="d-flex justify-content-between gap-2">
                  <span style={{ color: 'var(--pf-text-muted)' }}>Email Verified</span>
                  <strong>{displayProfile?.emailVerified ? 'Yes' : 'No'}</strong>
                </div>
                <div className="d-flex justify-content-between gap-2">
                  <span style={{ color: 'var(--pf-text-muted)' }}>Status</span>
                  <StatusBadge value={displayProfile?.active === false ? 'DISABLED' : 'ACTIVE'} />
                </div>
              </div>
              <p className="mt-3 mb-0" style={{ fontSize: '0.7rem', color: 'var(--pf-text-muted)' }}>
                Role assignments and email verification are strictly controlled by backend authorization.
              </p>
            </div>

            {/* Role-specific Organization Details (shown for CEO, PM, Employee ONLY — hidden for Client) */}
            {!isClient && (
              <div className="pf-card p-3 p-md-4">
                <h6 className="fw-bold mb-3">Organization Details</h6>
                {profile?.organizationDetails ? (
                  <div className="d-flex flex-column gap-2" style={{ fontSize: '0.79rem' }}>
                    <div>
                      <div className="fw-bold">{profile.organizationDetails.name}</div>
                      <div style={{ fontSize: '0.71rem', color: 'var(--pf-text-muted)' }}>
                        {profile.organizationDetails.organizationType || 'Organization'} ·{' '}
                        <StatusBadge value={profile.organizationDetails.verificationStatus} />
                      </div>
                    </div>
                    <div className="d-flex justify-content-between gap-2 pt-2 border-top" style={{ borderColor: 'var(--pf-border)' }}>
                      <span style={{ color: 'var(--pf-text-muted)' }}>My Org Role</span>
                      <strong>{String(profile.organizationDetails.myRole || '').replace(/_/g, ' ')}</strong>
                    </div>
                    {profile.organizationDetails.officialEmail && (
                      <div className="d-flex justify-content-between gap-2">
                        <span style={{ color: 'var(--pf-text-muted)' }}>Official Email</span>
                        <strong className="text-truncate">{profile.organizationDetails.officialEmail}</strong>
                      </div>
                    )}
                    {profile.organizationDetails.phoneNumber && (
                      <div className="d-flex justify-content-between gap-2">
                        <span style={{ color: 'var(--pf-text-muted)' }}>Phone</span>
                        <strong>{profile.organizationDetails.phoneNumber}</strong>
                      </div>
                    )}
                    {(profile.organizationDetails.city || profile.organizationDetails.country) && (
                      <div className="d-flex justify-content-between gap-2">
                        <span style={{ color: 'var(--pf-text-muted)' }}>Location</span>
                        <strong className="text-end">
                          {[profile.organizationDetails.city, profile.organizationDetails.state, profile.organizationDetails.country]
                            .filter(Boolean)
                            .join(', ')}
                        </strong>
                      </div>
                    )}
                    {profile.organizationDetails.website && (
                      <div className="d-flex justify-content-between gap-2">
                        <span style={{ color: 'var(--pf-text-muted)' }}>Website</span>
                        <a
                          href={profile.organizationDetails.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-truncate"
                          style={{ color: 'var(--pf-gold-text)' }}
                        >
                          {profile.organizationDetails.website}
                        </a>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>
                    You are not currently linked to an active organization.
                  </p>
                )}
              </div>
            )}

            {/* Client-specific Account Approval Card */}
            {isClient && (
              <div className="pf-card p-3 p-md-4">
                <h6 className="fw-bold mb-2">Client Account Status</h6>
                <div className="d-flex justify-content-between align-items-center mb-2 small">
                  <span style={{ color: 'var(--pf-text-muted)' }}>Super Admin Approval</span>
                  <StatusBadge value={profile?.roleSummary?.approvalStatus || 'PENDING'} />
                </div>
                <p className="small mb-0" style={{ color: 'var(--pf-text-muted)', fontSize: '0.73rem' }}>
                  Your profile is managed independently as a client account. Internal organization administration details are not exposed here.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'security' && (
        <ProfileSecurityTab
          profile={profile}
          onChangePassword={handleChangePassword}
          onResendVerification={profileApi.resendVerification}
          busy={secBusy}
        />
      )}

      {tab === 'sessions' && (
        <ProfileSessionsTab
          sessions={sessions}
          onRevoke={handleRevokeSession}
          onRevokeOthers={handleRevokeOthers}
          busy={secBusy}
        />
      )}

      {tab === 'history' && <ProfileLoginHistoryTab history={history} />}
    </div>
  );
}
