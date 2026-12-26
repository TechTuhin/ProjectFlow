import React, { useState } from 'react';
import { EmptyState, StatusBadge } from '../../components/UiBits';
import { formatDate } from '../../utils/formatters';

export function ClientConnectionsSection({ organizations, connections, approvalStatus, onRequestConnection, onStartProject }) {
  const [notes, setNotes] = useState({});
  const [busyId, setBusyId] = useState(null);
  const canRequest = !approvalStatus || approvalStatus === 'APPROVED';
  const connByOrg = new Map((connections || []).map((c) => [c.organizationId, c]));

  const handleConnect = async (orgId) => {
    setBusyId(orgId);
    try {
      await onRequestConnection(orgId, notes[orgId] || '');
      setNotes((p) => ({ ...p, [orgId]: '' }));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="d-flex flex-column gap-3">
      <div className="pf-card p-3">
        <h6 className="fw-bold mb-1">My Organization Connections ({(connections || []).length})</h6>
        <p className="small text-muted mb-3">
          One client account can connect with multiple approved organizations. Submit projects only to connected organizations.
        </p>
        {(connections || []).length === 0 ? (
          <p className="small text-muted mb-0">No organization connections yet. Browse active organizations below to send a connection request.</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle small mb-0">
              <thead><tr><th>Organization</th><th>Type</th><th>Status</th><th>Requested</th><th className="text-end">Action</th></tr></thead>
              <tbody>
                {connections.map((c) => (
                  <tr key={c.id}>
                    <td className="fw-semibold">{c.organizationName}</td>
                    <td className="text-muted">{c.organizationType || '—'}</td>
                    <td><StatusBadge value={c.status} /></td>
                    <td className="text-muted text-nowrap">{c.createdAt ? formatDate(c.createdAt) : '—'}</td>
                    <td className="text-end">
                      {c.status === 'APPROVED' ? (
                        <button type="button" className="btn pf-btn-primary btn-sm py-1 px-3" onClick={() => onStartProject(c.organizationId)}>
                          Submit Project
                        </button>
                      ) : (
                        <span className="small text-muted">Awaiting Org Admin</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="pf-card p-3">
        <h6 className="fw-bold mb-2">Connect With More Organizations</h6>
        {(organizations || []).length === 0 ? (
          <EmptyState icon="bi-buildings" title="No organizations available" description="Active organizations will appear here for connection requests." />
        ) : (
          <div className="row g-3">
            {organizations.map((org) => {
              const existing = connByOrg.get(org.id);
              return (
                <div key={org.id} className="col-md-6 col-xl-4">
                  <div className="p-3 rounded-3 h-100 d-flex flex-column justify-content-between" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div>
                      <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                        <div className="fw-bold small">{org.name}</div>
                        {existing && <StatusBadge value={existing.status} />}
                      </div>
                      <div className="small text-muted mb-2" style={{ fontSize: '0.72rem' }}>
                        {[org.organizationType, org.city, org.country].filter(Boolean).join(' · ') || 'Active Organization'}
                      </div>
                    </div>
                    {existing ? (
                      existing.status === 'APPROVED' ? (
                        <button type="button" className="btn pf-btn-primary btn-sm w-100" onClick={() => onStartProject(org.id)}>
                          Submit Project
                        </button>
                      ) : (
                        <span className="small text-muted">Status: {existing.status}</span>
                      )
                    ) : (
                      <div className="d-flex flex-column gap-2 mt-2">
                        <input
                          className="form-control form-control-sm"
                          placeholder="Connection note (optional)"
                          disabled={!canRequest}
                          value={notes[org.id] || ''}
                          onChange={(e) => setNotes((p) => ({ ...p, [org.id]: e.target.value }))}
                        />
                        <button
                          type="button"
                          className="btn pf-btn-primary btn-sm w-100"
                          disabled={!canRequest || busyId === org.id}
                          onClick={() => handleConnect(org.id)}
                        >
                          {!canRequest ? 'Awaiting Super Admin Approval' : busyId === org.id ? 'Requesting...' : 'Request Connection'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function ClientMonthlyReportsSection({ reports }) {
  return (
    <div className="pf-card p-3">
      <div className="mb-3">
        <h6 className="fw-bold mb-0">Monthly Project Reports ({(reports || []).length})</h6>
        <p className="small text-muted mb-0">Published monthly progress summaries, task completion counts, highlights, and next steps.</p>
      </div>
      {(reports || []).length === 0 ? (
        <EmptyState icon="bi-file-earmark-bar-graph" title="No monthly reports published yet" description="Monthly progress reports published by your connected organizations will appear here." />
      ) : (
        <div className="row g-3">
          {reports.map((r) => (
            <div key={r.id} className="col-md-6">
              <div className="p-3 rounded-3 h-100" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                  <div>
                    <span className="pf-pill-gold me-2">{r.reportMonth}</span>
                    <strong className="small">{r.title}</strong>
                  </div>
                  <strong className="small pf-tabular">{r.progressPercent}%</strong>
                </div>
                <div className="small text-muted mb-2" style={{ fontSize: '0.72rem' }}>
                  {r.projectName} · {r.organizationName} · {r.completedTasks}/{r.totalTasks} tasks done
                </div>
                <div className="progress mb-2" style={{ height: 5 }}>
                  <div className="progress-bar" style={{ width: `${r.progressPercent}%` }} />
                </div>
                <p className="small mb-2">{r.summary}</p>
                {r.highlights && (
                  <div className="small text-muted"><strong>Highlights:</strong> {r.highlights}</div>
                )}
                {r.nextSteps && (
                  <div className="small text-muted mt-1"><strong>Next Steps:</strong> {r.nextSteps}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
