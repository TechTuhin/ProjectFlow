import React, { useMemo, useState } from 'react';
import { EmptyState, PriorityBadge, StatusBadge } from '../../components/UiBits';
import { formatDate, formatDateTime } from '../../utils/formatters';

export function PmTeamSection({ team, projects, onAssignMember, onRemoveMember }) {
  const [projectId, setProjectId] = useState(projects[0]?.id || '');
  const [userId, setUserId] = useState('');
  const [role, setRole] = useState('EMPLOYEE');

  const handleAssign = async (e) => {
    e.preventDefault();
    const pid = projectId || projects[0]?.id;
    if (!pid || !userId) return;
    await onAssignMember(pid, { userId, role });
    setUserId('');
  };

  return (
    <div>
      <div className="pf-card p-3 p-md-4 mb-3">
        <h6 className="fw-bold mb-2">Assign Employee to Project</h6>
        <form className="row g-2 align-items-center" onSubmit={handleAssign}>
          <div className="col-md-4">
            <select className="form-select form-select-sm" value={projectId || projects[0]?.id || ''} onChange={(e) => setProjectId(e.target.value)} disabled={projects.length === 0}>
              {projects.length === 0 && <option value="">No projects yet</option>}
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
            </select>
          </div>
          <div className="col-md-4">
            <select className="form-select form-select-sm" value={userId} onChange={(e) => setUserId(e.target.value)} required>
              <option value="">Select employee...</option>
              {team.map((m) => <option key={m.userId} value={m.userId}>{m.fullName} ({m.orgRole})</option>)}
            </select>
          </div>
          <div className="col-md-2">
            <select className="form-select form-select-sm" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="EMPLOYEE">Employee</option>
              <option value="TEAM_MEMBER">Team Member</option>
              <option value="PROJECT_MANAGER">Project Manager</option>
            </select>
          </div>
          <div className="col-md-2 d-grid">
            <button type="submit" className="btn pf-btn-primary btn-sm" disabled={projects.length === 0}>Assign</button>
          </div>
        </form>
      </div>

      <div className="pf-card p-3">
        <h6 className="fw-bold mb-3">Team Workload ({team.length})</h6>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead><tr><th>Member</th><th>Org Role</th><th>Projects</th><th>Open</th><th>In Progress</th><th>Blocked</th><th>Completed</th><th /></tr></thead>
            <tbody>
              {team.map((m) => (
                <tr key={m.userId}>
                  <td>
                    <div className="fw-semibold">{m.fullName}</div>
                    <div style={{ fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>{m.jobTitle || m.email}</div>
                  </td>
                  <td><span className="pf-pill-muted">{String(m.orgRole).replace(/_/g, ' ')}</span></td>
                  <td className="pf-tabular">{m.assignedProjects}</td>
                  <td className="pf-tabular">{m.openTasks}</td>
                  <td className="pf-tabular">{m.inProgressTasks}</td>
                  <td className="pf-tabular">{m.blockedTasks > 0 ? <span className="pf-pill-danger">{m.blockedTasks}</span> : 0}</td>
                  <td className="pf-tabular">{m.completedTasks}</td>
                  <td className="text-end">
                    {(projectId || projects[0]?.id) && (
                      <button type="button" className="btn pf-btn-ghost btn-sm py-0 px-2" onClick={() => onRemoveMember(projectId || projects[0].id, m.userId)}>
                        Remove from selected
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function PmTasksSection({ tasks, projects, team, onCreateTask, onReviewTask }) {
  const [statusFilter, setStatusFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [reviewingTask, setReviewingTask] = useState(null);
  const [reviewComment, setReviewComment] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ projectId: '', title: '', description: '', assigneeId: '', priority: 'MEDIUM', startDate: '', dueDate: '' });

  const filtered = useMemo(() => tasks.filter((t) => {
    if (statusFilter && t.status !== statusFilter) return false;
    if (projectFilter && t.projectId !== projectFilter) return false;
    return true;
  }), [tasks, statusFilter, projectFilter]);

  const handleCreate = async (e) => {
    e.preventDefault();
    const ok = await onCreateTask({
      ...form,
      projectId: form.projectId || projects[0]?.id,
      assigneeId: form.assigneeId || null,
      startDate: form.startDate || null,
      dueDate: form.dueDate || null,
    });
    if (ok) {
      setShowCreate(false);
      setForm({ projectId: '', title: '', description: '', assigneeId: '', priority: 'MEDIUM', startDate: '', dueDate: '' });
    }
  };

  const handleReview = async (decision) => {
    if (!reviewingTask) return;
    const ok = await onReviewTask(reviewingTask.id, { decision, comment: reviewComment.trim() });
    if (ok) {
      setReviewingTask(null);
      setReviewComment('');
    }
  };

  return (
    <div>
      <div className="pf-card p-3 mb-3">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div className="d-flex flex-wrap gap-2">
            <select className="form-select form-select-sm" style={{ width: 170 }} value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
              <option value="">All Projects</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select className="form-select form-select-sm" style={{ width: 170 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              {['TODO', 'ASSIGNED', 'IN_PROGRESS', 'BLOCKED', 'SUBMITTED', 'IN_REVIEW', 'REVISION_REQUIRED', 'COMPLETED', 'CANCELLED'].map((s) => (
                <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </div>
          <button type="button" className="btn pf-btn-primary btn-sm px-3" disabled={projects.length === 0} onClick={() => setShowCreate((v) => !v)}>
            <i className="bi bi-plus-lg me-1" /> Create &amp; Assign Task
          </button>
        </div>
      </div>

      {showCreate && (
        <div className="pf-card p-3 p-md-4 mb-3">
          <h6 className="fw-bold mb-3">Create Task</h6>
          <form onSubmit={handleCreate}>
            <div className="row g-2">
              <div className="col-md-4">
                <label className="form-label small fw-medium">Project *</label>
                <select className="form-select form-select-sm" value={form.projectId || projects[0]?.id || ''} onChange={(e) => setForm({ ...form, projectId: e.target.value })} required>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="col-md-5">
                <label className="form-label small fw-medium">Task Title *</label>
                <input className="form-control form-control-sm" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-medium">Priority</label>
                <select className="form-select form-select-sm" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-medium">Assign Employee</label>
                <select className="form-select form-select-sm" value={form.assigneeId} onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}>
                  <option value="">Unassigned</option>
                  {team.map((m) => <option key={m.userId} value={m.userId}>{m.fullName}</option>)}
                </select>
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-medium">Start Date</label>
                <input type="date" className="form-control form-control-sm" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-medium">Due Date</label>
                <input type="date" className="form-control form-control-sm" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
              </div>
              <div className="col-12">
                <textarea className="form-control form-control-sm" rows={2} placeholder="Task description..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
            </div>
            <div className="d-flex justify-content-end gap-2 mt-3">
              <button type="button" className="btn pf-btn-ghost btn-sm" onClick={() => setShowCreate(false)}>Cancel</button>
              <button type="submit" className="btn pf-btn-primary btn-sm px-4">Create Task</button>
            </div>
          </form>
        </div>
      )}

      {reviewingTask && (
        <div className="pf-card p-3 p-md-4 mb-3" style={{ borderColor: 'var(--pf-gold)' }}>
          <h6 className="fw-bold mb-1">Review Submission: {reviewingTask.title}</h6>
          <div className="small mb-2" style={{ color: 'var(--pf-text-muted)' }}>
            Submitted by {reviewingTask.assigneeName} · {reviewingTask.submissionNote || 'No submission note provided.'}
          </div>
          <textarea className="form-control form-control-sm mb-2" rows={2} placeholder="Add review comment or revision instructions..." value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} />
          <div className="d-flex flex-wrap gap-2">
            <button type="button" className="btn pf-btn-primary btn-sm" onClick={() => handleReview('APPROVED')}>Approve &amp; Complete</button>
            <button type="button" className="btn pf-btn-accent btn-sm" onClick={() => handleReview('REVISION_REQUIRED')}>Request Revision</button>
            <button type="button" className="btn pf-btn-ghost btn-sm" onClick={() => handleReview('REJECTED')}>Reject</button>
            <button type="button" className="btn pf-btn-ghost btn-sm ms-auto" onClick={() => setReviewingTask(null)}>Close</button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState icon="bi-list-task" title="No tasks found" description="Create and assign tasks to track execution and review submissions." />
      ) : (
        <div className="pf-card p-3">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead><tr><th>Task</th><th>Project</th><th>Assignee</th><th>Priority</th><th>Status</th><th>Due</th><th>Progress</th><th /></tr></thead>
              <tbody>
                {filtered.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <div className="fw-semibold">{t.title}</div>
                      {t.blockerReason && <div style={{ fontSize: '0.67rem', color: '#991b1b' }}>Blocker: {t.blockerReason}</div>}
                    </td>
                    <td>{t.projectName}</td>
                    <td>{t.assigneeName}</td>
                    <td><PriorityBadge value={t.priority} /></td>
                    <td><StatusBadge value={t.overdue ? 'OVERDUE' : t.status} /></td>
                    <td>{t.dueDate ? formatDate(t.dueDate) : '—'}</td>
                    <td className="pf-tabular">{t.progressPercent}%</td>
                    <td className="text-end">
                      {(t.status === 'SUBMITTED' || t.status === 'IN_REVIEW') && (
                        <button type="button" className="btn pf-btn-accent btn-sm py-0 px-3" onClick={() => setReviewingTask(t)}>
                          Review
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function PmMilestonesSection({ projects, selectedProjectId, onSelectProject, milestones, team, onCreateMilestone, onUpdateStatus }) {
  const [form, setForm] = useState({ title: '', description: '', dueDate: '', responsibleUserId: '', mandatory: true });

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    const ok = await onCreateMilestone(selectedProjectId, {
      ...form,
      dueDate: form.dueDate || null,
      responsibleUserId: form.responsibleUserId || null,
    });
    if (ok) setForm({ title: '', description: '', dueDate: '', responsibleUserId: '', mandatory: true });
  };

  return (
    <div>
      <div className="pf-card p-3 mb-3">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <label className="small fw-semibold mb-0">Project:</label>
          <select className="form-select form-select-sm" style={{ maxWidth: 280 }} value={selectedProjectId} onChange={(e) => onSelectProject(e.target.value)}>
            {projects.length === 0 && <option value="">No projects</option>}
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
          </select>
        </div>
      </div>

      {selectedProjectId && (
        <div className="pf-card p-3 p-md-4 mb-3">
          <h6 className="fw-bold mb-2">Add Milestone</h6>
          <form className="row g-2 align-items-end" onSubmit={handleCreate}>
            <div className="col-md-4">
              <label className="form-label small fw-medium">Title *</label>
              <input className="form-control form-control-sm" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-medium">Due Date</label>
              <input type="date" className="form-control form-control-sm" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-medium">Responsible</label>
              <select className="form-select form-select-sm" value={form.responsibleUserId} onChange={(e) => setForm({ ...form, responsibleUserId: e.target.value })}>
                <option value="">Unassigned</option>
                {team.map((m) => <option key={m.userId} value={m.userId}>{m.fullName}</option>)}
              </select>
            </div>
            <div className="col-md-1">
              <div className="form-check">
                <input id="ms-mandatory" className="form-check-input" type="checkbox" checked={form.mandatory} onChange={(e) => setForm({ ...form, mandatory: e.target.checked })} />
                <label className="form-check-label small" htmlFor="ms-mandatory">Req</label>
              </div>
            </div>
            <div className="col-md-2 d-grid">
              <button type="submit" className="btn pf-btn-primary btn-sm">Add</button>
            </div>
          </form>
        </div>
      )}

      {milestones.length === 0 ? (
        <EmptyState icon="bi-flag" title="No milestones yet" description="Mandatory milestones must be completed before marking a project COMPLETED." />
      ) : (
        <div className="pf-card p-3">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead><tr><th>Milestone</th><th>Responsible</th><th>Due Date</th><th>Mandatory</th><th>Status</th><th /></tr></thead>
              <tbody>
                {milestones.map((m) => (
                  <tr key={m.id}>
                    <td className="fw-semibold">{m.title}</td>
                    <td>{m.responsibleName || '—'}</td>
                    <td style={{ color: m.delayed ? '#991b1b' : 'inherit' }}>{m.dueDate ? formatDate(m.dueDate) : '—'}{m.delayed ? ' (Delayed)' : ''}</td>
                    <td>{m.mandatory ? <span className="pf-pill-gold">Mandatory</span> : <span className="pf-pill-muted">Optional</span>}</td>
                    <td><StatusBadge value={m.status} /></td>
                    <td className="text-end">
                      {m.status !== 'COMPLETED' && (
                        <button type="button" className="btn pf-btn-primary btn-sm py-0 px-3" onClick={() => onUpdateStatus(m.id, 'COMPLETED')}>
                          Mark Completed
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function PmDeliverablesSection({ projects, selectedProjectId, onSelectProject, deliverables, onCreateDeliverable, onSubmitDeliverable, onReviewDeliverable }) {
  const [form, setForm] = useState({ title: '', description: '' });
  const [noteMap, setNoteMap] = useState({});

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    const ok = await onCreateDeliverable(selectedProjectId, form);
    if (ok) setForm({ title: '', description: '' });
  };

  return (
    <div>
      <div className="pf-card p-3 mb-3">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <label className="small fw-semibold mb-0">Project:</label>
          <select className="form-select form-select-sm" style={{ maxWidth: 280 }} value={selectedProjectId} onChange={(e) => onSelectProject(e.target.value)}>
            {projects.length === 0 && <option value="">No projects</option>}
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
          </select>
        </div>
      </div>

      {selectedProjectId && (
        <div className="pf-card p-3 p-md-4 mb-3">
          <h6 className="fw-bold mb-2">Create Deliverable</h6>
          <form className="row g-2 align-items-end" onSubmit={handleCreate}>
            <div className="col-md-4">
              <input className="form-control form-control-sm" placeholder="Deliverable title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </div>
            <div className="col-md-6">
              <input className="form-control form-control-sm" placeholder="Description..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="col-md-2 d-grid">
              <button type="submit" className="btn pf-btn-primary btn-sm">Create</button>
            </div>
          </form>
        </div>
      )}

      {deliverables.length === 0 ? (
        <EmptyState icon="bi-box-seam" title="No deliverables yet" description="Prepare final deliverables here to submit to clients or partner organizations." />
      ) : (
        <div className="d-flex flex-column gap-3">
          {deliverables.map((d) => (
            <div key={d.id} className="pf-card p-3 p-md-4">
              <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                <div>
                  <h6 className="fw-bold mb-1">{d.title}</h6>
                  <div className="small" style={{ color: 'var(--pf-text-muted)' }}>{d.description || 'No description'}</div>
                </div>
                <StatusBadge value={d.reviewStatus} />
              </div>
              <div className="d-flex flex-wrap gap-2 align-items-center mt-2">
                <input
                  className="form-control form-control-sm"
                  style={{ maxWidth: 280 }}
                  placeholder="Submission or review note..."
                  value={noteMap[d.id] || ''}
                  onChange={(e) => setNoteMap({ ...noteMap, [d.id]: e.target.value })}
                />
                {d.reviewStatus !== 'APPROVED' && (
                  <>
                    <button type="button" className="btn pf-btn-accent btn-sm" onClick={() => onSubmitDeliverable(d.id, noteMap[d.id] || '')}>Submit Final</button>
                    <button type="button" className="btn pf-btn-primary btn-sm" onClick={() => onReviewDeliverable(d.id, { decision: 'APPROVED', comment: noteMap[d.id] || '' })}>Approve</button>
                    <button type="button" className="btn pf-btn-ghost btn-sm" onClick={() => onReviewDeliverable(d.id, { decision: 'REVISION_REQUIRED', comment: noteMap[d.id] || '' })}>Revision</button>
                  </>
                )}
              </div>
              {(d.reviews || []).length > 0 && (
                <div className="mt-3 pt-2 border-top" style={{ borderColor: 'var(--pf-border)' }}>
                  <div className="fw-semibold mb-1" style={{ fontSize: '0.7rem', color: 'var(--pf-text-muted)' }}>Review History</div>
                  {d.reviews.map((r) => (
                    <div key={r.id} style={{ fontSize: '0.71rem', color: 'var(--pf-text-muted)' }}>
                      <strong>{r.reviewerName}</strong> · <span className="fw-semibold">{r.decision}</span> · {r.comment || '—'} · {formatDateTime(r.createdAt)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
