import React, { useCallback, useEffect, useState } from 'react';
import { useOrg } from '../context/OrgContext';
import { aiApi, chatApi, projectApi, taskApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosClient';
import { StatusBadge } from '../components/UiBits';
import { formatDateTime } from '../utils/formatters';

const FEATURES = [
  { key: 'TASK_DESCRIPTION', label: 'Generate Task Description' },
  { key: 'BREAK_INTO_SUBTASKS', label: 'Break Task into Subtasks' },
  { key: 'PROJECT_SUMMARY', label: 'Summarize Project' },
  { key: 'WEEKLY_REPORT', label: 'Generate Weekly Report' },
  { key: 'PRIORITY_SUGGESTION', label: 'Suggest Task Priority' },
  { key: 'DISCUSSION_SUMMARY', label: 'Summarize Chat Discussion' },
];

export default function AiAssistantPage() {
  const { activeOrgId } = useOrg();
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [history, setHistory] = useState([]);
  const [form, setForm] = useState({
    featureType: 'PROJECT_SUMMARY',
    projectId: '',
    taskId: '',
    chatRoomId: '',
    additionalInstructions: '',
  });
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const loadContext = useCallback(async () => {
    if (!activeOrgId) return;
    try {
      const [projPage, genPage, roomList] = await Promise.all([
        projectApi.list(activeOrgId, { size: 50 }),
        aiApi.list(activeOrgId),
        chatApi.rooms(activeOrgId),
      ]);
      setProjects(projPage?.content || []);
      setHistory(genPage?.content || []);
      setRooms(roomList || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }, [activeOrgId]);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  useEffect(() => {
    if (!form.projectId) {
      setTasks([]);
      return;
    }
    taskApi.listByProject(form.projectId).then((list) => setTasks(list || [])).catch(() => setTasks([]));
  }, [form.projectId]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setGenerating(true);
    setError('');
    try {
      await aiApi.generate(activeOrgId, {
        featureType: form.featureType,
        projectId: form.projectId || null,
        taskId: form.taskId || null,
        chatRoomId: form.chatRoomId || null,
        additionalInstructions: form.additionalInstructions || null,
      });
      setForm((prev) => ({ ...prev, additionalInstructions: '' }));
      await loadContext();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const handleReview = async (id, approve) => {
    try {
      if (approve) await aiApi.approve(id, true);
      else await aiApi.reject(id);
      loadContext();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div>
      <h3 className="fw-bold mb-1">AI Assistant</h3>
      <p className="text-muted small mb-4">
        Backend-controlled LLM integration. Every generated draft requires explicit approval before changes are applied.
      </p>

      {error && <div className="alert alert-danger small">{error}</div>}

      <div className="row g-3">
        <div className="col-lg-4">
          <form className="pf-card p-4" onSubmit={handleGenerate}>
            <h6 className="fw-semibold mb-3">New AI Request</h6>
            <div className="mb-3">
              <label className="form-label small fw-medium">Feature</label>
              <select className="form-select form-select-sm" value={form.featureType} onChange={(e) => setForm({ ...form, featureType: e.target.value })}>
                {FEATURES.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
              </select>
            </div>
            <div className="mb-3">
              <label className="form-label small fw-medium">Project</label>
              <select className="form-select form-select-sm" value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value, taskId: '' })}>
                <option value="">Select project...</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            {tasks.length > 0 && (
              <div className="mb-3">
                <label className="form-label small fw-medium">Task (optional)</label>
                <select className="form-select form-select-sm" value={form.taskId} onChange={(e) => setForm({ ...form, taskId: e.target.value })}>
                  <option value="">None</option>
                  {tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                </select>
              </div>
            )}
            {form.featureType === 'DISCUSSION_SUMMARY' && (
              <div className="mb-3">
                <label className="form-label small fw-medium">Chat Room</label>
                <select className="form-select form-select-sm" value={form.chatRoomId} onChange={(e) => setForm({ ...form, chatRoomId: e.target.value })}>
                  <option value="">Select room...</option>
                  {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </div>
            )}
            <div className="mb-3">
              <label className="form-label small fw-medium">Additional Instructions</label>
              <textarea
                className="form-control form-control-sm"
                rows={3}
                placeholder="Focus on backend milestones and upcoming risks..."
                value={form.additionalInstructions}
                onChange={(e) => setForm({ ...form, additionalInstructions: e.target.value })}
              />
            </div>
            <button type="submit" className="btn pf-btn-primary w-100 btn-sm" disabled={generating}>
              {generating ? 'Generating draft...' : 'Generate Draft'}
            </button>
          </form>
        </div>

        <div className="col-lg-8">
          <h6 className="fw-semibold mb-3">Review Queue &amp; History</h6>
          {history.length === 0 ? (
            <div className="pf-card p-4 text-center text-muted small">No AI drafts yet. Submit a request on the left.</div>
          ) : (
            history.map((g) => (
              <div key={g.id} className="pf-card p-3 mb-3">
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                  <div>
                    <span className="fw-semibold small me-2">{g.featureType.replace(/_/g, ' ')}</span>
                    <StatusBadge value={g.status} />
                  </div>
                  <span className="text-muted" style={{ fontSize: '0.72rem' }}>
                    {g.modelUsed} · {formatDateTime(g.createdAt)}
                  </span>
                </div>
                <pre className="p-3 rounded-3 small mb-2" style={{ background: 'var(--pf-surface-muted)', whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>
                  {g.responseText}
                </pre>
                {g.status === 'PENDING_APPROVAL' && (
                  <div className="d-flex gap-2">
                    <button type="button" className="btn btn-success btn-sm" onClick={() => handleReview(g.id, true)}>
                      <i className="bi bi-check2 me-1" /> Approve &amp; Apply
                    </button>
                    <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => handleReview(g.id, false)}>
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
