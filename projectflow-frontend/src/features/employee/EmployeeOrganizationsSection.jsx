import React, { useState } from 'react';
import { employeeApi } from '../../api/services';
import { extractErrorMessage } from '../../api/axiosClient';
import { EmptyState, StatusBadge } from '../../components/UiBits';
import { formatDate } from '../../utils/formatters';

const ROLE_OPTIONS = [
  { value: 'EMPLOYEE', label: 'Employee' },
  { value: 'PROJECT_MANAGER', label: 'Project Manager' },
  { value: 'MARKETING_MANAGER', label: 'Client / Marketing Manager' },
  { value: 'TEAM_MEMBER', label: 'Team Member' },
];

function roleLabel(role) {
  return ROLE_OPTIONS.find((r) => r.value === role)?.label || String(role || '').replace(/_/g, ' ');
}

export default function EmployeeOrganizationsSection({ organizations, joinRequests, onRefresh }) {
  const [search, setSearch] = useState('');
  const [roleByOrg, setRoleByOrg] = useState({});
  const [msgByOrg, setMsgByOrg] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const filtered = (organizations || []).filter((org) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      org.name?.toLowerCase().includes(q) ||
      org.organizationType?.toLowerCase().includes(q) ||
      org.description?.toLowerCase().includes(q)
    );
  });

  const handleRequestJoin = async (org) => {
    setBusyId(org.id);
    setError('');
    setNotice('');
    try {
      const requestedRole = roleByOrg[org.id] || 'EMPLOYEE';
      await employeeApi.createJoinRequest({
        organizationId: org.id,
        requestedRole,
        message: (msgByOrg[org.id] || '').trim() || undefined,
      });
      setMsgByOrg((prev) => ({ ...prev, [org.id]: '' }));
      setNotice(`Join request sent to ${org.name} as ${roleLabel(requestedRole)}.`);
      await onRefresh();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to submit join request.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (requestId) => {
    setBusyId(requestId);
    setError('');
    setNotice('');
    try {
      await employeeApi.cancelJoinRequest(requestId);
      setNotice('Join request cancelled.');
      await onRefresh();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to cancel join request.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="d-flex flex-column gap-3">
      {notice && <div className="alert alert-success py-2 small rounded-3 mb-0">{notice}</div>}
      {error && <div className="alert alert-danger py-2 small rounded-3 mb-0">{error}</div>}

      <div className="pf-card p-3">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h6 className="fw-bold mb-0">All Active Organizations ({filtered.length})</h6>
            <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>
              Choose an organization and request to join as an Employee, Project Manager, or Team Member.
            </p>
          </div>
          <input
            type="search"
            className="form-control form-control-sm"
            style={{ width: 220 }}
            placeholder="Search organizations..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon="bi-buildings"
            title="No organizations found"
            description="No active organizations matched your search criteria."
          />
        ) : (
          <div className="row g-3">
            {filtered.map((org) => {
              const isMember = Boolean(org.myMembershipRole);
              const isPending = org.myJoinRequestStatus === 'PENDING';
              const selectedRole = roleByOrg[org.id] || 'EMPLOYEE';
              const location = [org.city, org.country].filter(Boolean).join(', ');

              return (
                <div key={org.id} className="col-md-6 col-xl-4">
                  <div
                    className="p-3 rounded-3 h-100 d-flex flex-column justify-content-between"
                    style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}
                  >
                    <div>
                      <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                        <div className="min-width-0">
                          <div className="fw-bold text-truncate" style={{ fontSize: '0.88rem' }}>{org.name}</div>
                          <div className="small" style={{ color: 'var(--pf-text-muted)', fontSize: '0.72rem' }}>
                            {[org.organizationType, location].filter(Boolean).join(' · ') || 'Active Workspace'}
                          </div>
                        </div>
                        {isMember ? (
                          <span className="pf-pill-gold text-nowrap">
                            Member · {roleLabel(org.myMembershipRole)}
                          </span>
                        ) : isPending ? (
                          <span className="badge bg-warning bg-opacity-10 text-warning text-nowrap">
                            Pending · {roleLabel(org.myRequestedRole)}
                          </span>
                        ) : null}
                      </div>

                      {org.description && (
                        <p className="small mb-2" style={{ color: 'var(--pf-text-muted)', fontSize: '0.74rem' }}>
                          {org.description}
                        </p>
                      )}
                    </div>

                    {isMember ? (
                      <div className="small text-success fw-medium mt-2">
                        <i className="bi bi-check-circle me-1" /> You belong to this organization
                      </div>
                    ) : isPending ? (
                      <div className="d-flex justify-content-between align-items-center mt-2">
                        <span className="small" style={{ color: 'var(--pf-text-muted)', fontSize: '0.72rem' }}>
                          Awaiting org admin approval
                        </span>
                        {org.myJoinRequestId && (
                          <button
                            type="button"
                            className="btn btn-link btn-sm text-danger p-0"
                            disabled={busyId === org.myJoinRequestId}
                            onClick={() => handleCancel(org.myJoinRequestId)}
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="d-flex flex-column gap-2 mt-2 pt-2" style={{ borderTop: '1px solid var(--pf-border)' }}>
                        <select
                          aria-label={`Role for ${org.name}`}
                          className="form-select form-select-sm"
                          value={selectedRole}
                          onChange={(e) => setRoleByOrg((prev) => ({ ...prev, [org.id]: e.target.value }))}
                        >
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r.value} value={r.value}>
                              Request as {r.label}
                            </option>
                          ))}
                        </select>
                        <input
                          className="form-control form-control-sm"
                          placeholder="Optional note to org admin..."
                          value={msgByOrg[org.id] || ''}
                          onChange={(e) => setMsgByOrg((prev) => ({ ...prev, [org.id]: e.target.value }))}
                        />
                        <button
                          type="button"
                          className="btn pf-btn-primary btn-sm w-100"
                          disabled={busyId === org.id}
                          onClick={() => handleRequestJoin(org)}
                        >
                          {busyId === org.id ? 'Sending...' : 'Request to Join'}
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

      {/* My Submitted Join Requests */}
      <div className="pf-card p-3">
        <h6 className="fw-bold mb-2">My Join Requests ({(joinRequests || []).length})</h6>
        {(joinRequests || []).length === 0 ? (
          <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>
            You haven&apos;t submitted any organization join requests yet.
          </p>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle small mb-0">
              <thead>
                <tr>
                  <th>Organization</th>
                  <th>Requested Role</th>
                  <th>Status</th>
                  <th>Note / Feedback</th>
                  <th>Submitted</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {joinRequests.map((req) => (
                  <tr key={req.id}>
                    <td className="fw-semibold">{req.organizationName}</td>
                    <td>{roleLabel(req.requestedRole)}</td>
                    <td><StatusBadge value={req.status} /></td>
                    <td className="text-muted">{req.reviewNote || req.message || '—'}</td>
                    <td className="text-muted text-nowrap">{req.createdAt ? formatDate(req.createdAt) : '—'}</td>
                    <td className="text-end">
                      {req.status === 'PENDING' && (
                        <button
                          type="button"
                          className="btn btn-link btn-sm text-danger p-0"
                          disabled={busyId === req.id}
                          onClick={() => handleCancel(req.id)}
                        >
                          Cancel
                        </button>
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
  );
}
