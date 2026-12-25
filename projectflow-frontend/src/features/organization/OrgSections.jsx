import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { EmptyState, MetricCard, PriorityBadge, StatusBadge } from '../../components/UiBits';
import { formatDate } from '../../utils/formatters';
import PermissionGate from './PermissionGate';

const CHART_COLORS = ['#0f1012', '#c99a2e', '#4d4a44', '#e0b84f', '#8e897f'];

export function OverviewSection({
  summary,
  isExecutive,
  departments,
  joinRequests = [],
  permissions,
  onNavigateTab,
  onOpenApprove,
  onRejectJoinRequest,
}) {
  const perf = summary?.projectPerformance || [];
  const deadlines = summary?.upcomingDeadlines || [];
  const checklist = summary?.setupChecklist || [];
  const doneSetup = checklist.filter((c) => c.completed).length;
  const pendingRequests = (joinRequests || []).filter((r) => r.status === 'PENDING');

  return (
    <div>
      {/* Executive vs Operational KPI Grid */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-xl-3">
          <MetricCard label="Active Projects" value={summary.activeProjects ?? summary.totalProjects} icon="bi-kanban" accent="primary" />
        </div>
        <div className="col-6 col-xl-3">
          <MetricCard label="Overdue Projects" value={summary.overdueProjects ?? 0} icon="bi-exclamation-triangle" accent="warning" />
        </div>
        <div className="col-6 col-xl-3">
          <MetricCard label="Active Employees" value={summary.totalUsers ?? 0} icon="bi-people" accent="info" />
        </div>
        <div className="col-6 col-xl-3">
          <MetricCard label="Tasks Awaiting Review" value={summary.tasksAwaitingReview ?? 0} icon="bi-eye" accent="warning" />
        </div>
        <div className="col-6 col-xl-3">
          <MetricCard label="Completed Projects" value={summary.completedProjects ?? 0} icon="bi-check-circle" accent="success" />
        </div>
        <div className="col-6 col-xl-3">
          <MetricCard
            label={isExecutive ? 'Overdue Tasks' : 'Pending Invitations'}
            value={isExecutive ? summary.overdueTasks ?? 0 : summary.pendingInvitations ?? 0}
            icon={isExecutive ? 'bi-clock-history' : 'bi-envelope-plus'}
            accent="info"
          />
        </div>
        <div className="col-6 col-xl-3">
          <MetricCard label="Departments" value={summary.totalDepartments ?? 0} icon="bi-diagram-3" accent="primary" />
        </div>
      </div>

      {/* Org Admin Setup Checklist vs CEO Executive Risks */}
      {!isExecutive && checklist.length > 0 && (
        <div className="pf-card p-3 mb-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
            <div>
              <h6 className="fw-bold mb-0">Workspace Setup Status</h6>
              <p className="text-muted small mb-0">
                {doneSetup} of {checklist.length} recommended organization steps completed.
              </p>
            </div>
            <span className="pf-pill-gold">{Math.round((doneSetup / checklist.length) * 100)}% Complete</span>
          </div>
          <div className="progress mb-3" style={{ height: 6 }}>
            <div className="progress-bar" style={{ width: `${(doneSetup / checklist.length) * 100}%` }} />
          </div>
          <div className="row g-2">
            {checklist.map((item) => (
              <div key={item.label} className="col-md-6 col-lg-4">
                <button
                  type="button"
                  className="btn w-100 text-start d-flex align-items-center gap-2 p-2 rounded-3"
                  style={{
                    background: 'var(--pf-surface-muted)',
                    border: '1px solid var(--pf-border)',
                    color: 'var(--pf-text)',
                    fontSize: '0.84rem',
                  }}
                  onClick={() => onNavigateTab(item.targetTab)}
                >
                  <i className={`bi ${item.completed ? 'bi-check-circle-fill text-success' : 'bi-circle text-muted'}`} />
                  <span className={item.completed ? 'text-decoration-line-through text-muted' : 'fw-medium'}>
                    {item.label}
                  </span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pending Employee Requests (visible to both CEO & Organization Admin) */}
      <PermissionGate permission="join_request.review" permissions={permissions}>
        {pendingRequests.length > 0 && (
          <div className="pf-card p-3 mb-4" style={{ borderLeft: '3px solid var(--pf-gold)' }}>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <div className="d-flex align-items-center gap-2">
                <h6 className="fw-bold mb-0">Pending Employee Requests</h6>
                <span className="pf-pill-gold">{pendingRequests.length}</span>
              </div>
              <button
                type="button"
                className="btn btn-link btn-sm p-0 text-decoration-none"
                onClick={() => onNavigateTab('employees')}
              >
                View All →
              </button>
            </div>
            <div className="d-flex flex-column gap-2">
              {pendingRequests.slice(0, 3).map((req) => (
                <div
                  key={req.id}
                  className="d-flex flex-wrap justify-content-between align-items-center gap-2 p-2 px-3 rounded-3"
                  style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}
                >
                  <div className="min-width-0">
                    <div className="fw-semibold small">{req.userFullName}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--pf-text-muted)' }}>
                      {req.userEmail} · Requested: <strong>{String(req.requestedRole || '').replace(/_/g, ' ')}</strong>
                    </div>
                  </div>
                  <div className="d-flex gap-2">
                    <button type="button" className="btn pf-btn-primary btn-sm px-3" onClick={() => onOpenApprove?.(req)}>
                      Approve
                    </button>
                    <button type="button" className="btn pf-btn-ghost btn-sm text-danger px-3" onClick={() => onRejectJoinRequest?.(req.id)}>
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </PermissionGate>

      {/* Charts */}
      <div className="row g-3 mb-4">
        <div className="col-lg-6">
          <div className="pf-card p-3 h-100">
            <h6 className="fw-semibold mb-3">Project Portfolio by Status</h6>
            <div style={{ width: '100%', height: 230 }}>
              <ResponsiveContainer>
                <BarChart data={summary.projectsByStatus || []} barSize={28}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--pf-border)" />
                  <XAxis
                    dataKey="name"
                    tickFormatter={(v) => String(v || '').replace(/_/g, ' ')}
                    tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: 'var(--pf-primary-soft)' }}
                    contentStyle={{
                      borderRadius: 10,
                      border: '1px solid var(--pf-border)',
                      background: 'var(--pf-surface)',
                      color: 'var(--pf-text)',
                      boxShadow: 'var(--pf-shadow)',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {(summary.projectsByStatus || []).map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="pf-card p-3 h-100">
            <h6 className="fw-semibold mb-3">Tasks Breakdown</h6>
            <div style={{ width: '100%', height: 230 }}>
              <ResponsiveContainer>
                <BarChart data={summary.tasksByStatus || []} barSize={28}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--pf-border)" />
                  <XAxis
                    dataKey="name"
                    tickFormatter={(v) => String(v || '').replace(/_/g, ' ')}
                    tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: 'var(--pf-primary-soft)' }}
                    contentStyle={{
                      borderRadius: 10,
                      border: '1px solid var(--pf-border)',
                      background: 'var(--pf-surface)',
                      color: 'var(--pf-text)',
                      boxShadow: 'var(--pf-shadow)',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="value" fill="#c99a2e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Portfolio Progress + Deadlines */}
      <div className="row g-3 mb-4">
        <div className="col-lg-7">
          <div className="pf-card p-3 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-semibold mb-0">Project Delivery Progress</h6>
              <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => onNavigateTab('projects')}>
                View all →
              </button>
            </div>
            {perf.length === 0 ? (
              <EmptyState icon="bi-kanban" title="No active projects" description="Create a project to start tracking delivery progress." />
            ) : (
              <div className="d-flex flex-column gap-3">
                {perf.slice(0, 6).map((p) => (
                  <div key={p.projectId}>
                    <div className="d-flex justify-content-between align-items-center small mb-1">
                      <Link to={`/projects/${p.projectId}`} className="fw-semibold text-decoration-none" style={{ color: 'var(--pf-text)' }}>
                        {p.name} <span className="text-muted fw-normal">({p.code})</span>
                      </Link>
                      <span className="text-muted">
                        {p.doneTasks}/{p.totalTasks} tasks · <strong>{p.progressPercent}%</strong>
                      </span>
                    </div>
                    <div className="progress" style={{ height: 6 }}>
                      <div className="progress-bar" style={{ width: `${p.progressPercent}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="col-lg-5">
          <div className="pf-card p-3 h-100">
            <h6 className="fw-semibold mb-3">Upcoming &amp; Overdue Deadlines</h6>
            {deadlines.length === 0 ? (
              <EmptyState icon="bi-calendar-event" title="No scheduled deadlines" description="Add target deadlines to projects to monitor delivery risks." />
            ) : (
              <div className="d-flex flex-column gap-2">
                {deadlines.map((d) => (
                  <Link
                    key={d.projectId}
                    to={`/projects/${d.projectId}`}
                    className="d-flex justify-content-between align-items-center p-2 rounded-3 text-decoration-none"
                    style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)', color: 'var(--pf-text)' }}
                  >
                    <div className="min-width-0">
                      <div className="small fw-semibold text-truncate">{d.name}</div>
                      <div style={{ fontSize: '0.73rem', color: d.overdue ? '#dc2626' : 'var(--pf-text-muted)' }}>
                        {d.overdue ? 'Overdue · ' : 'Due · '}{formatDate(d.deadline)}
                      </div>
                    </div>
                    <span className={`badge ${d.overdue ? 'bg-danger bg-opacity-10 text-danger' : 'bg-secondary bg-opacity-10 text-secondary'}`}>
                      {d.progressPercent}%
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Department Snapshot & Quick Actions */}
      <div className="row g-3">
        <div className="col-lg-7">
          <div className="pf-card p-3 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-semibold mb-0">Departments Overview ({departments.length})</h6>
              <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => onNavigateTab('departments')}>
                Open →
              </button>
            </div>
            {departments.length === 0 ? (
              <p className="text-muted small mb-0">No departments created yet.</p>
            ) : (
              <div className="row g-2">
                {departments.slice(0, 4).map((d) => (
                  <div key={d.id} className="col-sm-6">
                    <div className="p-2 px-3 rounded-3" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                      <div className="fw-semibold small">{d.name}</div>
                      <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                        Lead: {d.leadFullName || 'Unassigned'} · {d.teamCount} team(s)
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="col-lg-5">
          <div className="pf-card p-3 h-100">
            <h6 className="fw-semibold mb-3">{isExecutive ? 'Executive Shortcuts' : 'Admin Quick Actions'}</h6>
            <div className="d-flex flex-wrap gap-2">
              <button type="button" className="btn pf-btn-ghost btn-sm" onClick={() => onNavigateTab('reports')}>
                <i className="bi bi-graph-up me-1" /> Reports
              </button>
              <button type="button" className="btn pf-btn-ghost btn-sm" onClick={() => onNavigateTab('audit-logs')}>
                <i className="bi bi-shield-check me-1" /> Audit Logs
              </button>
              <PermissionGate permission="employee.invite" permissions={permissions}>
                <button type="button" className="btn pf-btn-primary btn-sm" onClick={() => onNavigateTab('employees')}>
                  <i className="bi bi-person-plus me-1" /> Invite Employee
                </button>
              </PermissionGate>
              <PermissionGate permission="organization.settings.manage" permissions={permissions}>
                <button type="button" className="btn pf-btn-ghost btn-sm" onClick={() => onNavigateTab('settings')}>
                  <i className="bi bi-gear me-1" /> Org Settings
                </button>
              </PermissionGate>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProjectsSection({ projects, permissions }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const filtered = useMemo(() => {
    return (projects || []).filter((p) => {
      const matchSearch =
        !search.trim() ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        (p.code || '').toLowerCase().includes(search.toLowerCase());
      const matchStatus = statusFilter === 'ALL' || p.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [projects, search, statusFilter]);

  return (
    <div className="pf-card p-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h6 className="fw-bold mb-0">Organization Projects ({filtered.length})</h6>
        <div className="d-flex flex-wrap gap-2">
          <input
            className="form-control form-control-sm"
            style={{ width: 200 }}
            placeholder="Search name or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select className="form-select form-select-sm" style={{ width: 150 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All Statuses</option>
            <option value="PLANNING">Planning</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="ON_HOLD">On Hold</option>
            <option value="COMPLETED">Completed</option>
          </select>
          <PermissionGate permission="project.create" permissions={permissions}>
            <Link to="/projects" className="btn pf-btn-primary btn-sm">+ Manage Projects</Link>
          </PermissionGate>
        </div>
      </div>
      {filtered.length === 0 ? (
        <EmptyState icon="bi-folder2-open" title="No matching projects" description="Adjust filters or create a new project from the Projects workspace." />
      ) : (
        <div className="table-responsive">
          <table className="table table-hover align-middle small mb-0">
            <thead>
              <tr><th>Project</th><th>Status</th><th>Priority</th><th>Progress</th><th>Deadline</th><th /></tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="fw-semibold">{p.name}</div>
                    <div className="text-muted" style={{ fontSize: '0.75rem' }}>{p.code}{p.teamName ? ` · ${p.teamName}` : ''}</div>
                  </td>
                  <td><StatusBadge value={p.status} /></td>
                  <td><PriorityBadge value={p.priority} /></td>
                  <td style={{ minWidth: 120 }}>
                    <div className="d-flex align-items-center gap-2">
                      <div className="progress flex-grow-1" style={{ height: 5 }}>
                        <div className="progress-bar" style={{ width: `${p.progressPercent}%` }} />
                      </div>
                      <span className="text-muted">{p.progressPercent}%</span>
                    </div>
                  </td>
                  <td className="text-muted text-nowrap">{p.deadline ? formatDate(p.deadline) : '—'}</td>
                  <td className="text-end">
                    <Link to={`/projects/${p.id}`} className="btn btn-sm pf-btn-ghost py-0">Open</Link>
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

export function EmployeesSection({
  members,
  invitations,
  joinRequests = [],
  departments,
  permissions,
  onAddExisting,
  onRoleChange,
  onRemoveMember,
  onCreateInvitation,
  onRevokeInvitation,
  onOpenApprove,
  onRejectJoinRequest,
  createdInvite,
}) {
  const [search, setSearch] = useState('');
  const [existingEmail, setExistingEmail] = useState('');
  const [existingRole, setExistingRole] = useState('EMPLOYEE');
  const [invEmail, setInvEmail] = useState('');
  const [invType, setInvType] = useState('USER');
  const [invRole, setInvRole] = useState('EMPLOYEE');
  const [invDept, setInvDept] = useState('');
  const [reviewNoteById, setReviewNoteById] = useState({});

  const filtered = useMemo(
    () =>
      (members || []).filter(
        (m) =>
          !search.trim() ||
          m.fullName.toLowerCase().includes(search.toLowerCase()) ||
          m.email.toLowerCase().includes(search.toLowerCase())
      ),
    [members, search]
  );

  return (
    <div className="row g-3">
      <div className="col-lg-7">
        <div className="pf-card p-3 h-100">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <h6 className="fw-bold mb-0">Employee Directory ({filtered.length})</h6>
            <input
              className="form-control form-control-sm"
              style={{ width: 200 }}
              placeholder="Search name or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <PermissionGate permission="employee.invite" permissions={permissions}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onAddExisting({ email: existingEmail.trim(), role: existingRole }).then(() => setExistingEmail(''));
              }}
              className="row g-2 mb-3"
            >
              <div className="col-sm-6">
                <input type="email" required className="form-control form-control-sm" placeholder="Existing registered email" value={existingEmail} onChange={(e) => setExistingEmail(e.target.value)} />
              </div>
              <div className="col-sm-4">
                <select className="form-select form-select-sm" value={existingRole} onChange={(e) => setExistingRole(e.target.value)}>
                  <option value="EMPLOYEE">Employee</option>
                  <option value="PROJECT_MANAGER">Project Manager</option>
                  <option value="MARKETING_MANAGER">Client / Marketing Manager</option>
                  <option value="CEO" disabled={(members || []).some((m) => m.role === 'CEO')}>
                    CEO {(members || []).some((m) => m.role === 'CEO') ? '(1/1 Assigned)' : '(Exactly 1)'}
                  </option>
                  <option value="ORGANIZATION_ADMIN">Org Admin</option>
                </select>
              </div>
              <div className="col-sm-2">
                <button type="submit" className="btn pf-btn-primary btn-sm w-100">Add</button>
              </div>
            </form>
          </PermissionGate>

          <div className="table-responsive">
            <table className="table table-hover align-middle small mb-0">
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th /></tr></thead>
              <tbody>
                {filtered.map((m) => (
                  <tr key={m.userId}>
                    <td className="fw-semibold">{m.fullName}</td>
                    <td className="text-muted">{m.email}</td>
                    <td>
                      <PermissionGate
                        permission="employee.update"
                        permissions={permissions}
                        fallback={<span className="pf-pill-gold">{m.role}</span>}
                      >
                        <select className="form-select form-select-sm" style={{ maxWidth: 195 }} value={m.role} onChange={(e) => onRoleChange(m.userId, e.target.value)}>
                          <option value="EMPLOYEE">Employee</option>
                          <option value="TEAM_MEMBER">Team Member</option>
                          <option value="PROJECT_MANAGER">Project Manager</option>
                          <option value="MARKETING_MANAGER">Client / Marketing Manager</option>
                          <option value="CEO" disabled={m.role !== 'CEO' && (members || []).some((x) => x.role === 'CEO')}>
                            CEO
                          </option>
                          <option value="ORGANIZATION_ADMIN">Org Admin</option>
                        </select>
                      </PermissionGate>
                    </td>
                    <td className="text-end">
                      <PermissionGate permission="employee.suspend" permissions={permissions}>
                        <button type="button" className="btn btn-link btn-sm text-danger p-0" onClick={() => onRemoveMember(m.userId)}>
                          Remove
                        </button>
                      </PermissionGate>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="col-lg-5">
        <PermissionGate
          permission="employee.invite"
          permissions={permissions}
          fallback={
            <div className="pf-card p-3">
              <h6 className="fw-bold mb-1">Read-Only Directory Access</h6>
              <p className="text-muted small mb-0">
                Your executive role can review active organization members. Invitations and role changes are managed by an Organization Admin.
              </p>
            </div>
          }
        >
          <div className="pf-card p-3">
            <h6 className="fw-bold mb-1">Invite Employee</h6>
            <p className="text-muted small mb-3">Generate a single-use, expiring invitation link. Roles are enforced strictly by the server.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onCreateInvitation({
                  email: invEmail.trim() || undefined,
                  invitationType: 'USER',
                  invitedRole: invRole,
                  department: invDept || undefined,
                }).then(() => {
                  setInvEmail('');
                  setInvDept('');
                });
              }}
              className="row g-2 mb-3"
            >
              <div className="col-12">
                <select className="form-select form-select-sm" value={invRole} onChange={(e) => setInvRole(e.target.value)}>
                  <option value="EMPLOYEE">Employee</option>
                  <option value="PROJECT_MANAGER">Project Manager</option>
                  <option value="MARKETING_MANAGER">Client / Marketing Manager</option>
                  <option value="CEO" disabled={(members || []).some((m) => m.role === 'CEO')}>
                    CEO {(members || []).some((m) => m.role === 'CEO') ? '(1/1 Assigned)' : '(Exactly 1)'}
                  </option>
                  <option value="ORGANIZATION_ADMIN">Org Admin</option>
                </select>
              </div>
              <div className="col-6">
                <input type="email" className="form-control form-control-sm" placeholder="Lock email (optional)" value={invEmail} onChange={(e) => setInvEmail(e.target.value)} />
              </div>
              <div className="col-6">
                <select className="form-select form-select-sm" value={invDept} onChange={(e) => setInvDept(e.target.value)}>
                  <option value="">No department</option>
                  {(departments || []).map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
                </select>
              </div>
              <div className="col-12">
                <button type="submit" className="btn pf-btn-primary btn-sm w-100">Create Invitation Link</button>
              </div>
            </form>

            {createdInvite && (
              <div className="p-2 mb-3 rounded-3 small" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                <div className="fw-semibold mb-1">
                  Latest link ({createdInvite.invitedRole}{createdInvite.emailSent ? ` · emailed to ${createdInvite.email}` : ''}):
                </div>
                <div className="input-group input-group-sm">
                  <input className="form-control" readOnly value={createdInvite.invitationLink} />
                  <button type="button" className="btn pf-btn-ghost" onClick={() => navigator.clipboard?.writeText(createdInvite.invitationLink)}>Copy</button>
                </div>
              </div>
            )}

            <h6 className="small fw-bold mb-2">Recent Invitations ({invitations.length})</h6>
            <div className="table-responsive">
              <table className="table table-sm small mb-0">
                <thead><tr><th>Role</th><th>Email</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {invitations.slice(0, 6).map((inv) => {
                    const status = inv.revoked ? 'Revoked' : inv.acceptedAt ? 'Accepted' : new Date(inv.expiresAt) < new Date() ? 'Expired' : 'Active';
                    return (
                      <tr key={inv.id}>
                        <td>{inv.invitedRole}</td>
                        <td className="text-muted">{inv.email || 'Any'}</td>
                        <td><span className={`badge ${status === 'Active' ? 'bg-success bg-opacity-10 text-success' : 'bg-secondary bg-opacity-10 text-secondary'}`}>{status}</span></td>
                        <td className="text-end">
                          {status === 'Active' && <button type="button" className="btn btn-link btn-sm text-danger p-0" onClick={() => onRevokeInvitation(inv.id)}>Revoke</button>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </PermissionGate>
      </div>

      <PermissionGate permission="join_request.review" permissions={permissions}>
        <div className="col-12">
          <div className="pf-card p-3">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
              <div className="d-flex align-items-center gap-2">
                <h6 className="fw-bold mb-0">Pending Employee Requests</h6>
                <span className="pf-pill-gold">{joinRequests.filter((r) => r.status === 'PENDING').length}</span>
              </div>
              <span className="small text-muted">CEO or Org Admin can approve and assign CEO (1 max), Project Manager, Employee, or Client / Marketing Manager</span>
            </div>
            {joinRequests.length === 0 ? (
              <p className="small text-muted mb-0">No join requests received yet.</p>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle small mb-0">
                  <thead>
                    <tr>
                      <th>Applicant</th>
                      <th>Requested Role</th>
                      <th>Message</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {joinRequests.map((req) => (
                      <tr key={req.id}>
                        <td>
                          <div className="fw-semibold">{req.userFullName}</div>
                          <div className="text-muted" style={{ fontSize: '0.72rem' }}>{req.userEmail}</div>
                        </td>
                        <td><span className="pf-pill-gold">{String(req.requestedRole || '').replace(/_/g, ' ')}</span></td>
                        <td className="text-muted">{req.message || '—'}</td>
                        <td><StatusBadge value={req.status} /></td>
                        <td style={{ minWidth: 260 }}>
                          {req.status === 'PENDING' ? (
                            <div className="d-flex flex-wrap gap-1 align-items-center">
                              <input
                                className="form-control form-control-sm"
                                style={{ width: 120 }}
                                placeholder="Reject note"
                                value={reviewNoteById[req.id] || ''}
                                onChange={(e) => setReviewNoteById((prev) => ({ ...prev, [req.id]: e.target.value }))}
                              />
                              <button
                                type="button"
                                className="btn pf-btn-primary btn-sm px-3"
                                onClick={() => onOpenApprove?.(req)}
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                className="btn pf-btn-ghost btn-sm text-danger px-3"
                                onClick={() => onRejectJoinRequest?.(req.id, reviewNoteById[req.id] || undefined)}
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-muted">{req.reviewNote || 'Reviewed'}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </PermissionGate>
    </div>
  );
}

export function DepartmentsSection({ departments, members, permissions, onCreate, onUpdate, onArchive }) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [leadId, setLeadId] = useState('');
  const [editing, setEditing] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = { name: name.trim(), description: desc.trim(), leadUserId: leadId || null };
    if (editing) {
      await onUpdate(editing.id, payload);
      setEditing(null);
    } else {
      await onCreate(payload);
    }
    setName('');
    setDesc('');
    setLeadId('');
  };

  return (
    <div className="row g-3">
      <PermissionGate permission="department.manage" permissions={permissions}>
        <div className="col-lg-4">
          <div className="pf-card p-3">
            <h6 className="fw-bold mb-3">{editing ? 'Edit Department' : 'Create Department'}</h6>
            <form onSubmit={handleSubmit}>
              <input required className="form-control form-control-sm mb-2" placeholder="Department name" value={name} onChange={(e) => setName(e.target.value)} />
              <textarea className="form-control form-control-sm mb-2" rows={2} placeholder="Description" value={desc} onChange={(e) => setDesc(e.target.value)} />
              <select className="form-select form-select-sm mb-3" value={leadId} onChange={(e) => setLeadId(e.target.value)}>
                <option value="">Assign department lead (optional)</option>
                {(members || []).map((m) => <option key={m.userId} value={m.userId}>{m.fullName} ({m.role})</option>)}
              </select>
              <div className="d-flex gap-2">
                <button type="submit" className="btn pf-btn-primary btn-sm">{editing ? 'Save Changes' : 'Create Department'}</button>
                {editing && (
                  <button type="button" className="btn pf-btn-ghost btn-sm" onClick={() => { setEditing(null); setName(''); setDesc(''); setLeadId(''); }}>
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      </PermissionGate>

      <div className={permissions.includes('department.manage') ? 'col-lg-8' : 'col-12'}>
        <div className="pf-card p-3">
          <h6 className="fw-bold mb-3">Departments ({departments.length})</h6>
          {departments.length === 0 ? (
            <EmptyState icon="bi-diagram-3" title="No departments yet" description="Organize teams and leads under departments." />
          ) : (
            <div className="row g-3">
              {departments.map((d) => (
                <div key={d.id} className="col-md-6">
                  <div className="p-3 rounded-3 h-100" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="d-flex justify-content-between align-items-start mb-1">
                      <div className="fw-bold">{d.name}</div>
                      <span className="pf-pill-gold">{d.teamCount} teams</span>
                    </div>
                    <p className="text-muted small mb-2">{d.description || 'No description provided.'}</p>
                    <div className="d-flex justify-content-between align-items-center small">
                      <span className="text-muted">Lead: <strong>{d.leadFullName || 'Unassigned'}</strong></span>
                      <PermissionGate permission="department.manage" permissions={permissions}>
                        <div className="d-flex gap-2">
                          <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => { setEditing(d); setName(d.name); setDesc(d.description || ''); setLeadId(d.leadUserId || ''); }}>Edit</button>
                          <button type="button" className="btn btn-link btn-sm p-0 text-danger text-decoration-none" onClick={() => onArchive(d.id, !d.archived)}>
                            {d.archived ? 'Restore' : 'Archive'}
                          </button>
                        </div>
                      </PermissionGate>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function TeamsSection({ teams, members, departments, permissions, onCreateTeam, onDeleteTeam, onAddMember, onRemoveMember }) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [deptId, setDeptId] = useState('');

  return (
    <div className="row g-3">
      <PermissionGate permission="team.manage" permissions={permissions}>
        <div className="col-lg-4">
          <div className="pf-card p-3">
            <h6 className="fw-bold mb-3">Create Team</h6>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onCreateTeam({ name: name.trim(), description: desc.trim(), departmentId: deptId || null }).then(() => {
                  setName('');
                  setDesc('');
                  setDeptId('');
                });
              }}
            >
              <input required className="form-control form-control-sm mb-2" placeholder="Team name" value={name} onChange={(e) => setName(e.target.value)} />
              <select className="form-select form-select-sm mb-2" value={deptId} onChange={(e) => setDeptId(e.target.value)}>
                <option value="">Link department (optional)</option>
                {(departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <textarea className="form-control form-control-sm mb-3" rows={2} placeholder="Description" value={desc} onChange={(e) => setDesc(e.target.value)} />
              <button type="submit" className="btn pf-btn-primary btn-sm">Create Team</button>
            </form>
          </div>
        </div>
      </PermissionGate>
      <div className={permissions.includes('team.manage') ? 'col-lg-8' : 'col-12'}>
        <div className="row g-3">
          {teams.length === 0 ? (
            <div className="col-12"><div className="pf-card p-3"><EmptyState icon="bi-people" title="No teams yet" description="Create teams to group employees by project or function." /></div></div>
          ) : (
            teams.map((t) => (
              <div key={t.id} className="col-md-6">
                <div className="pf-card p-3 h-100">
                  <div className="d-flex justify-content-between align-items-start mb-1">
                    <h6 className="fw-bold mb-0">{t.name}</h6>
                    <PermissionGate permission="team.manage" permissions={permissions}>
                      <button type="button" className="btn btn-link btn-sm text-danger p-0" onClick={() => onDeleteTeam(t.id)}>Delete</button>
                    </PermissionGate>
                  </div>
                  <p className="text-muted small mb-2">{t.description || 'No description'}</p>
                  <div className="d-flex flex-wrap gap-1 mb-2">
                    {(t.members || []).map((tm) => (
                      <span key={tm.userId} className="pf-reg-role-pill d-inline-flex align-items-center gap-1">
                        {tm.fullName}
                        <PermissionGate permission="team.manage" permissions={permissions}>
                          <button type="button" className="btn-close" style={{ fontSize: '0.5rem' }} onClick={() => onRemoveMember(t.id, tm.userId)} />
                        </PermissionGate>
                      </span>
                    ))}
                  </div>
                  <PermissionGate permission="team.manage" permissions={permissions}>
                    <select className="form-select form-select-sm" defaultValue="" onChange={(e) => { if (e.target.value) { onAddMember(t.id, e.target.value); e.target.value = ''; } }}>
                      <option value="">+ Add member...</option>
                      {(members || []).map((m) => <option key={m.userId} value={m.userId}>{m.fullName}</option>)}
                    </select>
                  </PermissionGate>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function ClientsSection({ clients, permissions, onReview }) {
  return (
    <div className="pf-card p-3">
      <h6 className="fw-bold mb-1">Client Directory &amp; Access Requests ({clients.length})</h6>
      <p className="text-muted small mb-3">Approved clients can only view projects explicitly shared with them.</p>
      {clients.length === 0 ? (
        <EmptyState icon="bi-briefcase" title="No client connections" description="Issue a client invitation from Employees or wait for client connection requests." />
      ) : (
        <div className="table-responsive">
          <table className="table table-hover align-middle small mb-0">
            <thead><tr><th>Client</th><th>Company</th><th>Status</th><th>Notes</th><th /></tr></thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="fw-semibold">{c.clientFullName}</div>
                    <div className="text-muted">{c.clientEmail}</div>
                  </td>
                  <td className="text-muted">{c.companyName || '—'}</td>
                  <td><span className="pf-pill-gold">{c.status}</span></td>
                  <td className="text-muted">{c.requestNote || '—'}</td>
                  <td className="text-end text-nowrap">
                    <PermissionGate permission="client.manage" permissions={permissions}>
                      {c.status !== 'APPROVED' && (
                        <button type="button" className="btn btn-link btn-sm text-success p-0 me-2" onClick={() => onReview(c.id, 'APPROVED')}>Approve</button>
                      )}
                      {c.status === 'PENDING' && (
                        <button type="button" className="btn btn-link btn-sm text-danger p-0" onClick={() => onReview(c.id, 'REJECTED')}>Reject</button>
                      )}
                      {c.status === 'APPROVED' && (
                        <button type="button" className="btn btn-link btn-sm text-danger p-0" onClick={() => onReview(c.id, 'REVOKED')}>Revoke</button>
                      )}
                    </PermissionGate>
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
