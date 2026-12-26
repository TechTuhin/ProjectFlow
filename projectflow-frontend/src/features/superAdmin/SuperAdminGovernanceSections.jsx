import React, { useEffect, useMemo, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip } from 'recharts';
import { EmptyState, PriorityBadge, StatusBadge } from '../../components/UiBits';
import SuperAdminMemberProfileModal from './SuperAdminMemberProfileModal';
import { formatDate, formatDateTime } from '../../utils/formatters';

function exportCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function SuperAdminUsersSection({ users, onToggleUser, onDeleteUser }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalMember, setModalMember] = useState(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!confirmDeleteUser || !onDeleteUser) return;
    setDeleting(true);
    try {
      await onDeleteUser(confirmDeleteUser);
      setConfirmDeleteUser(null);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (users || []).filter((u) => {
      const matchQ = !q || u.fullName?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q) || u.role?.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'ALL' || (statusFilter === 'ACTIVE' ? u.active : !u.active);
      return matchQ && matchStatus;
    });
  }, [users, search, statusFilter]);

  return (
    <div className="pf-card p-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h6 className="fw-bold mb-0">Platform Users ({filtered.length})</h6>
        <div className="d-flex gap-2">
          <input
            type="search"
            className="form-control form-control-sm"
            style={{ width: 200 }}
            placeholder="Search name, email, role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select className="form-select form-select-sm" style={{ width: 130 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="DISABLED">Suspended</option>
          </select>
        </div>
      </div>

      {confirmDeleteUser && (
        <div
          className="d-flex flex-wrap justify-content-between align-items-center gap-2 p-2 px-3 mb-3 rounded-3 small"
          style={{ background: 'rgba(220, 38, 38, 0.08)', border: '1px solid rgba(220, 38, 38, 0.25)' }}
          role="alert"
        >
          <span>
            Permanently delete <strong>{confirmDeleteUser.fullName}</strong> (<code>{confirmDeleteUser.email}</code>) from ProjectFlow? This removes their registration, memberships, and active sessions.
          </span>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn pf-btn-ghost btn-sm px-2"
              disabled={deleting}
              onClick={() => setConfirmDeleteUser(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm px-3"
              disabled={deleting}
              onClick={handleConfirmDelete}
            >
              {deleting ? 'Deleting...' : 'Confirm Delete'}
            </button>
          </div>
        </div>
      )}

      <div className="table-responsive">
        <table className="table table-hover align-middle small mb-0">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th className="text-end">Actions</th></tr></thead>
          <tbody>
            {filtered.map((u) => (
              <tr
                key={u.id}
                style={{ cursor: 'pointer' }}
                onClick={() => setModalMember({ userId: u.id, fullName: u.fullName, role: u.role })}
              >
                <td className="fw-semibold">{u.fullName}</td>
                <td className="text-muted">{u.email}</td>
                <td><span className="pf-pill-muted">{String(u.role || '').replace(/_/g, ' ')}</span></td>
                <td>
                  <span className={u.active ? 'pf-pill-gold' : 'pf-pill-danger'}>
                    {u.active ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                </td>
                <td className="text-end text-nowrap">
                  <button
                    type="button"
                    className="btn pf-btn-ghost btn-sm py-1 px-2 me-1"
                    style={{ fontSize: '0.72rem' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setModalMember({ userId: u.id, fullName: u.fullName, role: u.role });
                    }}
                  >
                    Profile
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm py-1 px-2 ${u.active ? 'pf-btn-ghost' : 'pf-btn-primary'}`}
                    style={{ fontSize: '0.72rem' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleUser(u);
                    }}
                  >
                    {u.active ? 'Suspend' : 'Reactivate'}
                  </button>
                  {onDeleteUser && u.role !== 'SUPER_ADMIN' && (
                    <button
                      type="button"
                      className="btn pf-btn-ghost btn-sm py-1 px-2 ms-1 text-danger"
                      style={{ fontSize: '0.72rem' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteUser(u);
                      }}
                    >
                      <i className="bi bi-trash3 me-1" /> Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={5} className="text-center py-4 text-muted">No users found.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {modalMember && (
        <SuperAdminMemberProfileModal
          member={modalMember}
          orgName={null}
          onClose={() => setModalMember(null)}
        />
      )}
    </div>
  );
}

export function SuperAdminOrgRequestsSection({ requests, onApprove, onReject }) {
  const [notes, setNotes] = useState({});

  return (
    <div className="pf-card p-3">
      <div className="mb-3">
        <h6 className="fw-bold mb-0">Organization Requests ({(requests || []).length})</h6>
        <p className="small text-muted mb-0">Approve or reject pending or suspended organizations. Approval never grants Super Admin privileges.</p>
      </div>
      {(requests || []).length === 0 ? (
        <EmptyState icon="bi-patch-check" title="No pending organization requests" description="All registered organizations are currently reviewed and active." />
      ) : (
        <div className="table-responsive">
          <table className="table table-hover align-middle small mb-0">
            <thead><tr><th>Organization</th><th>Applicant</th><th>Contact Email</th><th>Submitted</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div className="fw-semibold">{r.name}</div>
                    <div className="text-muted" style={{ fontSize: '0.68rem' }}>{r.organizationType || '—'}</div>
                  </td>
                  <td>{r.applicantName || '—'}</td>
                  <td className="text-muted">{r.officialEmail || r.applicantEmail}</td>
                  <td className="text-muted text-nowrap">{r.createdAt ? formatDate(r.createdAt) : '—'}</td>
                  <td><StatusBadge value={r.verificationStatus} /></td>
                  <td style={{ minWidth: 260 }}>
                    <div className="d-flex gap-1 align-items-center">
                      <input
                        className="form-control form-control-sm"
                        style={{ width: 120 }}
                        placeholder="Admin note"
                        value={notes[r.id] || ''}
                        onChange={(e) => setNotes((p) => ({ ...p, [r.id]: e.target.value }))}
                      />
                      <button type="button" className="btn pf-btn-primary btn-sm" onClick={() => onApprove(r.id, notes[r.id] || '')}>
                        Approve
                      </button>
                      <button type="button" className="btn pf-btn-ghost btn-sm text-danger" onClick={() => onReject(r.id, notes[r.id] || '')}>
                        Reject
                      </button>
                    </div>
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

export function SuperAdminProjectsSection({ projects }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (projects || []).filter((p) => {
      const matchQ = !q || p.name?.toLowerCase().includes(q) || p.organizationName?.toLowerCase().includes(q) || p.code?.toLowerCase().includes(q);
      const matchS = statusFilter === 'ALL' || p.status === statusFilter;
      return matchQ && matchS;
    });
  }, [projects, search, statusFilter]);

  return (
    <div className="pf-card p-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h6 className="fw-bold mb-0">Platform Projects Overview ({filtered.length})</h6>
          <p className="small text-muted mb-0">Metadata overview only — confidential project files and private messages remain isolated.</p>
        </div>
        <div className="d-flex gap-2">
          <input type="search" className="form-control form-control-sm" style={{ width: 200 }} placeholder="Search project or org..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="form-select form-select-sm" style={{ width: 140 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All Statuses</option>
            <option value="PLANNING">Planning</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
            <option value="ON_HOLD">On Hold</option>
          </select>
        </div>
      </div>
      <div className="table-responsive">
        <table className="table table-hover align-middle small mb-0">
          <thead><tr><th>Project</th><th>Owner Org</th><th>Partner Org</th><th>Project Manager</th><th>Status</th><th>Priority</th><th>Created</th></tr></thead>
          <tbody>
            {filtered.map((p) => (
              <tr key={p.id}>
                <td>
                  <div className="fw-semibold">{p.name}</div>
                  <div className="text-muted" style={{ fontSize: '0.68rem' }}>{p.code}</div>
                </td>
                <td>{p.organizationName}</td>
                <td className="text-muted">{p.partnerOrClient}</td>
                <td className="text-muted">{p.projectManagerName || 'Unassigned'}</td>
                <td><StatusBadge value={p.status} /></td>
                <td><PriorityBadge value={p.priority} /></td>
                <td className="text-muted text-nowrap">{p.createdAt ? formatDate(p.createdAt) : '—'}</td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={7} className="text-center py-4 text-muted">No projects found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SuperAdminAnalyticsReportsSection({ analytics, orgs, users, projects, mode = 'analytics' }) {
  const monthly = analytics?.monthlyGrowth || [];
  return (
    <div className="d-flex flex-column gap-3">
      {mode === 'analytics' && (
        <div className="row g-3">
          <div className="col-lg-6">
            <div className="pf-card p-3">
              <h6 className="fw-bold mb-2">Organization &amp; User Growth (6 Months)</h6>
              <div style={{ width: '100%', height: 240 }}>
                <ResponsiveContainer>
                  <LineChart data={monthly}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--pf-border)" />
                    <XAxis dataKey="month" tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Line type="monotone" dataKey="organizations" name="Organizations" stroke="#0f1012" strokeWidth={2.2} />
                    <Line type="monotone" dataKey="users" name="Users" stroke="#c99a2e" strokeWidth={2.2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
          <div className="col-lg-6">
            <div className="pf-card p-3">
              <h6 className="fw-bold mb-2">Monthly Project Creation</h6>
              <div style={{ width: '100%', height: 240 }}>
                <ResponsiveContainer>
                  <BarChart data={monthly} barSize={28}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--pf-border)" />
                    <XAxis dataKey="month" tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Bar dataKey="projects" name="Projects" fill="#c99a2e" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="pf-card p-3">
        <h6 className="fw-bold mb-1">Platform CSV Report Exports</h6>
        <p className="small text-muted mb-3">Download factual snapshots generated from live platform records.</p>
        <div className="d-flex flex-wrap gap-2">
          <button
            type="button"
            className="btn pf-btn-primary btn-sm"
            onClick={() =>
              exportCsv(
                'projectflow-organizations.csv',
                ['ID', 'Name', 'CEO', 'Members', 'Projects', 'Status', 'Created'],
                (orgs || []).map((o) => [o.id, o.name, o.ceoName || '', o.memberCount, o.projectCount, o.active ? o.verificationStatus || 'ACTIVE' : 'SUSPENDED', o.createdAt || ''])
              )
            }
          >
            <i className="bi bi-download me-1" /> Organizations CSV
          </button>
          <button
            type="button"
            className="btn pf-btn-ghost btn-sm"
            onClick={() =>
              exportCsv(
                'projectflow-users.csv',
                ['ID', 'Full Name', 'Email', 'Role', 'Active'],
                (users || []).map((u) => [u.id, u.fullName, u.email, u.role, u.active])
              )
            }
          >
            <i className="bi bi-download me-1" /> Users CSV
          </button>
          <button
            type="button"
            className="btn pf-btn-ghost btn-sm"
            onClick={() =>
              exportCsv(
                'projectflow-projects.csv',
                ['ID', 'Name', 'Code', 'Organization', 'Partner/Client', 'PM', 'Status', 'Progress'],
                (projects || []).map((p) => [p.id, p.name, p.code, p.organizationName, p.partnerOrClient, p.projectManagerName || '', p.status, p.progressPercent])
              )
            }
          >
            <i className="bi bi-download me-1" /> Projects CSV
          </button>
        </div>
      </div>
    </div>
  );
}

export function SuperAdminAuditLogsSection({ logs, onClearLogs }) {
  const [search, setSearch] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs || [];
    return (logs || []).filter(
      (l) =>
        l.action?.toLowerCase().includes(q) ||
        l.userEmail?.toLowerCase().includes(q) ||
        l.entityType?.toLowerCase().includes(q) ||
        l.details?.toLowerCase().includes(q)
    );
  }, [logs, search]);

  const handleConfirmClear = async () => {
    setClearing(true);
    try {
      await onClearLogs?.();
      setConfirmClear(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="pf-card p-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h6 className="fw-bold mb-0">Global Audit Logs ({filtered.length})</h6>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <input
            type="search"
            className="form-control form-control-sm"
            style={{ width: 220 }}
            placeholder="Search actor, action, details..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {onClearLogs && !confirmClear && (
            <button
              type="button"
              className="btn pf-btn-ghost btn-sm text-danger px-3"
              onClick={() => setConfirmClear(true)}
            >
              <i className="bi bi-trash3 me-1" /> Clear Logs
            </button>
          )}
        </div>
      </div>

      {confirmClear && (
        <div
          className="d-flex flex-wrap justify-content-between align-items-center gap-2 p-2 px-3 mb-3 rounded-3 small"
          style={{ background: 'rgba(220, 38, 38, 0.08)', border: '1px solid rgba(220, 38, 38, 0.25)' }}
          role="alert"
        >
          <span>
            Clear all existing audit log entries? A single <strong>ADMIN_AUDIT_LOGS_CLEARED</strong> entry will remain for accountability.
          </span>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn pf-btn-ghost btn-sm px-2"
              disabled={clearing}
              onClick={() => setConfirmClear(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm px-3"
              disabled={clearing}
              onClick={handleConfirmClear}
            >
              {clearing ? 'Clearing...' : 'Confirm Clear'}
            </button>
          </div>
        </div>
      )}
      <div className="table-responsive">
        <table className="table table-hover align-middle small mb-0">
          <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
          <tbody>
            {filtered.map((l) => (
              <tr key={l.id}>
                <td className="text-nowrap text-muted">{formatDateTime(l.createdAt)}</td>
                <td className="fw-medium">{l.userEmail || 'System'}</td>
                <td><span className="pf-pill-gold">{String(l.action || '').replace(/_/g, ' ')}</span></td>
                <td><span className="pf-pill-muted">{l.entityType}</span></td>
                <td className="text-muted">{l.details}</td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={5} className="text-center py-4 text-muted">No audit events found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SuperAdminClientApprovalsSection({ approvals, onApprove, onReject }) {
  const [notes, setNotes] = useState({});
  return (
    <div className="pf-card p-3">
      <div className="mb-3">
        <h6 className="fw-bold mb-0">Client Access Approvals ({(approvals || []).length})</h6>
        <p className="small text-muted mb-0">First-time Super Admin approval required before self-registered clients can connect with organizations.</p>
      </div>
      {(approvals || []).length === 0 ? (
        <EmptyState icon="bi-person-check" title="No client approval records" description="Newly registered Client Portal accounts will appear here for approval." />
      ) : (
        <div className="table-responsive">
          <table className="table table-hover align-middle small mb-0">
            <thead><tr><th>Client</th><th>Company</th><th>Country</th><th>Connected Orgs</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {approvals.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="fw-semibold">{c.fullName}</div>
                    <div className="text-muted" style={{ fontSize: '0.7rem' }}>{c.email}</div>
                  </td>
                  <td className="text-muted">{c.companyName || '—'}</td>
                  <td className="text-muted">{c.country || '—'}</td>
                  <td className="pf-tabular">{c.connectedOrgCount ?? 0}</td>
                  <td><StatusBadge value={c.approvalStatus} /></td>
                  <td style={{ minWidth: 250 }}>
                    <div className="d-flex gap-1 align-items-center">
                      <input
                        className="form-control form-control-sm"
                        style={{ width: 115 }}
                        placeholder="Note"
                        value={notes[c.id] || ''}
                        onChange={(e) => setNotes((p) => ({ ...p, [c.id]: e.target.value }))}
                      />
                      {c.approvalStatus !== 'APPROVED' && (
                        <button type="button" className="btn pf-btn-primary btn-sm" onClick={() => onApprove(c.id, notes[c.id] || '')}>
                          Approve
                        </button>
                      )}
                      {c.approvalStatus !== 'REJECTED' && (
                        <button type="button" className="btn pf-btn-ghost btn-sm text-danger" onClick={() => onReject(c.id, notes[c.id] || '')}>
                          Reject
                        </button>
                      )}
                    </div>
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

export function SuperAdminSettingsSection({ settings, onSave }) {
  const [form, setForm] = useState({
    maintenanceMode: Boolean(settings?.maintenanceMode),
    allowPublicRegistration: settings?.allowPublicRegistration !== false,
    requireEmailVerification: settings?.requireEmailVerification !== false,
    platformSupportEmail: settings?.platformSupportEmail || '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setForm({
      maintenanceMode: Boolean(settings.maintenanceMode),
      allowPublicRegistration: settings.allowPublicRegistration !== false,
      requireEmailVerification: settings.requireEmailVerification !== false,
      platformSupportEmail: settings.platformSupportEmail || '',
    });
  }, [settings]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(form);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="row g-3">
      <div className="col-lg-7">
        <form className="pf-card p-3" onSubmit={handleSubmit}>
          <h6 className="fw-bold mb-1">Platform Configuration</h6>
          <p className="small text-muted mb-3">All changes are recorded in the global audit log.</p>

          {form.maintenanceMode && (
            <div
              className="p-2 px-3 rounded-3 small mb-3"
              style={{ background: 'rgba(201,154,46,0.12)', border: '1px solid rgba(201,154,46,0.4)' }}
            >
              <i className="bi bi-exclamation-triangle me-1" style={{ color: 'var(--pf-gold-text)' }} />
              <strong>Maintenance Mode enabled:</strong> Only Super Admin accounts can access ProjectFlow; all other users see the maintenance screen (HTTP 503).
            </div>
          )}

          <div className="form-check form-switch mb-2">
            <input id="ss-maint" type="checkbox" className="form-check-input" checked={form.maintenanceMode} onChange={(e) => setForm((f) => ({ ...f, maintenanceMode: e.target.checked }))} />
            <label htmlFor="ss-maint" className="form-check-label small fw-medium">Maintenance Mode</label>
          </div>
          <div className="form-check form-switch mb-2">
            <input id="ss-reg" type="checkbox" className="form-check-input" checked={form.allowPublicRegistration} onChange={(e) => setForm((f) => ({ ...f, allowPublicRegistration: e.target.checked }))} />
            <label htmlFor="ss-reg" className="form-check-label small fw-medium">Allow Public Registrations</label>
          </div>
          <div className="form-check form-switch mb-3">
            <input id="ss-ver" type="checkbox" className="form-check-input" checked={form.requireEmailVerification} onChange={(e) => setForm((f) => ({ ...f, requireEmailVerification: e.target.checked }))} />
            <label htmlFor="ss-ver" className="form-check-label small fw-medium">Require Email Verification</label>
          </div>

          <div className="mb-3">
            <label htmlFor="ss-email" className="form-label small fw-medium">Platform Support Email</label>
            <input id="ss-email" type="email" className="form-control form-control-sm" value={form.platformSupportEmail} onChange={(e) => setForm((f) => ({ ...f, platformSupportEmail: e.target.value }))} />
          </div>

          <button type="submit" className="btn pf-btn-primary btn-sm px-4" disabled={saving}>
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </form>
      </div>

      <div className="col-lg-5">
        <div className="pf-card p-3">
          <h6 className="fw-bold mb-1">Integration Status</h6>
          <p className="small text-muted mb-3">Read-only status — API keys and secrets are never exposed.</p>
          <div className="d-flex flex-column gap-2 small">
            <div className="d-flex justify-content-between align-items-center p-2 rounded-2" style={{ background: 'var(--pf-surface-muted)' }}>
              <span>Email Provider ({settings?.emailProvider || 'log'})</span>
              <StatusBadge value={settings?.emailConfigured ? 'ACTIVE' : 'PENDING'} />
            </div>
            <div className="d-flex justify-content-between align-items-center p-2 rounded-2" style={{ background: 'var(--pf-surface-muted)' }}>
              <span>Google OAuth 2.0</span>
              <StatusBadge value={settings?.googleOAuthEnabled ? 'ACTIVE' : 'DISABLED'} />
            </div>
            <div className="d-flex justify-content-between align-items-center p-2 rounded-2" style={{ background: 'var(--pf-surface-muted)' }}>
              <span>File Storage ({settings?.storageProvider || 'LOCAL'})</span>
              <StatusBadge value="ACTIVE" />
            </div>
            <div className="d-flex justify-content-between align-items-center p-2 rounded-2" style={{ background: 'var(--pf-surface-muted)' }}>
              <span>AI Assistant</span>
              <StatusBadge value={settings?.aiConfigured ? 'ACTIVE' : 'DISABLED'} />
            </div>
            <div className="d-flex justify-content-between align-items-center p-2 rounded-2" style={{ background: 'var(--pf-surface-muted)' }}>
              <span>Rate Limiting</span>
              <StatusBadge value={settings?.rateLimitEnabled ? 'ACTIVE' : 'DISABLED'} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
