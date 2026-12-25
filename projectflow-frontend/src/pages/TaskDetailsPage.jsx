import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { orgApi, taskApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosClient';
import { LoadingSpinner, PriorityBadge, StatusBadge } from '../components/UiBits';
import { formatDate, formatDateTime, formatFileSize } from '../utils/formatters';

export default function TaskDetailsPage() {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const [task, setTask] = useState(null);
  const [projectTasks, setProjectTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [commentText, setCommentText] = useState('');
  const [depTaskId, setDepTaskId] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [t, hist] = await Promise.all([taskApi.get(taskId), taskApi.history(taskId)]);
      setTask(t);
      setHistory(hist || []);
      setEditForm({
        title: t.title,
        description: t.description || '',
        status: t.status,
        priority: t.priority,
        assigneeId: t.assigneeId || '',
        dueDate: t.dueDate || '',
      });
      const [siblings, mems] = await Promise.all([
        taskApi.listByProject(t.projectId),
        orgApi.members(t.organizationId),
      ]);
      setProjectTasks((siblings || []).filter((s) => s.id !== t.id));
      setMembers(mems || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    try {
      await taskApi.update(taskId, {
        ...editForm,
        assigneeId: editForm.assigneeId || null,
        dueDate: editForm.dueDate || null,
      });
      setEditMode(false);
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleAddSubtask = async (e) => {
    e.preventDefault();
    if (!subtaskTitle.trim()) return;
    try {
      await taskApi.addSubtask(taskId, { title: subtaskTitle.trim() });
      setSubtaskTitle('');
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleToggleSubtask = async (s) => {
    try {
      await taskApi.updateSubtask(taskId, s.id, { title: s.title, completed: !s.completed, assigneeId: s.assigneeId });
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      await taskApi.addComment(taskId, commentText.trim());
      setCommentText('');
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await taskApi.uploadAttachment(taskId, file);
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleDownload = async (a) => {
    try {
      const res = await taskApi.downloadAttachment(taskId, a.id);
      const url = URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', a.fileName);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleAddDep = async (e) => {
    e.preventDefault();
    if (!depTaskId) return;
    try {
      await taskApi.addDependency(taskId, { dependsOnTaskId: depTaskId, dependencyType: 'BLOCKS' });
      setDepTaskId('');
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleDeleteTask = async () => {
    try {
      await taskApi.remove(taskId);
      navigate(`/projects/${task.projectId}/board`);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner label="Loading task..." />;
  if (!task) return <div className="alert alert-danger">{error || 'Task not found'}</div>;

  return (
    <div>
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-4">
        <div>
          <Link to={`/projects/${task.projectId}/board`} className="small text-decoration-none">
            <i className="bi bi-arrow-left me-1" /> Back to Kanban Board
          </Link>
          <div className="d-flex align-items-center gap-2 mt-2">
            <StatusBadge value={task.status} />
            <PriorityBadge value={task.priority} />
          </div>
          <h3 className="fw-bold mt-2 mb-0">{task.title}</h3>
        </div>
        <div className="d-flex gap-2">
          <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setEditMode((v) => !v)}>
            {editMode ? 'Cancel Edit' : 'Edit Task'}
          </button>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={handleDeleteTask}>
            Delete
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger small">{error}</div>}

      <div className="row g-3">
        <div className="col-lg-8">
          <div className="pf-card p-4 mb-3">
            {editMode ? (
              <form onSubmit={handleSaveEdit}>
                <div className="mb-3">
                  <label className="form-label small fw-medium">Title</label>
                  <input className="form-control" value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} required />
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-medium">Description</label>
                  <textarea className="form-control" rows={4} value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} />
                </div>
                <div className="row g-2 mb-3">
                  <div className="col-md-3">
                    <select className="form-select form-select-sm" value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                      <option value="TODO">TODO</option>
                      <option value="IN_PROGRESS">IN PROGRESS</option>
                      <option value="IN_REVIEW">IN REVIEW</option>
                      <option value="DONE">DONE</option>
                    </select>
                  </div>
                  <div className="col-md-3">
                    <select className="form-select form-select-sm" value={editForm.priority} onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}>
                      <option value="LOW">LOW</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="HIGH">HIGH</option>
                      <option value="CRITICAL">CRITICAL</option>
                    </select>
                  </div>
                  <div className="col-md-3">
                    <select className="form-select form-select-sm" value={editForm.assigneeId} onChange={(e) => setEditForm({ ...editForm, assigneeId: e.target.value })}>
                      <option value="">Unassigned</option>
                      {members.map((m) => <option key={m.userId} value={m.userId}>{m.fullName}</option>)}
                    </select>
                  </div>
                  <div className="col-md-3">
                    <input type="date" className="form-control form-control-sm" value={editForm.dueDate} onChange={(e) => setEditForm({ ...editForm, dueDate: e.target.value })} />
                  </div>
                </div>
                <button type="submit" className="btn pf-btn-primary btn-sm">Save Changes</button>
              </form>
            ) : (
              <>
                <h6 className="fw-semibold">Description</h6>
                <p className="text-muted small mb-0" style={{ whiteSpace: 'pre-wrap' }}>
                  {task.description || 'No description provided. You can also generate one in the AI Assistant.'}
                </p>
              </>
            )}
          </div>

          <div className="pf-card p-4 mb-3">
            <h6 className="fw-semibold mb-3">Subtasks ({task.completedSubtaskCount}/{task.subtaskCount})</h6>
            <form onSubmit={handleAddSubtask} className="d-flex gap-2 mb-3">
              <input className="form-control form-control-sm" placeholder="Add subtask..." value={subtaskTitle} onChange={(e) => setSubtaskTitle(e.target.value)} />
              <button type="submit" className="btn pf-btn-primary btn-sm">Add</button>
            </form>
            {(task.subtasks || []).map((s) => (
              <div key={s.id} className="d-flex align-items-center justify-content-between py-2 border-bottom" style={{ borderColor: 'var(--pf-border)' }}>
                <div className="form-check mb-0">
                  <input className="form-check-input" type="checkbox" checked={s.completed} onChange={() => handleToggleSubtask(s)} id={`st-${s.id}`} />
                  <label className={`form-check-label small ${s.completed ? 'text-decoration-line-through text-muted' : ''}`} htmlFor={`st-${s.id}`}>
                    {s.title}
                  </label>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-link text-danger p-0"
                  onClick={() => taskApi.deleteSubtask(taskId, s.id).then(load).catch((err) => setError(extractErrorMessage(err)))}
                >
                  <i className="bi bi-trash" />
                </button>
              </div>
            ))}
          </div>

          <div className="pf-card p-4">
            <h6 className="fw-semibold mb-3">Comments</h6>
            <form onSubmit={handleAddComment} className="mb-3">
              <textarea
                className="form-control form-control-sm mb-2"
                rows={2}
                placeholder="Write a comment... Mention someone with @email@domain.com"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
              />
              <button type="submit" className="btn pf-btn-primary btn-sm">Post Comment</button>
            </form>
            {(task.comments || []).map((c) => (
              <div key={c.id} className="p-3 rounded-3 mb-2" style={{ background: 'var(--pf-surface-muted)' }}>
                <div className="d-flex justify-content-between small mb-1">
                  <strong>{c.authorName}</strong>
                  <span className="text-muted">{formatDateTime(c.createdAt)}</span>
                </div>
                <div className="small" style={{ whiteSpace: 'pre-wrap' }}>{c.content}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="col-lg-4">
          <div className="pf-card p-3 mb-3 small">
            <h6 className="fw-semibold mb-2">Metadata</h6>
            <div className="d-flex justify-content-between py-1"><span className="text-muted">Assignee</span><span>{task.assigneeName || 'Unassigned'}</span></div>
            <div className="d-flex justify-content-between py-1"><span className="text-muted">Reporter</span><span>{task.reporterName || '—'}</span></div>
            <div className="d-flex justify-content-between py-1"><span className="text-muted">Due Date</span><span>{formatDate(task.dueDate)}</span></div>
            <div className="d-flex justify-content-between py-1"><span className="text-muted">Created</span><span>{formatDateTime(task.createdAt)}</span></div>
          </div>

          <div className="pf-card p-3 mb-3">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h6 className="fw-semibold mb-0">Attachments</h6>
              <label className="btn btn-sm btn-outline-primary mb-0 py-0 px-2">
                Upload
                <input type="file" hidden onChange={handleUpload} />
              </label>
            </div>
            {(task.attachments || []).length === 0 ? (
              <div className="text-muted small">No attachments.</div>
            ) : (
              task.attachments.map((a) => (
                <div key={a.id} className="d-flex justify-content-between align-items-center py-1 small">
                  <button type="button" className="btn btn-link btn-sm p-0 text-truncate" onClick={() => handleDownload(a)}>
                    {a.fileName} ({formatFileSize(a.fileSize)})
                  </button>
                  <button
                    type="button"
                    className="btn btn-link btn-sm text-danger p-0"
                    onClick={() => taskApi.deleteAttachment(taskId, a.id).then(load).catch((err) => setError(extractErrorMessage(err)))}
                  >
                    <i className="bi bi-x-lg" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="pf-card p-3 mb-3">
            <h6 className="fw-semibold mb-2">Dependencies</h6>
            <form onSubmit={handleAddDep} className="d-flex gap-2 mb-2">
              <select className="form-select form-select-sm" value={depTaskId} onChange={(e) => setDepTaskId(e.target.value)}>
                <option value="">Blocked by...</option>
                {projectTasks.map((pt) => <option key={pt.id} value={pt.id}>{pt.title}</option>)}
              </select>
              <button type="submit" className="btn btn-sm pf-btn-primary">Add</button>
            </form>
            {(task.dependencies || []).map((d) => (
              <div key={d.id} className="d-flex justify-content-between align-items-center py-1 small">
                <Link to={`/tasks/${d.dependsOnTaskId}`} className="text-decoration-none text-truncate">
                  {d.dependsOnTitle}
                </Link>
                <button
                  type="button"
                  className="btn btn-link btn-sm text-danger p-0"
                  onClick={() => taskApi.removeDependency(taskId, d.dependsOnTaskId).then(load).catch((err) => setError(extractErrorMessage(err)))}
                >
                  <i className="bi bi-x-lg" />
                </button>
              </div>
            ))}
          </div>

          <div className="pf-card p-3">
            <h6 className="fw-semibold mb-2">Activity History</h6>
            <ul className="list-unstyled mb-0 small">
              {history.slice(0, 10).map((h) => (
                <li key={h.id} className="py-1 border-bottom" style={{ borderColor: 'var(--pf-border)' }}>
                  <div className="fw-medium">{h.action.replace(/_/g, ' ')}</div>
                  <div className="text-muted" style={{ fontSize: '0.72rem' }}>{formatDateTime(h.createdAt)}</div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
