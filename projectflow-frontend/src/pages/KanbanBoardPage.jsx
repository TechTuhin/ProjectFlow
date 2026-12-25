import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { orgApi, projectApi, taskApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosClient';
import { LoadingSpinner, PriorityBadge } from '../components/UiBits';
import { formatDate } from '../utils/formatters';

const COLUMNS = [
  { key: 'TODO', label: 'To Do' },
  { key: 'IN_PROGRESS', label: 'In Progress' },
  { key: 'IN_REVIEW', label: 'In Review' },
  { key: 'DONE', label: 'Done' },
];

export default function KanbanBoardPage() {
  const { projectId } = useParams();
  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draggedId, setDraggedId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    status: 'TODO',
    priority: 'MEDIUM',
    assigneeId: '',
    dueDate: '',
  });

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [proj, taskList] = await Promise.all([
        projectApi.get(projectId),
        taskApi.listByProject(projectId),
      ]);
      setProject(proj);
      setTasks(taskList || []);
      if (proj?.organizationId) {
        const mems = await orgApi.members(proj.organizationId);
        setMembers(mems || []);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const handleDrop = async (targetStatus) => {
    setDragOverCol(null);
    if (!draggedId) return;
    const task = tasks.find((t) => t.id === draggedId);
    setDraggedId(null);
    if (!task || task.status === targetStatus) return;

    const targetPos = tasks.filter((t) => t.status === targetStatus).length;
    // Optimistic UI move
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: targetStatus, position: targetPos } : t))
    );
    try {
      await taskApi.move(task.id, { status: targetStatus, position: targetPos });
      const fresh = await taskApi.listByProject(projectId);
      setTasks(fresh || []);
    } catch (err) {
      setError(extractErrorMessage(err));
      loadBoard();
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    try {
      await taskApi.create(projectId, {
        ...form,
        assigneeId: form.assigneeId || null,
        dueDate: form.dueDate || null,
      });
      setForm({ title: '', description: '', status: 'TODO', priority: 'MEDIUM', assigneeId: '', dueDate: '' });
      setShowCreate(false);
      loadBoard();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner label="Loading Kanban board..." />;

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
        <div>
          <Link to={`/projects/${projectId}`} className="small text-decoration-none">
            <i className="bi bi-arrow-left me-1" /> Back to {project?.name}
          </Link>
          <h3 className="fw-bold mb-0 mt-1">{project?.name} — Kanban Board</h3>
        </div>
        <button type="button" className="btn pf-btn-primary btn-sm" onClick={() => setShowCreate(true)}>
          <i className="bi bi-plus-lg me-1" /> Add Task
        </button>
      </div>

      {error && <div className="alert alert-danger small">{error}</div>}

      <div className="pf-kanban-grid">
        {COLUMNS.map((col) => {
          const colTasks = tasks
            .filter((t) => t.status === col.key)
            .sort((a, b) => a.position - b.position);
          return (
            <div
              key={col.key}
              className={`pf-kanban-col ${dragOverCol === col.key ? 'drag-over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverCol(col.key);
              }}
              onDragLeave={() => setDragOverCol(null)}
              onDrop={() => handleDrop(col.key)}
            >
              <div className="d-flex justify-content-between align-items-center px-1 mb-1">
                <span className="fw-semibold small text-uppercase text-muted">{col.label}</span>
                <span className="badge bg-secondary bg-opacity-15 text-secondary rounded-pill">{colTasks.length}</span>
              </div>

              {colTasks.map((task) => (
                <div
                  key={task.id}
                  className="pf-task-card"
                  draggable
                  onDragStart={() => setDraggedId(task.id)}
                  onDragEnd={() => setDraggedId(null)}
                >
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <PriorityBadge value={task.priority} />
                    {task.dueDate && <span className="text-muted" style={{ fontSize: '0.72rem' }}>{formatDate(task.dueDate)}</span>}
                  </div>
                  <Link to={`/tasks/${task.id}`} className="fw-semibold small text-decoration-none d-block mb-2" style={{ color: 'var(--pf-text)' }}>
                    {task.title}
                  </Link>
                  <div className="d-flex justify-content-between align-items-center text-muted" style={{ fontSize: '0.75rem' }}>
                    <span>{task.assigneeName || 'Unassigned'}</span>
                    {task.subtaskCount > 0 && (
                      <span>
                        <i className="bi bi-check2-square me-1" />
                        {task.completedSubtaskCount}/{task.subtaskCount}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {showCreate && (
        <div className="modal d-block" style={{ background: 'rgba(15,23,42,0.5)' }} tabIndex="-1">
          <div className="modal-dialog modal-dialog-centered">
            <form className="modal-content" onSubmit={handleCreateTask}>
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Create Task</h5>
                <button type="button" className="btn-close" onClick={() => setShowCreate(false)} />
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <label className="form-label small fw-medium">Title</label>
                  <input
                    className="form-control"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-medium">Description</label>
                  <textarea
                    className="form-control"
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </div>
                <div className="row g-2">
                  <div className="col-6">
                    <label className="form-label small fw-medium">Column</label>
                    <select className="form-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                      {COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                    </select>
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-medium">Priority</label>
                    <select className="form-select" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                      <option value="LOW">LOW</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="HIGH">HIGH</option>
                      <option value="CRITICAL">CRITICAL</option>
                    </select>
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-medium">Assignee</label>
                    <select className="form-select" value={form.assigneeId} onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}>
                      <option value="">Unassigned</option>
                      {members.map((m) => <option key={m.userId} value={m.userId}>{m.fullName}</option>)}
                    </select>
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-medium">Due Date</label>
                    <input type="date" className="form-control" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowCreate(false)}>Cancel</button>
                <button type="submit" className="btn pf-btn-primary btn-sm">Create Task</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
