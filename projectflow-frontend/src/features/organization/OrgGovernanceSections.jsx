import React, { useMemo, useState } from 'react';
import { EmptyState } from '../../components/UiBits';
import { formatDateTime } from '../../utils/formatters';
import PermissionGate from './PermissionGate';

export function AnnouncementsSection({ announcements, permissions, onCreate, onArchive }) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [audience, setAudience] = useState('ALL');

  return (
    <div className="row g-3">
      <PermissionGate permission="announcement.manage" permissions={permissions}>
        <div className="col-lg-4">
          <div className="pf-card p-3">
            <h6 className="fw-bold mb-3">Publish Announcement</h6>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onCreate({ title: title.trim(), content: content.trim(), audience }).then(() => {
                  setTitle('');
                  setContent('');
                  setAudience('ALL');
                });
              }}
            >
              <input required className="form-control form-control-sm mb-2" placeholder="Headline" value={title} onChange={(e) => setTitle(e.target.value)} />
              <select className="form-select form-select-sm mb-2" value={audience} onChange={(e) => setAudience(e.target.value)}>
                <option value="ALL">Entire Organization</option>
                <option value="DEPARTMENT">Department Scope</option>
                <option value="TEAM">Team Scope</option>
              </select>
              <textarea required className="form-control form-control-sm mb-3" rows={4} placeholder="Write announcement..." value={content} onChange={(e) => setContent(e.target.value)} />
              <button type="submit" className="btn pf-btn-primary btn-sm">Publish</button>
            </form>
          </div>
        </div>
      </PermissionGate>
      <div className={permissions.includes('announcement.manage') ? 'col-lg-8' : 'col-12'}>
        <div className="pf-card p-3">
          <h6 className="fw-bold mb-3">Organization Announcements ({announcements.length})</h6>
          {announcements.length === 0 ? (
            <EmptyState icon="bi-megaphone" title="No announcements published" description="Share updates, milestones, or policies with your organization." />
          ) : (
            <div className="d-flex flex-column gap-3">
              {announcements.map((a) => (
                <div key={a.id} className="p-3 rounded-3" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                    <div>
                      <div className="fw-bold">{a.title}</div>
                      <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                        {a.authorName} · {formatDateTime(a.publishedAt)} · <span className="fw-semibold">{a.audience}</span>
                      </div>
                    </div>
                    <PermissionGate permission="announcement.manage" permissions={permissions}>
                      <button type="button" className="btn btn-link btn-sm text-danger p-0" onClick={() => onArchive(a.id)}>Archive</button>
                    </PermissionGate>
                  </div>
                  <p className="small mb-0 mt-2" style={{ whiteSpace: 'pre-wrap' }}>{a.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ReportsSection({ summary, isExecutive, permissions }) {
  const perf = summary?.projectPerformance || [];

  const handleExportCsv = () => {
    const header = ['Project', 'Code', 'Status', 'Deadline', 'Progress%', 'Done Tasks', 'Total Tasks'];
    const rows = perf.map((p) => [
      `"${(p.name || '').replace(/"/g, '""')}"`,
      p.code || '',
      p.status || '',
      p.deadline || '',
      p.progressPercent ?? 0,
      p.doneTasks ?? 0,
      p.totalTasks ?? 0,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `projectflow-report-${isExecutive ? 'executive' : 'org'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="pf-card p-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h6 className="fw-bold mb-0">{isExecutive ? 'Executive Portfolio Report' : 'Operational Organization Report'}</h6>
          <p className="text-muted small mb-0">Live metrics aggregated from PostgreSQL for the active organization.</p>
        </div>
        <PermissionGate permission="report.organization.export" permissions={permissions}>
          <button type="button" className="btn pf-btn-primary btn-sm" disabled={perf.length === 0} onClick={handleExportCsv}>
            <i className="bi bi-download me-1" /> Export CSV
          </button>
        </PermissionGate>
      </div>

      <div className="row g-2 mb-3 small">
        <div className="col-6 col-md-3"><div className="p-2 px-3 rounded-3" style={{ background: 'var(--pf-surface-muted)' }}><div className="text-muted">Total Projects</div><div className="fw-bold fs-5">{summary?.totalProjects ?? 0}</div></div></div>
        <div className="col-6 col-md-3"><div className="p-2 px-3 rounded-3" style={{ background: 'var(--pf-surface-muted)' }}><div className="text-muted">Completed Tasks</div><div className="fw-bold fs-5">{summary?.completedTasks ?? 0}</div></div></div>
        <div className="col-6 col-md-3"><div className="p-2 px-3 rounded-3" style={{ background: 'var(--pf-surface-muted)' }}><div className="text-muted">Pending Tasks</div><div className="fw-bold fs-5">{summary?.pendingTasks ?? 0}</div></div></div>
        <div className="col-6 col-md-3"><div className="p-2 px-3 rounded-3" style={{ background: 'var(--pf-surface-muted)' }}><div className="text-muted">Active Clients</div><div className="fw-bold fs-5">{summary?.activeClients ?? 0}</div></div></div>
      </div>

      <div className="table-responsive">
        <table className="table table-sm align-middle small mb-0">
          <thead><tr><th>Project</th><th>Code</th><th>Status</th><th>Done / Total</th><th>Progress</th></tr></thead>
          <tbody>
            {perf.length === 0 ? (
              <tr><td colSpan={5} className="text-center text-muted py-3">No project data to report yet.</td></tr>
            ) : (
              perf.map((p) => (
                <tr key={p.projectId}>
                  <td className="fw-semibold">{p.name}</td>
                  <td className="text-muted">{p.code}</td>
                  <td>{p.status}</td>
                  <td>{p.doneTasks} / {p.totalTasks}</td>
                  <td>{p.progressPercent}%</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AuditLogsSection({ logs }) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(
    () =>
      (logs || []).filter((l) => {
        if (!query.trim()) return true;
        const q = query.toLowerCase();
        return (
          (l.action || '').toLowerCase().includes(q) ||
          (l.userEmail || '').toLowerCase().includes(q) ||
          (l.details || '').toLowerCase().includes(q) ||
          (l.entityType || '').toLowerCase().includes(q)
        );
      }),
    [logs, query]
  );

  return (
    <div className="pf-card p-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h6 className="fw-bold mb-0">Activity &amp; Security Audit Logs ({filtered.length})</h6>
          <p className="text-muted small mb-0">Immutable trail of membership, role, department, client, and workspace changes.</p>
        </div>
        <input className="form-control form-control-sm" style={{ width: 220 }} placeholder="Filter actor, action, entity..." value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="table-responsive">
        <table className="table table-sm table-hover align-middle small mb-0">
          <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={5} className="text-center text-muted py-3">No matching audit entries.</td></tr>
            ) : (
              filtered.map((l) => (
                <tr key={l.id}>
                  <td className="text-muted text-nowrap">{formatDateTime(l.createdAt)}</td>
                  <td>{l.userEmail || 'System'}</td>
                  <td><span className="badge bg-secondary bg-opacity-15 text-secondary">{l.action}</span></td>
                  <td>{l.entityType}</td>
                  <td className="text-muted">{l.details}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function OrgSettingsSection({ orgDetails, permissions, onSave }) {
  const canEdit = permissions.includes('organization.settings.manage');
  const [form, setForm] = useState({
    name: orgDetails?.name || '',
    description: orgDetails?.description || '',
    organizationType: orgDetails?.organizationType || '',
    phoneNumber: orgDetails?.phoneNumber || '',
    country: orgDetails?.country || '',
    state: orgDetails?.state || '',
    city: orgDetails?.city || '',
    businessAddress: orgDetails?.businessAddress || '',
    website: orgDetails?.website || '',
    logoUrl: orgDetails?.logoUrl || '',
    timezone: orgDetails?.timezone || 'UTC',
  });
  const [saving, setSaving] = useState(false);

  const update = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="pf-card p-4" style={{ maxWidth: 780 }}>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <div>
          <h6 className="fw-bold mb-0">Organization Settings</h6>
          <p className="text-muted small mb-0">
            {canEdit ? 'Manage workspace profile, business details, and timezone.' : 'Read-only view. Only Organization Admins can modify settings.'}
          </p>
        </div>
        {orgDetails?.verificationStatus && <span className="pf-pill-gold">{orgDetails.verificationStatus}</span>}
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await onSave(form);
          } finally {
            setSaving(false);
          }
        }}
      >
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label small fw-medium">Organization Name</label>
            <input required disabled={!canEdit} className="form-control form-control-sm" value={form.name} onChange={update('name')} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-medium">Organization Type</label>
            <input disabled={!canEdit} className="form-control form-control-sm" value={form.organizationType} onChange={update('organizationType')} />
          </div>
          <div className="col-12">
            <label className="form-label small fw-medium">Description</label>
            <textarea disabled={!canEdit} rows={2} className="form-control form-control-sm" value={form.description} onChange={update('description')} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-medium">Official Email (read-only)</label>
            <input disabled className="form-control form-control-sm" value={orgDetails?.officialEmail || '—'} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-medium">Phone Number</label>
            <input disabled={!canEdit} className="form-control form-control-sm" value={form.phoneNumber} onChange={update('phoneNumber')} />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-medium">Country</label>
            <input disabled={!canEdit} className="form-control form-control-sm" value={form.country} onChange={update('country')} />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-medium">State</label>
            <input disabled={!canEdit} className="form-control form-control-sm" value={form.state} onChange={update('state')} />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-medium">City</label>
            <input disabled={!canEdit} className="form-control form-control-sm" value={form.city} onChange={update('city')} />
          </div>
          <div className="col-12">
            <label className="form-label small fw-medium">Business Address</label>
            <input disabled={!canEdit} className="form-control form-control-sm" value={form.businessAddress} onChange={update('businessAddress')} />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-medium">Website</label>
            <input type="url" disabled={!canEdit} className="form-control form-control-sm" value={form.website} onChange={update('website')} />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-medium">Logo URL</label>
            <input type="url" disabled={!canEdit} className="form-control form-control-sm" value={form.logoUrl} onChange={update('logoUrl')} />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-medium">Timezone</label>
            <input disabled={!canEdit} className="form-control form-control-sm" placeholder="UTC" value={form.timezone} onChange={update('timezone')} />
          </div>
        </div>

        {canEdit && (
          <div className="mt-4">
            <button type="submit" className="btn pf-btn-primary btn-sm px-4" disabled={saving}>
              {saving ? 'Saving...' : 'Save Organization Settings'}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
