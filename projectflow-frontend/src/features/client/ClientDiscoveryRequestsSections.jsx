import React, { useMemo, useState } from 'react';
import { EmptyState, PriorityBadge, StatusBadge } from '../../components/UiBits';
import { formatDate } from '../../utils/formatters';

export function DiscoverOrgsSection({ organizations, onStartRequest }) {
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return organizations;
    return organizations.filter(
      (o) =>
        o.name?.toLowerCase().includes(q) ||
        o.description?.toLowerCase().includes(q) ||
        o.organizationType?.toLowerCase().includes(q)
    );
  }, [organizations, search]);

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <input
          type="search"
          className="form-control form-control-sm"
          style={{ maxWidth: 280 }}
          placeholder="Search organizations by name or service..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span className="pf-pill-muted">{filtered.length} public organization{filtered.length === 1 ? '' : 's'}</span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="bi-buildings" title="No organizations found" description="Try another search term to discover partner organizations." />
      ) : (
        <div className="row g-3">
          {filtered.map((o) => (
            <div key={o.id} className="col-md-6 col-xl-4">
              <div className="pf-card pf-card-hover p-3 h-100 d-flex flex-column justify-content-between">
                <div>
                  <div className="d-flex justify-content-between align-items-center gap-1 mb-2">
                    <span className="pf-pill-muted">{o.organizationType || 'Organization'}</span>
                    {o.myAccessStatus && <StatusBadge value={o.myAccessStatus} />}
                  </div>
                  <h6 className="fw-bold mb-1">{o.name}</h6>
                  <p className="small mb-2" style={{ color: 'var(--pf-text-muted)', fontSize: '0.75rem' }}>
                    {o.description || 'Public ProjectFlow partner workspace.'}
                  </p>
                  <div style={{ fontSize: '0.7rem', color: 'var(--pf-text-muted)' }}>
                    {[o.city, o.country].filter(Boolean).join(', ') || 'Global'}
                    {o.website ? ` · ${o.website}` : ''}
                  </div>
                </div>
                <div className="mt-3 pt-2 border-top d-flex justify-content-end" style={{ borderColor: 'var(--pf-border)' }}>
                  <button type="button" className="btn pf-btn-primary btn-sm px-3" onClick={() => onStartRequest(o.id)}>
                    <i className="bi bi-send me-1" /> Send Project Request
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ClientRequestsSection({ organizations, preselectedOrgId, requests, onCreate, onCancel }) {
  const [form, setForm] = useState({
    organizationId: preselectedOrgId || organizations[0]?.id || '',
    title: '', description: '', category: '', expectedDeliverables: '',
    additionalRequirements: '', priority: 'MEDIUM', proposedBudget: '', expectedStartDate: '', proposedDeadline: '',
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const ok = await onCreate({
      ...form,
      organizationId: form.organizationId || preselectedOrgId || organizations[0]?.id,
      proposedBudget: form.proposedBudget === '' ? null : Number(form.proposedBudget),
      expectedStartDate: form.expectedStartDate || null,
      proposedDeadline: form.proposedDeadline || null,
    });
    if (ok) {
      setForm({ organizationId: form.organizationId, title: '', description: '', category: '', expectedDeliverables: '', additionalRequirements: '', priority: 'MEDIUM', proposedBudget: '', expectedStartDate: '', proposedDeadline: '' });
    }
  };

  return (
    <div>
      <div className="pf-card p-3 p-md-4 mb-3">
        <h6 className="fw-bold mb-3">Submit New Project Request</h6>
        <form onSubmit={handleSubmit}>
          <div className="row g-2">
            <div className="col-md-4">
              <label className="form-label small fw-medium">Select Organization *</label>
              <select
                className="form-select form-select-sm"
                value={form.organizationId || preselectedOrgId || organizations[0]?.id || ''}
                onChange={(e) => setForm({ ...form, organizationId: e.target.value })}
                required
              >
                {organizations.length === 0 && <option value="">No organizations available</option>}
                {organizations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>
            <div className="col-md-5">
              <label className="form-label small fw-medium">Project Title *</label>
              <input className="form-control form-control-sm" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-medium">Category</label>
              <input className="form-control form-control-sm" placeholder="Web App, Branding..." value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-medium">Project Description</label>
              <textarea className="form-control form-control-sm" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-medium">Expected Deliverables</label>
              <textarea className="form-control form-control-sm" rows={2} value={form.expectedDeliverables} onChange={(e) => setForm({ ...form, expectedDeliverables: e.target.value })} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-medium">Proposed Budget</label>
              <input type="number" step="0.01" className="form-control form-control-sm" value={form.proposedBudget} onChange={(e) => setForm({ ...form, proposedBudget: e.target.value })} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-medium">Expected Start</label>
              <input type="date" className="form-control form-control-sm" value={form.expectedStartDate} onChange={(e) => setForm({ ...form, expectedStartDate: e.target.value })} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-medium">Expected Deadline</label>
              <input type="date" className="form-control form-control-sm" value={form.proposedDeadline} onChange={(e) => setForm({ ...form, proposedDeadline: e.target.value })} />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-medium">Priority</label>
              <select className="form-select form-select-sm" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>
          <div className="d-flex justify-content-end mt-3">
            <button type="submit" className="btn pf-btn-primary btn-sm px-4" disabled={organizations.length === 0}>
              <i className="bi bi-send-check me-1" /> Submit Request
            </button>
          </div>
        </form>
      </div>

      {requests.length === 0 ? (
        <EmptyState icon="bi-send" title="No project requests yet" description="Submit a project request to any organization above." />
      ) : (
        <div className="pf-card p-3">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead><tr><th>Project Title</th><th>Organization</th><th>Budget</th><th>Deadline</th><th>Status</th><th /></tr></thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div className="fw-semibold">{r.title}</div>
                      {r.reviewNote && <div style={{ fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>Note: {r.reviewNote}</div>}
                    </td>
                    <td>{r.organizationName}</td>
                    <td className="pf-tabular">{r.proposedBudget ?? '—'}</td>
                    <td>{r.proposedDeadline ? formatDate(r.proposedDeadline) : '—'}</td>
                    <td><StatusBadge value={r.status} /></td>
                    <td className="text-end">
                      {(r.status === 'PENDING' || r.status === 'CHANGES_REQUESTED') && (
                        <button type="button" className="btn pf-btn-ghost btn-sm py-0 px-2" onClick={() => onCancel(r.id)}>
                          Cancel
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

export function ClientProposalsSection({ proposals, onAccept, onReject, onRequestChanges }) {
  const [noteMap, setNoteMap] = useState({});

  return proposals.length === 0 ? (
    <EmptyState icon="bi-envelope-open" title="No proposals received" description="Proposals sent to you by organizations will appear here for review." />
  ) : (
    <div className="d-flex flex-column gap-3">
      {proposals.map((p) => {
        const closed = p.status === 'ACCEPTED' || p.status === 'REJECTED' || p.status === 'CANCELLED';
        return (
          <div key={p.id} className="pf-card p-3 p-md-4">
            <div className="d-flex flex-wrap justify-content-between gap-2 mb-2">
              <div>
                <span className="pf-pill-muted me-2">{p.organizationName}</span>
                <PriorityBadge value={p.priority} />
                <h6 className="fw-bold mt-2 mb-1">{p.title}</h6>
                <div style={{ fontSize: '0.73rem', color: 'var(--pf-text-muted)' }}>
                  Budget: {p.proposedBudget ?? 'TBD'} · Expected Deadline: {p.proposedDeadline ? formatDate(p.proposedDeadline) : 'TBD'}
                </div>
              </div>
              <StatusBadge value={p.status} />
            </div>
            <p className="small mb-2" style={{ color: 'var(--pf-text-muted)' }}>{p.description || 'No description provided.'}</p>
            {!closed && (
              <div className="d-flex flex-wrap gap-2 align-items-center pt-2 border-top" style={{ borderColor: 'var(--pf-border)' }}>
                <input
                  className="form-control form-control-sm"
                  style={{ maxWidth: 280 }}
                  placeholder="Optional comment..."
                  value={noteMap[p.id] || ''}
                  onChange={(e) => setNoteMap({ ...noteMap, [p.id]: e.target.value })}
                />
                <button type="button" className="btn pf-btn-primary btn-sm" onClick={() => onAccept(p.id, noteMap[p.id] || '')}>Accept Proposal</button>
                <button type="button" className="btn pf-btn-ghost btn-sm" onClick={() => onRequestChanges(p.id, noteMap[p.id] || '')}>Request Changes</button>
                <button type="button" className="btn pf-btn-ghost btn-sm" onClick={() => onReject(p.id, noteMap[p.id] || '')}>Reject</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
