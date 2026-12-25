import React, { useMemo, useState } from 'react';
import { EmptyState, PriorityBadge, StatusBadge } from '../../components/UiBits';
import { formatDate } from '../../utils/formatters';

const PROJECT_STATUSES = [
  'DRAFT', 'PLANNING', 'IN_PROGRESS', 'ON_HOLD', 'UNDER_REVIEW', 'SUBMITTED', 'REVISION_REQUIRED', 'COMPLETED', 'CANCELLED',
];

export function PmProjectsSection({ projects, partnerOrgs, clients, onCreate, onUpdate }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: '', code: '', description: '', objectives: '', priority: 'MEDIUM', budget: '', startDate: '', deadline: '',
    status: 'PLANNING', partnerOrganizationId: '', clientUserId: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter && p.status !== statusFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.code.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [projects, search, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', code: '', description: '', objectives: '', priority: 'MEDIUM', budget: '', startDate: '', deadline: '', status: 'PLANNING', partnerOrganizationId: '', clientUserId: '' });
    setShowForm(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setForm({
      name: p.name || '', code: p.code || '', description: p.description || '', objectives: p.objectives || '',
      priority: p.priority || 'MEDIUM', budget: p.budget ?? '', startDate: p.startDate || '', deadline: p.deadline || '',
      status: p.status || 'PLANNING', partnerOrganizationId: p.partnerOrganizationId || '', clientUserId: p.clientUserId || '',
    });
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      budget: form.budget === '' ? null : Number(form.budget),
      startDate: form.startDate || null,
      deadline: form.deadline || null,
      partnerOrganizationId: form.partnerOrganizationId || null,
      clientUserId: form.clientUserId || null,
    };
    const ok = editing ? await onUpdate(editing.id, payload) : await onCreate(payload);
    if (ok) setShowForm(false);
  };

  return (
    <div>
      <div className="pf-card p-3 mb-3">
        <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center">
          <div className="d-flex flex-wrap gap-2">
            <input className="form-control form-control-sm" style={{ width: 220 }} placeholder="Search projects..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <select className="form-select form-select-sm" style={{ width: 170 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
            </select>
          </div>
          <button type="button" className="btn pf-btn-primary btn-sm px-3" onClick={openCreate}>
            <i className="bi bi-plus-lg me-1" /> Create Project
          </button>
        </div>
      </div>

      {showForm && (
        <div className="pf-card p-3 p-md-4 mb-3">
          <h6 className="fw-bold mb-3">{editing ? `Edit Project: ${editing.name}` : 'Create New Project'}</h6>
          <form onSubmit={handleSubmit}>
            <div className="row g-2">
              <div className="col-md-5">
                <label className="form-label small fw-medium">Project Name *</label>
                <input className="form-control form-control-sm" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              {!editing && (
                <div className="col-md-3">
                  <label className="form-label small fw-medium">Code *</label>
                  <input className="form-control form-control-sm" placeholder="PRJ-01" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
                </div>
              )}
              <div className="col-md-2">
                <label className="form-label small fw-medium">Priority</label>
                <select className="form-select form-select-sm" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              {editing && (
                <div className="col-md-3">
                  <label className="form-label small fw-medium">Status</label>
                  <select className="form-select form-select-sm" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
                  </select>
                </div>
              )}
              <div className="col-md-2">
                <label className="form-label small fw-medium">Budget</label>
                <input type="number" step="0.01" className="form-control form-control-sm" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-medium">Description</label>
                <textarea className="form-control form-control-sm" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-medium">Objectives &amp; Scope</label>
                <textarea className="form-control form-control-sm" rows={2} value={form.objectives} onChange={(e) => setForm({ ...form, objectives: e.target.value })} />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-medium">Start Date</label>
                <input type="date" className="form-control form-control-sm" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-medium">Deadline</label>
                <input type="date" className="form-control form-control-sm" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
              </div>
              {!editing && (
                <div className="col-md-6">
                  <label className="form-label small fw-medium">Partner Organization</label>
                  <select className="form-select form-select-sm" value={form.partnerOrganizationId} onChange={(e) => setForm({ ...form, partnerOrganizationId: e.target.value })}>
                    <option value="">None (Internal)</option>
                    {partnerOrgs.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                </div>
              )}
            </div>
            <div className="d-flex justify-content-end gap-2 mt-3">
              <button type="button" className="btn pf-btn-ghost btn-sm" onClick={() => setShowForm(false)}>Cancel</button>
              <button type="submit" className="btn pf-btn-primary btn-sm px-4">{editing ? 'Save Changes' : 'Create Project'}</button>
            </div>
          </form>
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState icon="bi-kanban" title="No projects yet" description="Create your first project to organize milestones, team members, tasks, and deliverables." />
      ) : (
        <div className="pf-card p-3">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead>
                <tr><th>Project</th><th>Status</th><th>Priority</th><th>Partner Org</th><th>Tasks</th><th>Milestones</th><th>Deadline</th><th>Progress</th><th /></tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="fw-semibold">{p.name}</div>
                      <div style={{ fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>{p.code}{p.budget != null ? ` · Budget: ${p.budget}` : ''}</div>
                    </td>
                    <td><StatusBadge value={p.overdue ? 'OVERDUE' : p.status} /></td>
                    <td><PriorityBadge value={p.priority} /></td>
                    <td style={{ fontSize: '0.75rem' }}>{p.partnerOrganizationName || 'Internal'}</td>
                    <td className="pf-tabular">{p.completedTaskCount}/{p.taskCount}</td>
                    <td className="pf-tabular">{p.completedMilestoneCount}/{p.milestoneCount}</td>
                    <td style={{ color: p.overdue ? '#991b1b' : 'inherit' }}>{p.deadline ? formatDate(p.deadline) : '—'}</td>
                    <td style={{ minWidth: 90 }}><div className="progress" style={{ height: 5 }}><div className="progress-bar" style={{ width: `${p.progressPercent}%` }} /></div></td>
                    <td className="text-end">
                      <button type="button" className="btn pf-btn-ghost btn-sm py-0 px-2" onClick={() => openEdit(p)}>Edit</button>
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

export function PmRequestsSection({
  sentRequests,
  receivedRequests,
  partnerOrgs,
  clients,
  onSend,
  onAccept,
  onReject,
  onRequestChanges,
}) {
  const [subTab, setSubTab] = useState('received');
  const [showProposal, setShowProposal] = useState(false);
  const [noteMap, setNoteMap] = useState({});
  const [form, setForm] = useState({
    requestType: 'ORG_TO_ORG', recipientOrganizationId: '', recipientClientUserId: '',
    title: '', description: '', objectives: '', priority: 'MEDIUM', proposedBudget: '', proposedDeadline: '',
  });

  const submitProposal = async (e) => {
    e.preventDefault();
    const ok = await onSend({
      ...form,
      recipientOrganizationId: form.requestType === 'ORG_TO_ORG' ? form.recipientOrganizationId || null : null,
      recipientClientUserId: form.requestType === 'ORG_TO_CLIENT' ? form.recipientClientUserId || null : null,
      proposedBudget: form.proposedBudget === '' ? null : Number(form.proposedBudget),
      proposedDeadline: form.proposedDeadline || null,
    });
    if (ok) {
      setShowProposal(false);
      setSubTab('sent');
      setForm({ requestType: 'ORG_TO_ORG', recipientOrganizationId: '', recipientClientUserId: '', title: '', description: '', objectives: '', priority: 'MEDIUM', proposedBudget: '', proposedDeadline: '' });
    }
  };

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div className="d-flex gap-2">
          <button type="button" className={`btn btn-sm ${subTab === 'received' ? 'pf-btn-primary' : 'pf-btn-ghost'}`} onClick={() => setSubTab('received')}>
            Received Requests ({receivedRequests.length})
          </button>
          <button type="button" className={`btn btn-sm ${subTab === 'sent' ? 'pf-btn-primary' : 'pf-btn-ghost'}`} onClick={() => setSubTab('sent')}>
            Sent Requests ({sentRequests.length})
          </button>
        </div>
        <button type="button" className="btn pf-btn-accent btn-sm px-3" onClick={() => setShowProposal((v) => !v)}>
          <i className="bi bi-send-plus me-1" /> New Project Proposal
        </button>
      </div>

      {showProposal && (
        <div className="pf-card p-3 p-md-4 mb-3">
          <h6 className="fw-bold mb-3">Send External Project Proposal</h6>
          <form onSubmit={submitProposal}>
            <div className="row g-2">
              <div className="col-md-6">
                <label className="form-label small fw-medium">Receiving Organization *</label>
                <select className="form-select form-select-sm" value={form.recipientOrganizationId} onChange={(e) => setForm({ ...form, recipientOrganizationId: e.target.value })} required>
                  <option value="">Select partner organization...</option>
                  {partnerOrgs.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-medium">Project Title *</label>
                <input className="form-control form-control-sm" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-medium">Description</label>
                <textarea className="form-control form-control-sm" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-medium">Objectives</label>
                <textarea className="form-control form-control-sm" rows={2} value={form.objectives} onChange={(e) => setForm({ ...form, objectives: e.target.value })} />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-medium">Proposed Budget</label>
                <input type="number" step="0.01" className="form-control form-control-sm" value={form.proposedBudget} onChange={(e) => setForm({ ...form, proposedBudget: e.target.value })} />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-medium">Proposed Deadline</label>
                <input type="date" className="form-control form-control-sm" value={form.proposedDeadline} onChange={(e) => setForm({ ...form, proposedDeadline: e.target.value })} />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-medium">Priority</label>
                <select className="form-select form-select-sm" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
            </div>
            <div className="d-flex justify-content-end gap-2 mt-3">
              <button type="button" className="btn pf-btn-ghost btn-sm" onClick={() => setShowProposal(false)}>Cancel</button>
              <button type="submit" className="btn pf-btn-primary btn-sm px-4">Send Proposal</button>
            </div>
          </form>
        </div>
      )}

      {subTab === 'received' ? (
        receivedRequests.length === 0 ? (
          <EmptyState icon="bi-inbox" title="No received project requests" description="External proposals sent by partner organizations or clients appear here." />
        ) : (
          <div className="d-flex flex-column gap-3">
            {receivedRequests.map((r) => {
              const closed = r.status === 'ACCEPTED' || r.status === 'REJECTED';
              return (
                <div key={r.id} className="pf-card p-3 p-md-4">
                  <div className="d-flex flex-wrap justify-content-between gap-2 mb-2">
                    <div>
                      <span className="pf-pill-muted me-2">{String(r.requestType).replace(/_/g, ' ')}</span>
                      <PriorityBadge value={r.priority} />
                      <h6 className="fw-bold mt-2 mb-1">{r.title}</h6>
                      <div style={{ fontSize: '0.73rem', color: 'var(--pf-text-muted)' }}>
                        From: <strong>{r.senderOrganizationName || r.senderUserName}</strong> · Deadline: {r.proposedDeadline ? formatDate(r.proposedDeadline) : 'TBD'}
                        {r.proposedBudget != null ? ` · Budget: ${r.proposedBudget}` : ''}
                      </div>
                    </div>
                    <StatusBadge value={r.status} />
                  </div>
                  <p className="small mb-2" style={{ color: 'var(--pf-text-muted)' }}>{r.description || 'No description provided.'}</p>
                  {!closed && (
                    <div className="d-flex flex-wrap gap-2 align-items-center pt-2 border-top" style={{ borderColor: 'var(--pf-border)' }}>
                      <input
                        className="form-control form-control-sm"
                        style={{ maxWidth: 300 }}
                        placeholder="Optional review note..."
                        value={noteMap[r.id] || ''}
                        onChange={(e) => setNoteMap({ ...noteMap, [r.id]: e.target.value })}
                      />
                      <button type="button" className="btn pf-btn-primary btn-sm" onClick={() => onAccept(r.id, noteMap[r.id] || '')}>Accept &amp; Create Project</button>
                      <button type="button" className="btn pf-btn-ghost btn-sm" onClick={() => onRequestChanges(r.id, noteMap[r.id] || '')}>Request Changes</button>
                      <button type="button" className="btn pf-btn-ghost btn-sm" onClick={() => onReject(r.id, noteMap[r.id] || '')}>Reject</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : sentRequests.length === 0 ? (
        <EmptyState icon="bi-send" title="No sent proposals" description="Send an organization-to-organization or client proposal above." />
      ) : (
        <div className="pf-card p-3">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead><tr><th>Project Title</th><th>Type</th><th>Recipient</th><th>Deadline</th><th>Budget</th><th>Status</th></tr></thead>
              <tbody>
                {sentRequests.map((r) => (
                  <tr key={r.id}>
                    <td className="fw-semibold">{r.title}</td>
                    <td><span className="pf-pill-muted">{String(r.requestType).replace(/_/g, ' ')}</span></td>
                    <td>{r.recipientOrganizationName || r.recipientClientName || '—'}</td>
                    <td>{r.proposedDeadline ? formatDate(r.proposedDeadline) : '—'}</td>
                    <td className="pf-tabular">{r.proposedBudget ?? '—'}</td>
                    <td><StatusBadge value={r.status} /></td>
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
