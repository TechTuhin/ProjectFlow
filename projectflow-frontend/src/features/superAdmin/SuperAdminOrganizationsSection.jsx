import React, { useMemo, useState } from 'react';
import { BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { EmptyState, LoadingSpinner, PriorityBadge, StatusBadge } from '../../components/UiBits';
import { formatDate, formatDateTime } from '../../utils/formatters';

const DETAIL_TABS = [
  { key: 'overview', label: 'Overview', icon: 'bi-grid-1x2' },
  { key: 'ceo', label: 'CEO', icon: 'bi-award' },
  { key: 'members', label: 'Members', icon: 'bi-people' },
  { key: 'projects', label: 'Projects', icon: 'bi-kanban' },
  { key: 'reports', label: 'Reports', icon: 'bi-graph-up' },
  { key: 'activity', label: 'Activity Logs', icon: 'bi-shield-check' },
  { key: 'settings', label: 'Settings', icon: 'bi-gear' },
];

const PAGE_SIZE = 8;

export default function SuperAdminOrganizationsSection({
  orgs,
  selectedOrgId,
  orgDetail,
  detailLoading,
  onSelectOrg,
  onClearSelection,
  onToggleOrg,
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('name');
  const [page, setPage] = useState(1);
  const [detailTab, setDetailTab] = useState('overview');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = (orgs || []).filter((o) => {
      const matchQ =
        !q ||
        o.name?.toLowerCase().includes(q) ||
        o.id?.toLowerCase().includes(q) ||
        o.ceoName?.toLowerCase().includes(q) ||
        o.city?.toLowerCase().includes(q) ||
        o.country?.toLowerCase().includes(q);
      const status = !o.active ? 'SUSPENDED' : o.verificationStatus || 'ACTIVE';
      const matchStatus = statusFilter === 'ALL' || status === statusFilter;
      return matchQ && matchStatus;
    });
    return [...rows].sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      }
      if (sortBy === 'members') {
        return (b.memberCount || 0) - (a.memberCount || 0);
      }
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [orgs, search, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  if (selectedOrgId) {
    const d = orgDetail;
    const loc = d ? [d.city, d.state, d.country].filter(Boolean).join(', ') : '';
    const roleChart = d
      ? [
          { name: 'CEO', value: d.ceosCount ?? 0 },
          { name: 'Project Managers', value: d.projectManagersCount ?? 0 },
          { name: 'Employees', value: d.employeesCount ?? 0 },
          { name: 'Client / Marketing', value: d.marketingManagersCount ?? 0 },
          { name: 'Org Admins', value: d.orgAdminsCount ?? 0 },
        ]
      : [];

    return (
      <div className="pf-card p-3">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pb-3 mb-3" style={{ borderBottom: '1px solid var(--pf-border)' }}>
          <div className="d-flex align-items-center gap-2 min-width-0">
            <button type="button" className="btn pf-btn-ghost btn-sm px-2" onClick={onClearSelection} aria-label="Back to organization list">
              <i className="bi bi-arrow-left me-1" /> Back
            </button>
            {d && (
              <div className="d-flex align-items-center gap-2 min-width-0">
                <div
                  className="d-flex align-items-center justify-content-center rounded-2 flex-shrink-0"
                  style={{ width: 40, height: 40, background: '#0f1012', color: 'var(--pf-gold)' }}
                >
                  <i className="bi bi-buildings fs-5" />
                </div>
                <div className="min-width-0">
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <h5 className="fw-bold mb-0">{d.name}</h5>
                    <StatusBadge value={d.active ? d.verificationStatus || 'ACTIVE' : 'SUSPENDED'} />
                  </div>
                  <div className="small text-muted" style={{ fontSize: '0.72rem' }}>
                    ID: <code>{d.id}</code>{loc ? ` · ${loc}` : ''}
                  </div>
                </div>
              </div>
            )}
          </div>
          {d && (
            <button
              type="button"
              className={`btn btn-sm px-3 ${d.active ? 'btn-outline-danger' : 'pf-btn-primary'}`}
              onClick={() => onToggleOrg(d)}
            >
              {d.active ? 'Suspend Organization' : 'Activate Organization'}
            </button>
          )}
        </div>

        {detailLoading || !d ? (
          <LoadingSpinner label="Loading organization details..." />
        ) : (
          <>
            <div className="pf-section-tabs mb-3" role="tablist" aria-label="Organization detail tabs">
              {DETAIL_TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={detailTab === t.key}
                  className={`pf-section-tab ${detailTab === t.key ? 'active' : ''}`}
                  onClick={() => setDetailTab(t.key)}
                >
                  <i className={`bi ${t.icon}`} />
                  {t.label}
                </button>
              ))}
            </div>

            {detailTab === 'overview' && (
              <div className="row g-3">
                <div className="col-6 col-md-3">
                  <div className="p-2 px-3 rounded-3" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="small text-muted" style={{ fontSize: '0.68rem' }}>Total Members</div>
                    <div className="fw-bold fs-5 pf-tabular">{d.memberCount}</div>
                  </div>
                </div>
                <div className="col-6 col-md-3">
                  <div className="p-2 px-3 rounded-3" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="small text-muted" style={{ fontSize: '0.68rem' }}>Projects</div>
                    <div className="fw-bold fs-5 pf-tabular">{d.projectCount}</div>
                  </div>
                </div>
                <div className="col-6 col-md-3">
                  <div className="p-2 px-3 rounded-3" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="small text-muted" style={{ fontSize: '0.68rem' }}>Departments</div>
                    <div className="fw-bold fs-5 pf-tabular">{d.departmentCount}</div>
                  </div>
                </div>
                <div className="col-6 col-md-3">
                  <div className="p-2 px-3 rounded-3" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="small text-muted" style={{ fontSize: '0.68rem' }}>Teams</div>
                    <div className="fw-bold fs-5 pf-tabular">{d.teamCount}</div>
                  </div>
                </div>
                <div className="col-12">
                  <div className="p-3 rounded-3" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="fw-semibold small mb-2">Contact &amp; Registration Overview</div>
                    <div className="row g-2 small">
                      <div className="col-sm-6"><span className="text-muted">Organization Type:</span> <strong>{d.organizationType || '—'}</strong></div>
                      <div className="col-sm-6"><span className="text-muted">Official Email:</span> <strong>{d.officialEmail || '—'}</strong></div>
                      <div className="col-sm-6"><span className="text-muted">Phone:</span> <strong>{d.phoneNumber || '—'}</strong></div>
                      <div className="col-sm-6"><span className="text-muted">Registered:</span> <strong>{d.createdAt ? formatDate(d.createdAt) : '—'}</strong></div>
                      <div className="col-sm-6"><span className="text-muted">Timezone:</span> <strong>{d.timezone || 'UTC'}</strong></div>
                      <div className="col-sm-6"><span className="text-muted">Website:</span> <strong>{d.website || '—'}</strong></div>
                      {d.businessAddress && <div className="col-12"><span className="text-muted">Address:</span> <strong>{d.businessAddress}</strong></div>}
                      {d.description && <div className="col-12 mt-1 text-muted">{d.description}</div>}
                    </div>
                  </div>
                </div>
                <div className="col-12">
                  <div className="p-2 px-3 rounded-3 small" style={{ background: 'rgba(201, 154, 46, 0.08)', border: '1px solid rgba(201, 154, 46, 0.25)' }}>
                    <i className="bi bi-shield-lock me-1" style={{ color: 'var(--pf-gold)' }} />
                    Platform governance view only. Private project files and confidential team conversations are not exposed here.
                  </div>
                </div>
              </div>
            )}

            {detailTab === 'ceo' && (
              <div className="p-3 rounded-3" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                {d.ceoName ? (
                  <div className="d-flex flex-wrap align-items-center gap-3">
                    <div
                      className="d-flex align-items-center justify-content-center rounded-circle fw-bold"
                      style={{ width: 52, height: 52, background: '#0f1012', color: 'var(--pf-gold)' }}
                    >
                      {d.ceoName.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('')}
                    </div>
                    <div>
                      <h6 className="fw-bold mb-0">{d.ceoName}</h6>
                      <div className="small text-muted">{d.ceoEmail}</div>
                      <div className="d-flex flex-wrap gap-2 mt-2">
                        <span className="pf-pill-gold">CEO</span>
                        <StatusBadge value={d.ceoActive ? 'ACTIVE' : 'DISABLED'} />
                        {d.ceoJoinedAt && (
                          <span className="small text-muted">Appointed {formatDate(d.ceoJoinedAt)}</span>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <EmptyState
                    icon="bi-award"
                    title="No CEO assigned yet"
                    description="An Organization Admin can invite a CEO or promote an applicant via employee join requests."
                  />
                )}
              </div>
            )}

            {detailTab === 'members' && (
              <div>
                <div className="d-flex flex-wrap gap-2 mb-3">
                  <span className="pf-pill-muted">Total: <strong>{d.memberCount}</strong></span>
                  <span className="pf-pill-gold">CEO: <strong>{d.ceosCount ?? 0}/1</strong></span>
                  <span className="pf-pill-muted">Project Managers: <strong>{d.projectManagersCount ?? 0}</strong></span>
                  <span className="pf-pill-muted">Employees: <strong>{d.employeesCount ?? 0}</strong></span>
                  <span className="pf-pill-muted">Client / Marketing Managers: <strong>{d.marketingManagersCount ?? 0}</strong></span>
                  <span className="pf-pill-muted">Org Admins: <strong>{d.orgAdminsCount ?? 0}</strong></span>
                </div>
                <div className="table-responsive">
                  <table className="table table-hover align-middle small mb-0">
                    <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th>Status</th><th>Joined</th></tr></thead>
                    <tbody>
                      {(d.members || []).map((m) => (
                        <tr key={m.userId}>
                          <td className="fw-semibold">{m.fullName}</td>
                          <td className="text-muted">{m.email}</td>
                          <td><span className="pf-pill-gold">{String(m.role || '').replace(/_/g, ' ')}</span></td>
                          <td className="text-muted">{m.department || '—'}</td>
                          <td><StatusBadge value={m.active !== false ? 'ACTIVE' : 'DISABLED'} /></td>
                          <td className="text-muted text-nowrap">{m.joinedAt ? formatDate(m.joinedAt) : '—'}</td>
                        </tr>
                      ))}
                      {(d.members || []).length === 0 && (
                        <tr><td colSpan={6} className="text-center py-3 text-muted">No members found.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {detailTab === 'projects' && (
              <div className="table-responsive">
                <table className="table table-hover align-middle small mb-0">
                  <thead><tr><th>Project</th><th>Project ID</th><th>Project Manager</th><th>Status</th><th>Priority</th><th>Progress</th><th>Created</th></tr></thead>
                  <tbody>
                    {(d.projects || []).map((p) => (
                      <tr key={p.id}>
                        <td>
                          <div className="fw-semibold">{p.name}</div>
                          <div className="text-muted" style={{ fontSize: '0.68rem' }}>{p.code}</div>
                        </td>
                        <td><code style={{ fontSize: '0.68rem' }}>{String(p.id).slice(0, 8)}</code></td>
                        <td className="text-muted">{p.projectManagerName || 'Unassigned'}</td>
                        <td><StatusBadge value={p.status} /></td>
                        <td><PriorityBadge value={p.priority} /></td>
                        <td className="pf-tabular">{p.progressPercent}%</td>
                        <td className="text-muted text-nowrap">{p.createdAt ? formatDate(p.createdAt) : '—'}</td>
                      </tr>
                    ))}
                    {(d.projects || []).length === 0 && (
                      <tr><td colSpan={7} className="text-center py-3 text-muted">No projects in this organization yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {detailTab === 'clients' && (
              <div className="table-responsive">
                <table className="table table-hover align-middle small mb-0">
                  <thead><tr><th>Client</th><th>Company</th><th>Email</th><th>Status</th><th>Approved</th></tr></thead>
                  <tbody>
                    {(d.clients || []).map((c) => (
                      <tr key={c.accessId}>
                        <td className="fw-semibold">{c.fullName}</td>
                        <td className="text-muted">{c.companyName || '—'}</td>
                        <td className="text-muted">{c.email}</td>
                        <td><StatusBadge value={c.status} /></td>
                        <td className="text-muted text-nowrap">{c.approvedAt ? formatDate(c.approvedAt) : '—'}</td>
                      </tr>
                    ))}
                    {(d.clients || []).length === 0 && (
                      <tr><td colSpan={5} className="text-center py-3 text-muted">No connected clients yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {detailTab === 'reports' && (
              <div className="row g-3">
                <div className="col-md-5">
                  <div className="p-3 rounded-3 h-100" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <h6 className="fw-bold small mb-2">Organization Summary</h6>
                    <div className="d-flex justify-content-between small py-1"><span>Active Projects</span><strong>{d.activeProjectCount}</strong></div>
                    <div className="d-flex justify-content-between small py-1"><span>Completed Projects</span><strong>{d.completedProjectCount}</strong></div>
                    <div className="d-flex justify-content-between small py-1"><span>Total Tasks</span><strong>{d.totalTasks ?? 0}</strong></div>
                    <div className="d-flex justify-content-between small py-1"><span>Completed Tasks</span><strong>{d.completedTasks ?? 0}</strong></div>
                    <div className="d-flex justify-content-between small py-1"><span>Pending Join Requests</span><strong>{d.pendingJoinRequests}</strong></div>
                  </div>
                </div>
                <div className="col-md-7">
                  <div className="p-3 rounded-3 h-100" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <h6 className="fw-bold small mb-2">Member Role Distribution</h6>
                    <div style={{ width: '100%', height: 200 }}>
                      <ResponsiveContainer>
                        <BarChart data={roleChart} barSize={28}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--pf-border)" />
                          <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                          <Tooltip />
                          <Bar dataKey="value" fill="#c99a2e" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {detailTab === 'activity' && (
              <div className="table-responsive">
                <table className="table table-hover align-middle small mb-0">
                  <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
                  <tbody>
                    {(d.activityLogs || []).map((l) => (
                      <tr key={l.id}>
                        <td className="text-nowrap text-muted">{formatDateTime(l.createdAt)}</td>
                        <td className="fw-medium">{l.userEmail || 'System'}</td>
                        <td><span className="pf-pill-gold">{String(l.action || '').replace(/_/g, ' ')}</span></td>
                        <td><span className="pf-pill-muted">{l.entityType}</span></td>
                        <td className="text-muted">{l.details}</td>
                      </tr>
                    ))}
                    {(d.activityLogs || []).length === 0 && (
                      <tr><td colSpan={5} className="text-center py-3 text-muted">No organization activity logged yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {detailTab === 'settings' && (
              <div className="p-3 rounded-3" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                <h6 className="fw-bold small mb-2">Administrative Configuration</h6>
                <div className="row g-2 small mb-3">
                  <div className="col-sm-6"><span className="text-muted">Slug:</span> <code>{d.slug}</code></div>
                  <div className="col-sm-6"><span className="text-muted">Verification:</span> <StatusBadge value={d.verificationStatus} /></div>
                  <div className="col-sm-6"><span className="text-muted">Created:</span> {d.createdAt ? formatDateTime(d.createdAt) : '—'}</div>
                  <div className="col-sm-6"><span className="text-muted">Last Updated:</span> {d.updatedAt ? formatDateTime(d.updatedAt) : '—'}</div>
                </div>
                <button
                  type="button"
                  className={`btn btn-sm px-3 ${d.active ? 'btn-outline-danger' : 'pf-btn-primary'}`}
                  onClick={() => onToggleOrg(d)}
                >
                  {d.active ? 'Suspend Organization' : 'Reactivate Organization'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="pf-card p-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h6 className="fw-bold mb-0">Organization List ({filtered.length})</h6>
          <p className="small text-muted mb-0">Select any organization to inspect CEO, members, projects, reports, and activity.</p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <input
            type="search"
            className="form-control form-control-sm"
            style={{ width: 210 }}
            placeholder="Search name, ID, CEO..."
            aria-label="Search organizations"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <select
            className="form-select form-select-sm"
            style={{ width: 140 }}
            aria-label="Filter status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="PENDING_VERIFICATION">Pending</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
          <select
            className="form-select form-select-sm"
            style={{ width: 135 }}
            aria-label="Sort organizations"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="name">Sort: Name</option>
            <option value="newest">Sort: Newest</option>
            <option value="members">Sort: Members</option>
          </select>
        </div>
      </div>

      <div className="table-responsive">
        <table className="table table-hover align-middle small mb-0">
          <thead>
            <tr>
              <th>Organization</th>
              <th>Organization ID</th>
              <th>CEO</th>
              <th>Members</th>
              <th>Projects</th>
              <th>Created Date</th>
              <th>Status</th>
              <th className="text-end">Action</th>
            </tr>
          </thead>
          <tbody>
            {pagedRows.map((o) => (
              <tr key={o.id}>
                <td>
                  <div className="fw-semibold">{o.name}</div>
                  <div className="text-muted" style={{ fontSize: '0.68rem' }}>
                    {[o.city, o.country].filter(Boolean).join(', ') || o.organizationType || '—'}
                  </div>
                </td>
                <td><code style={{ fontSize: '0.68rem' }}>{String(o.id).slice(0, 8)}</code></td>
                <td className="text-muted">{o.ceoName || 'Unassigned'}</td>
                <td className="pf-tabular">{o.memberCount}</td>
                <td className="pf-tabular">{o.projectCount}</td>
                <td className="text-muted text-nowrap">{o.createdAt ? formatDate(o.createdAt) : '—'}</td>
                <td><StatusBadge value={o.active ? o.verificationStatus || 'ACTIVE' : 'SUSPENDED'} /></td>
                <td className="text-end">
                  <button
                    type="button"
                    className="btn pf-btn-primary btn-sm py-1 px-3"
                    style={{ fontSize: '0.72rem' }}
                    onClick={() => {
                      setDetailTab('overview');
                      onSelectOrg(o.id);
                    }}
                  >
                    View Details
                  </button>
                </td>
              </tr>
            ))}
            {pagedRows.length === 0 && (
              <tr><td colSpan={8} className="text-center py-4 text-muted">No organizations found matching your filters.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="d-flex justify-content-between align-items-center mt-3 small">
          <span className="text-muted">Page {safePage} of {totalPages}</span>
          <div className="d-flex gap-2">
            <button type="button" className="btn pf-btn-ghost btn-sm" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>Prev</button>
            <button type="button" className="btn pf-btn-ghost btn-sm" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)}>Next</button>
          </div>
        </div>
      )}
    </div>
  );
}
