import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { chatApi, orgApi, projectApi, taskApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosClient';
import { LoadingSpinner, PriorityBadge, StatusBadge } from '../components/UiBits';
import { formatDate, formatDateTime } from '../utils/formatters';

export default function ProjectDetailsPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [history, setHistory] = useState([]);
  const [orgMembers, setOrgMembers] = useState([]);
  const [memberUserId, setMemberUserId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [proj, taskList, hist] = await Promise.all([
        projectApi.get(projectId),
        taskApi.listByProject(projectId),
        projectApi.history(projectId),
      ]);
      setProject(proj);
      setTasks(taskList || []);
      setHistory(hist || []);
      if (proj?.organizationId) {
        const mems = await orgApi.members(proj.organizationId);
        setOrgMembers(mems || []);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleArchiveToggle = async () => {
    try {
      await projectApi.archive(projectId, !project.archived);
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!memberUserId) return;
    try {
      await projectApi.addMember(projectId, { userId: memberUserId, role: 'TEAM_MEMBER' });
      setMemberUserId('');
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleOpenChat = async () => {
    try {
      const room = await chatApi.projectRoom(projectId);
      navigate(`/chat?room=${room.id}`);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner label="Loading project..." />;
  if (!project) return <div className="alert alert-danger">{error || 'Project not found'}</div>;

  return (
    <div>
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-3 mb-4">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <span className="badge bg-primary bg-opacity-10 text-primary">{project.code}</span>
            <StatusBadge value={project.status} />
            <PriorityBadge value={project.priority} />
          </div>
          <h3 className="fw-bold mb-1">{project.name}</h3>
          <p className="text-muted small mb-0">{project.description || 'No description yet.'}</p>
        </div>
        <div className="d-flex gap-2 flex-wrap">
          <Link to={`/projects/${projectId}/board`} className="btn pf-btn-primary btn-sm">
            <i className="bi bi-kanban me-1" /> Kanban Board
          </Link>
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={handleOpenChat}>
            <i className="bi bi-chat-dots me-1" /> Project Chat
          </button>
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={handleArchiveToggle}>
            {project.archived ? 'Restore' : 'Archive'}
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger small">{error}</div>}

      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="pf-card p-3 h-100">
            <div className="text-muted small">Progress</div>
            <div className="fs-4 fw-bold mb-2">{project.progressPercent}%</div>
            <div className="progress" style={{ height: 8 }}>
              <div className="progress-bar bg-primary" style={{ width: `${project.progressPercent}%` }} />
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="pf-card p-3 h-100">
            <div className="text-muted small">Schedule</div>
            <div className="small mt-2">Start: <strong>{formatDate(project.startDate)}</strong></div>
            <div className="small">Deadline: <strong>{formatDate(project.deadline)}</strong></div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="pf-card p-3 h-100">
            <div className="text-muted small">Team</div>
            <div className="fw-semibold mt-1">{project.teamName || 'No team assigned'}</div>
            <div className="small text-muted">{project.memberCount} project members</div>
          </div>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-lg-8">
          <div className="pf-card p-3 mb-3">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-semibold mb-0">Tasks ({tasks.length})</h6>
              <Link to={`/projects/${projectId}/board`} className="small text-decoration-none">Open board</Link>
            </div>
            {tasks.length === 0 ? (
              <div className="text-muted small py-3 text-center">No tasks yet. Add tasks on the Kanban board.</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0 small">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Status</th>
                      <th>Priority</th>
                      <th>Assignee</th>
                      <th>Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tasks.map((t) => (
                      <tr key={t.id}>
                        <td>
                          <Link to={`/tasks/${t.id}`} className="fw-medium text-decoration-none">
                            {t.title}
                          </Link>
                        </td>
                        <td><StatusBadge value={t.status} /></td>
                        <td><PriorityBadge value={t.priority} /></td>
                        <td>{t.assigneeName || '—'}</td>
                        <td className="text-muted">{formatDate(t.dueDate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="pf-card p-3">
            <h6 className="fw-semibold mb-3">Activity History</h6>
            {history.length === 0 ? (
              <div className="text-muted small">No activity recorded yet.</div>
            ) : (
              <ul className="list-unstyled mb-0 small">
                {history.map((h) => (
                  <li key={h.id} className="py-2 border-bottom" style={{ borderColor: 'var(--pf-border)' }}>
                    <span className="fw-medium">{h.action.replace(/_/g, ' ')}</span> — {h.details}
                    <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                      {h.userEmail || 'System'} · {formatDateTime(h.createdAt)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="col-lg-4">
          <div className="pf-card p-3">
            <h6 className="fw-semibold mb-3">Project Members</h6>
            <form onSubmit={handleAddMember} className="d-flex gap-2 mb-3">
              <select className="form-select form-select-sm" value={memberUserId} onChange={(e) => setMemberUserId(e.target.value)}>
                <option value="">Add member...</option>
                {orgMembers.map((m) => (
                  <option key={m.userId} value={m.userId}>{m.fullName}</option>
                ))}
              </select>
              <button type="submit" className="btn btn-sm pf-btn-primary">Add</button>
            </form>
            <ul className="list-group list-group-flush small">
              {(project.members || []).map((m) => (
                <li key={m.userId} className="list-group-item px-0 bg-transparent d-flex justify-content-between align-items-center">
                  <div>
                    <div className="fw-medium">{m.fullName}</div>
                    <div className="text-muted" style={{ fontSize: '0.75rem' }}>{m.email}</div>
                  </div>
                  <span className="badge bg-secondary bg-opacity-15 text-secondary">{m.role.replace(/_/g, ' ')}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
