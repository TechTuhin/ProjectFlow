import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, PriorityBadge, StatusBadge } from '../../components/UiBits';
import { employeeApi } from '../../api/services';
import { extractErrorMessage } from '../../api/axiosClient';
import { formatDate, formatDateTime, formatFileSize } from '../../utils/formatters';

const STATUS_OPTIONS = [
  'TODO',
  'ASSIGNED',
  'IN_PROGRESS',
  'BLOCKED',
  'SUBMITTED',
  'REVISION_REQUIRED',
  'COMPLETED',
];

function triggerBlobDownload(blob, fileName) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName || 'download';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export function MyProjectsSection({ projects, selectedProject, onSelectProject, onCloseDetail, onOpenTask }) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name?.toLowerCase().includes(q) ||
        p.code?.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q)
    );
  }, [projects, search]);

  const handleDownload = async (file) => {
    try {
      const res = await employeeApi.downloadFile(file.taskId, file.id);
      triggerBlobDownload(res.data, file.fileName);
    } catch {
      // handled silently if deleted/unauthorized
    }
  };

  if (selectedProject) {
    return (
      <div>
        <button type="button" className="btn pf-btn-ghost btn-sm mb-3" onClick={onCloseDetail}>
          <i className="bi bi-arrow-left me-1" /> Back to My Projects
        </button>

        <div className="pf-card p-3 p-md-4 mb-3">
          <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
            <div>
              <span className="pf-pill-muted me-2">{selectedProject.code}</span>
              <StatusBadge value={selectedProject.status} />
              <h5 className="fw-bold mt-2 mb-1">{selectedProject.name}</h5>
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>
                {selectedProject.description || 'No description provided for this project.'}
              </p>
            </div>
            <div className="text-end">
              <PriorityBadge value={selectedProject.priority} />
              <div className="mt-2 small" style={{ color: selectedProject.overdue ? '#991b1b' : 'var(--pf-text-muted)', fontSize: '0.73rem' }}>
                {selectedProject.deadline ? `Deadline: ${formatDate(selectedProject.deadline)}` : 'No deadline set'}
              </div>
            </div>
          </div>

          <div className="mt-3">
            <div className="d-flex justify-content-between small mb-1">
              <span style={{ color: 'var(--pf-text-muted)' }}>Overall Progress ({selectedProject.completedTasks}/{selectedProject.totalTasks} tasks done)</span>
              <span className="fw-bold pf-tabular">{selectedProject.progressPercent}%</span>
            </div>
            <div className="progress" style={{ height: 7 }}>
              <div className="progress-bar" style={{ width: `${selectedProject.progressPercent}%` }} />
            </div>
          </div>

          <div className="row g-3 mt-2 pt-2 border-top" style={{ borderColor: 'var(--pf-border)' }}>
            <div className="col-md-4">
              <div className="pf-kpi-label" style={{ fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>Project Manager</div>
              <div className="fw-semibold" style={{ fontSize: '0.8rem' }}>{selectedProject.projectManagerName || 'Unassigned'}</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--pf-text-muted)' }}>{selectedProject.projectManagerEmail || ''}</div>
            </div>
            <div className="col-md-4">
              <div className="pf-kpi-label" style={{ fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>Organization</div>
              <div className="fw-semibold" style={{ fontSize: '0.8rem' }}>{selectedProject.organizationName}</div>
            </div>
            <div className="col-md-4">
              <div className="pf-kpi-label" style={{ fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>Quick Access</div>
              <Link to="/chat" className="btn pf-btn-ghost btn-sm mt-1">
                <i className="bi bi-chat-dots me-1" /> Team Discussion
              </Link>
            </div>
          </div>
        </div>

        <div className="row g-3">
          <div className="col-lg-7">
            <div className="pf-card p-3 p-md-4 h-100">
              <h6 className="fw-bold mb-3">My Tasks in this Project ({selectedProject.myTasks?.length || 0})</h6>
              {(!selectedProject.myTasks || selectedProject.myTasks.length === 0) ? (
                <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No tasks assigned to you in this project yet.</p>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead><tr><th>Task</th><th>Status</th><th>Due</th><th>Progress</th></tr></thead>
                    <tbody>
                      {selectedProject.myTasks.map((t) => (
                        <tr key={t.id} style={{ cursor: 'pointer' }} onClick={() => onOpenTask(t.id)}>
                          <td className="fw-semibold">{t.title}</td>
                          <td><StatusBadge value={t.status} /></td>
                          <td>{formatDate(t.dueDate)}</td>
                          <td className="pf-tabular">{t.progressPercent}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
          <div className="col-lg-5">
            <div className="pf-card p-3 p-md-4 mb-3">
              <h6 className="fw-bold mb-3">Team Members ({selectedProject.members?.length || 0})</h6>
              <div className="d-flex flex-column gap-2">
                {(selectedProject.members || []).map((m) => (
                  <div key={m.userId} className="d-flex justify-content-between align-items-center py-1 border-bottom" style={{ borderColor: 'var(--pf-border)', fontSize: '0.77rem' }}>
                    <div>
                      <div className="fw-semibold">{m.fullName}</div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--pf-text-muted)' }}>{m.jobTitle || m.email}</div>
                    </div>
                    <span className="pf-pill-muted">{String(m.projectRole || '').replace(/_/g, ' ')}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="pf-card p-3 p-md-4">
              <h6 className="fw-bold mb-3">Authorized Documents ({selectedProject.files?.length || 0})</h6>
              {(!selectedProject.files || selectedProject.files.length === 0) ? (
                <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No documents uploaded to this project yet.</p>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {selectedProject.files.map((f) => (
                    <div key={f.id} className="d-flex justify-content-between align-items-center gap-2 py-1 border-bottom" style={{ borderColor: 'var(--pf-border)', fontSize: '0.76rem' }}>
                      <div className="min-width-0">
                        <div className="fw-medium text-truncate">{f.fileName}</div>
                        <div style={{ fontSize: '0.66rem', color: 'var(--pf-text-muted)' }}>{formatFileSize(f.fileSize)} · {f.taskTitle}</div>
                      </div>
                      <button type="button" className="btn pf-btn-ghost btn-sm py-0 px-2" onClick={() => handleDownload(f)}>
                        <i className="bi bi-download" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <input
          type="search"
          className="form-control form-control-sm"
          style={{ maxWidth: 280 }}
          placeholder="Search assigned projects..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span className="pf-pill-muted">{filtered.length} assigned project{filtered.length === 1 ? '' : 's'}</span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="bi-folder2" title="No assigned projects" description="Projects you are added to by a Project Manager or Admin will appear here." />
      ) : (
        <div className="row g-3">
          {filtered.map((p) => (
            <div key={p.id} className="col-md-6 col-xl-4">
              <div className="pf-card pf-card-hover p-3 h-100 d-flex flex-column justify-content-between">
                <div>
                  <div className="d-flex justify-content-between align-items-center gap-1 mb-2">
                    <span className="pf-pill-muted">{p.code}</span>
                    <PriorityBadge value={p.priority} />
                  </div>
                  <h6 className="fw-bold mb-1">{p.name}</h6>
                  <p className="small mb-3" style={{ color: 'var(--pf-text-muted)', fontSize: '0.75rem' }}>
                    {p.description || 'No description provided.'}
                  </p>
                </div>
                <div>
                  <div className="d-flex justify-content-between small mb-1" style={{ fontSize: '0.71rem' }}>
                    <span style={{ color: 'var(--pf-text-muted)' }}>PM: {p.projectManagerName || 'Unassigned'}</span>
                    <span className="fw-bold pf-tabular">{p.progressPercent}%</span>
                  </div>
                  <div className="progress mb-2" style={{ height: 5 }}>
                    <div className="progress-bar" style={{ width: `${p.progressPercent}%` }} />
                  </div>
                  <div className="d-flex justify-content-between align-items-center" style={{ fontSize: '0.7rem', color: 'var(--pf-text-muted)' }}>
                    <span>{p.myCompletedTaskCount}/{p.myTaskCount} my tasks · {p.deadline ? formatDate(p.deadline) : 'No due date'}</span>
                    <button type="button" className="btn pf-btn-primary btn-sm py-0 px-3" onClick={() => onSelectProject(p.id)}>
                      Open
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MyTasksSection({
  tasks,
  projects,
  selectedTask,
  onSelectTask,
  onCloseTask,
  onTaskUpdated,
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');

  const [progressDraft, setProgressDraft] = useState(0);
  const [blockerText, setBlockerText] = useState('');
  const [submissionNote, setSubmissionNote] = useState('');
  const [commentText, setCommentText] = useState('');
  const [uploadFileObj, setUploadFileObj] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (statusFilter && t.status !== statusFilter) return false;
      if (priorityFilter && t.priority !== priorityFilter) return false;
      if (projectFilter && t.projectId !== projectFilter) return false;
      if (q && !t.title?.toLowerCase().includes(q) && !t.description?.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, search, statusFilter, priorityFilter, projectFilter]);

  const openTask = (taskId) => {
    setActionErr('');
    setActionMsg('');
    setBlockerText('');
    setSubmissionNote('');
    onSelectTask(taskId);
  };

  const runTaskAction = async (fn, msg) => {
    setBusy(true);
    setActionErr('');
    setActionMsg('');
    try {
      const updated = await fn();
      setActionMsg(msg);
      await onTaskUpdated(selectedTask?.id, updated);
    } catch (err) {
      setActionErr(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async (att) => {
    try {
      const res = await employeeApi.downloadFile(selectedTask.id, att.id);
      triggerBlobDownload(res.data, att.fileName);
    } catch (err) {
      setActionErr(extractErrorMessage(err));
    }
  };

  if (selectedTask) {
    const currentProgress = progressDraft || selectedTask.progressPercent || 0;
    const isCompleted = selectedTask.status === 'COMPLETED' || selectedTask.status === 'DONE';
    return (
      <div>
        <button type="button" className="btn pf-btn-ghost btn-sm mb-3" onClick={onCloseTask}>
          <i className="bi bi-arrow-left me-1" /> Back to My Tasks
        </button>

        {actionErr && <div className="alert alert-danger py-2 small rounded-3">{actionErr}</div>}
        {actionMsg && <div className="alert alert-success py-2 small rounded-3">{actionMsg}</div>}

        <div className="row g-3">
          <div className="col-lg-8">
            <div className="pf-card p-3 p-md-4 mb-3">
              <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                <div>
                  <span className="pf-pill-muted me-2">{selectedTask.projectName}</span>
                  <PriorityBadge value={selectedTask.priority} />
                  <h5 className="fw-bold mt-2 mb-1">{selectedTask.title}</h5>
                </div>
                <StatusBadge value={selectedTask.status} />
              </div>

              <p className="small mb-3" style={{ color: 'var(--pf-text-muted)' }}>
                {selectedTask.description || 'No description provided.'}
              </p>

              {selectedTask.revisionNote && (
                <div className="p-2 px-3 rounded-3 mb-3 small" style={{ background: 'var(--pf-gold-soft)', border: '1px solid rgba(201,154,46,0.4)' }}>
                  <strong>Revision requested:</strong> {selectedTask.revisionNote}
                </div>
              )}
              {selectedTask.blockerReason && (
                <div className="p-2 px-3 rounded-3 mb-3 small" style={{ background: 'rgba(153,27,27,0.08)', border: '1px solid rgba(153,27,27,0.22)' }}>
                  <strong>Blocker reported:</strong> {selectedTask.blockerReason}
                </div>
              )}
              {selectedTask.submissionNote && (
                <div className="p-2 px-3 rounded-3 mb-3 small" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                  <strong>Last submission ({formatDateTime(selectedTask.submittedAt)}):</strong> {selectedTask.submissionNote}
                </div>
              )}

              <div className="row g-2 small pt-2 border-top" style={{ borderColor: 'var(--pf-border)', fontSize: '0.75rem' }}>
                <div className="col-6 col-md-3">
                  <div style={{ color: 'var(--pf-text-muted)' }}>Assigned By</div>
                  <div className="fw-semibold">{selectedTask.assignedByName || 'Manager'}</div>
                </div>
                <div className="col-6 col-md-3">
                  <div style={{ color: 'var(--pf-text-muted)' }}>Start Date</div>
                  <div className="fw-semibold">{selectedTask.startDate ? formatDate(selectedTask.startDate) : '—'}</div>
                </div>
                <div className="col-6 col-md-3">
                  <div style={{ color: 'var(--pf-text-muted)' }}>Due Date</div>
                  <div className="fw-semibold" style={{ color: selectedTask.overdue ? '#991b1b' : 'inherit' }}>
                    {selectedTask.dueDate ? formatDate(selectedTask.dueDate) : '—'}
                  </div>
                </div>
                <div className="col-6 col-md-3">
                  <div style={{ color: 'var(--pf-text-muted)' }}>Task ID</div>
                  <div className="fw-semibold text-truncate" title={selectedTask.id}>{selectedTask.id.slice(0, 8)}</div>
                </div>
              </div>
            </div>

            {/* Comments */}
            <div className="pf-card p-3 p-md-4 mb-3">
              <h6 className="fw-bold mb-3">Comments ({selectedTask.comments?.length || 0})</h6>
              <div className="d-flex flex-column gap-2 mb-3">
                {(selectedTask.comments || []).map((c) => (
                  <div key={c.id} className="p-2 px-3 rounded-3" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="d-flex justify-content-between" style={{ fontSize: '0.71rem' }}>
                      <strong>{c.authorName}</strong>
                      <span style={{ color: 'var(--pf-text-muted)' }}>{formatDateTime(c.createdAt)}</span>
                    </div>
                    <div className="small mt-1">{c.content}</div>
                  </div>
                ))}
                {(!selectedTask.comments || selectedTask.comments.length === 0) && (
                  <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No comments yet.</p>
                )}
              </div>
              <form
                className="d-flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!commentText.trim()) return;
                  runTaskAction(async () => {
                    await employeeApi.addComment(selectedTask.id, commentText.trim());
                    setCommentText('');
                  }, 'Comment posted.');
                }}
              >
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Write a comment or update..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                />
                <button type="submit" className="btn pf-btn-primary btn-sm px-3" disabled={busy}>
                  Send
                </button>
              </form>
            </div>

            {/* Attachments */}
            <div className="pf-card p-3 p-md-4">
              <h6 className="fw-bold mb-3">Attachments ({selectedTask.attachments?.length || 0})</h6>
              <div className="d-flex flex-column gap-2 mb-3">
                {(selectedTask.attachments || []).map((a) => (
                  <div key={a.id} className="d-flex justify-content-between align-items-center py-1 border-bottom" style={{ borderColor: 'var(--pf-border)', fontSize: '0.77rem' }}>
                    <div>
                      <i className="bi bi-paperclip me-1" />
                      <strong>{a.fileName}</strong>{' '}
                      <span style={{ color: 'var(--pf-text-muted)' }}>({formatFileSize(a.fileSize)})</span>
                    </div>
                    <button type="button" className="btn pf-btn-ghost btn-sm py-0 px-2" onClick={() => handleDownload(a)}>
                      Download
                    </button>
                  </div>
                ))}
              </div>
              <form
                className="d-flex flex-wrap gap-2 align-items-center"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!uploadFileObj) return;
                  runTaskAction(async () => {
                    await employeeApi.uploadFile(selectedTask.id, uploadFileObj);
                    setUploadFileObj(null);
                  }, 'File uploaded securely.');
                }}
              >
                <input
                  type="file"
                  className="form-control form-control-sm"
                  style={{ maxWidth: 320 }}
                  onChange={(e) => setUploadFileObj(e.target.files?.[0] || null)}
                />
                <button type="submit" className="btn pf-btn-ghost btn-sm" disabled={busy || !uploadFileObj}>
                  <i className="bi bi-upload me-1" /> Upload File
                </button>
              </form>
            </div>
          </div>

          {/* Right: Workflow Controls */}
          <div className="col-lg-4">
            <div className="pf-card p-3 p-md-4 mb-3">
              <h6 className="fw-bold mb-3">Task Actions</h6>
              {!isCompleted && (
                <div className="d-grid gap-2 mb-3">
                  <button
                    type="button"
                    className="btn pf-btn-primary btn-sm"
                    disabled={busy || selectedTask.status === 'IN_PROGRESS'}
                    onClick={() =>
                      runTaskAction(
                        () => employeeApi.updateTaskStatus(selectedTask.id, { status: 'IN_PROGRESS', progressPercent: Math.max(selectedTask.progressPercent || 0, 25) }),
                        'Task started and moved to In Progress.'
                      )
                    }
                  >
                    <i className="bi bi-play-fill me-1" /> Start Task
                  </button>
                </div>
              )}

              <div className="mb-3">
                <label className="form-label small fw-semibold d-flex justify-content-between">
                  <span>Progress</span>
                  <span className="pf-tabular">{currentProgress}%</span>
                </label>
                <input
                  type="range"
                  className="form-range"
                  min={0}
                  max={100}
                  step={5}
                  value={currentProgress}
                  onChange={(e) => setProgressDraft(Number(e.target.value))}
                  disabled={isCompleted}
                />
                {!isCompleted && (
                  <button
                    type="button"
                    className="btn pf-btn-ghost btn-sm w-100 mt-1"
                    disabled={busy}
                    onClick={() =>
                      runTaskAction(
                        () =>
                          employeeApi.updateTaskStatus(selectedTask.id, {
                            status: selectedTask.status === 'TODO' || selectedTask.status === 'ASSIGNED' ? 'IN_PROGRESS' : selectedTask.status,
                            progressPercent: currentProgress,
                          }),
                        'Task progress updated.'
                      )
                    }
                  >
                    Save Progress
                  </button>
                )}
              </div>

              {!isCompleted && (
                <>
                  <hr style={{ borderColor: 'var(--pf-border)' }} />
                  <h6 className="fw-bold mb-2">Report Blocker</h6>
                  <textarea
                    className="form-control form-control-sm mb-2"
                    rows={2}
                    placeholder="Describe what is blocking this task..."
                    value={blockerText}
                    onChange={(e) => setBlockerText(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn pf-btn-ghost btn-sm w-100 mb-3"
                    disabled={busy || !blockerText.trim()}
                    onClick={() =>
                      runTaskAction(
                        () => employeeApi.updateTaskStatus(selectedTask.id, { status: 'BLOCKED', blockerReason: blockerText.trim() }),
                        'Blocker reported to Project Manager.'
                      )
                    }
                  >
                    <i className="bi bi-exclamation-octagon me-1" /> Mark as Blocked
                  </button>

                  <hr style={{ borderColor: 'var(--pf-border)' }} />
                  <h6 className="fw-bold mb-2">Submit Deliverable</h6>
                  <textarea
                    className="form-control form-control-sm mb-2"
                    rows={3}
                    placeholder="Summary of completed work for manager review..."
                    value={submissionNote}
                    onChange={(e) => setSubmissionNote(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn pf-btn-accent btn-sm w-100"
                    disabled={busy}
                    onClick={() =>
                      runTaskAction(
                        () => employeeApi.submitTask(selectedTask.id, submissionNote.trim()),
                        'Deliverable submitted for Project Manager review.'
                      )
                    }
                  >
                    <i className="bi bi-send-check me-1" /> Submit for Review
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="pf-card p-3 mb-3">
        <div className="row g-2 align-items-center">
          <div className="col-md-4">
            <input
              type="search"
              className="form-control form-control-sm"
              placeholder="Search tasks..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="col-6 col-md-3">
            <select className="form-select form-select-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </div>
          <div className="col-6 col-md-2">
            <select className="form-select form-select-sm" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
              <option value="">All Priorities</option>
              {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <select className="form-select form-select-sm" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="bi-list-check" title="No matching tasks" description="Assigned tasks matching your current filters will appear here." />
      ) : (
        <div className="pf-card p-3">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Project</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Due Date</th>
                  <th>Progress</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <button
                        type="button"
                        className="btn btn-link p-0 text-start text-decoration-none fw-semibold"
                        style={{ color: 'var(--pf-text)', fontSize: '0.8rem' }}
                        onClick={() => openTask(t.id)}
                      >
                        {t.title}
                      </button>
                      <div style={{ fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>
                        <i className="bi bi-paperclip me-1" />{t.attachmentCount || 0} · <i className="bi bi-chat-left-text mx-1" />{t.commentCount || 0}
                      </div>
                    </td>
                    <td>{t.projectName}</td>
                    <td><PriorityBadge value={t.priority} /></td>
                    <td><StatusBadge value={t.overdue ? 'OVERDUE' : t.status} /></td>
                    <td style={{ color: t.overdue ? '#991b1b' : 'inherit' }}>{t.dueDate ? formatDate(t.dueDate) : '—'}</td>
                    <td style={{ minWidth: 90 }}>
                      <div className="progress" style={{ height: 5 }}>
                        <div className="progress-bar" style={{ width: `${t.progressPercent}%` }} />
                      </div>
                    </td>
                    <td className="text-end">
                      <button type="button" className="btn pf-btn-ghost btn-sm py-0 px-2" onClick={() => openTask(t.id)}>
                        Open
                      </button>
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
