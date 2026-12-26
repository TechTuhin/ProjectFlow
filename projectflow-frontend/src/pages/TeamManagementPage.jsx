import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useOrg } from '../context/OrgContext';
import { invitationApi, orgApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosClient';
import { EmptyState, LoadingSpinner } from '../components/UiBits';

function formatRoleLabel(role) {
  if (role === 'MARKETING_MANAGER') return 'Client / Marketing Manager';
  if (role === 'CEO') return 'CEO';
  if (role === 'ORGANIZATION_ADMIN') return 'Org Admin';
  return String(role || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function TeamManagementPage() {
  const { user } = useAuth() || {};
  const { activeOrgId, activeOrg } = useOrg();

  const isClientOnly = user?.role === 'CLIENT';
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const effectiveRole = activeOrg?.myRole || user?.role;
  const canManageMembers = isSuperAdmin || effectiveRole === 'ORGANIZATION_ADMIN';
  const canManageTeams = canManageMembers || effectiveRole === 'CEO' || effectiveRole === 'PROJECT_MANAGER';

  const [members, setMembers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('EMPLOYEE');
  const [genInviteEmail, setGenInviteEmail] = useState('');
  const [genInviteType, setGenInviteType] = useState('USER');
  const [genInviteRole, setGenInviteRole] = useState('EMPLOYEE');
  const [genInviteDept, setGenInviteDept] = useState('');
  const [createdInvite, setCreatedInvite] = useState(null);
  const [teamName, setTeamName] = useState('');
  const [teamDesc, setTeamDesc] = useState('');

  const load = useCallback(async () => {
    if (!activeOrgId || isClientOnly) return;
    setLoading(true);
    setError('');
    try {
      const [m, t] = await Promise.all([orgApi.members(activeOrgId), orgApi.teams(activeOrgId)]);
      setMembers(m || []);
      setTeams(t || []);
      if (canManageMembers) {
        try {
          const inv = await invitationApi.list(activeOrgId);
          setInvitations(inv || []);
        } catch {
          setInvitations([]);
        }
      } else {
        setInvitations([]);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId, canManageMembers, isClientOnly]);

  useEffect(() => {
    load();
  }, [load]);

  if (isClientOnly) {
    return (
      <EmptyState
        icon="bi-shield-lock"
        title="Access Restricted"
        description="Client accounts cannot view internal organization team members."
      />
    );
  }

  const hasExistingCeo = (members || []).some((m) => m.role === 'CEO');

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!canManageMembers) return;
    setError('');
    try {
      await orgApi.inviteMember(activeOrgId, { email: inviteEmail.trim(), role: inviteRole });
      setInviteEmail('');
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    if (!canManageTeams) return;
    setError('');
    try {
      await orgApi.createTeam(activeOrgId, { name: teamName.trim(), description: teamDesc.trim() });
      setTeamName('');
      setTeamDesc('');
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleRoleChange = async (userId, role) => {
    if (!canManageMembers) return;
    try {
      await orgApi.updateMemberRole(activeOrgId, userId, role);
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleAddTeamMember = async (teamId, userId) => {
    if (!userId || !canManageTeams) return;
    try {
      await orgApi.addTeamMember(activeOrgId, teamId, userId);
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleGenerateInvitation = async (e) => {
    e.preventDefault();
    if (!canManageMembers) return;
    setError('');
    setNotice('');
    setCreatedInvite(null);
    try {
      const role = genInviteType === 'CLIENT' ? 'CLIENT' : genInviteRole;
      const res = await invitationApi.create(activeOrgId, {
        email: genInviteEmail.trim() || undefined,
        invitationType: genInviteType,
        invitedRole: role,
        department: genInviteDept.trim() || undefined,
      });
      setCreatedInvite(res);
      setGenInviteEmail('');
      setGenInviteDept('');
      setNotice('Single-use invitation generated. Share the link securely.');
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleRevokeInvitation = async (invitationId) => {
    if (!canManageMembers) return;
    setError('');
    try {
      await invitationApi.revoke(activeOrgId, invitationId);
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner label="Loading teams and members..." />;

  return (
    <div>
      <h3 className="fw-bold mb-1">
        {canManageMembers ? 'Teams & Members' : 'Organization Directory & Teams'}
      </h3>
      <p className="text-muted small mb-4">
        {canManageMembers
          ? 'Manage organization access, roles, invitations, and functional teams.'
          : 'View organization members and functional teams. Member positions can only be changed by an Organization Admin.'}
      </p>

      {error && <div className="alert alert-danger small">{error}</div>}
      {notice && <div className="alert alert-success small">{notice}</div>}

      <div className="row g-3 mb-4">
        <div className="col-lg-7">
          <div className="pf-card p-3 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-semibold mb-0">Organization Members ({members.length})</h6>
              {!canManageMembers && (
                <span className="pf-pill-muted">Read-only</span>
              )}
            </div>

            {canManageMembers && (
              <form onSubmit={handleInvite} className="row g-2 mb-3">
                <div className="col-sm-6">
                  <input
                    type="email"
                    className="form-control form-control-sm"
                    placeholder="Registered user email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                  />
                </div>
                <div className="col-sm-4">
                  <select className="form-select form-select-sm" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                    <option value="EMPLOYEE">Employee</option>
                    <option value="PROJECT_MANAGER">Project Manager</option>
                    <option value="MARKETING_MANAGER">Client / Marketing Manager</option>
                    <option value="TEAM_MEMBER">Team Member</option>
                    <option value="CEO" disabled={hasExistingCeo}>
                      CEO {hasExistingCeo ? '(1/1 Assigned)' : '(Exactly 1)'}
                    </option>
                    <option value="ORGANIZATION_ADMIN">Org Admin</option>
                  </select>
                </div>
                <div className="col-sm-2">
                  <button type="submit" className="btn pf-btn-primary btn-sm w-100">Add</button>
                </div>
              </form>
            )}

            <div className="table-responsive">
              <table className="table table-hover align-middle small mb-0">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Position / Role</th>
                    {canManageMembers && <th />}
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.userId}>
                      <td className="fw-medium">{m.fullName}</td>
                      <td className="text-muted">{m.email}</td>
                      <td>
                        {canManageMembers ? (
                          <select
                            aria-label={`Role for ${m.fullName}`}
                            className="form-select form-select-sm"
                            style={{ maxWidth: 185 }}
                            value={m.role}
                            onChange={(e) => handleRoleChange(m.userId, e.target.value)}
                          >
                            <option value="EMPLOYEE">Employee</option>
                            <option value="PROJECT_MANAGER">Project Manager</option>
                            <option value="MARKETING_MANAGER">Client / Marketing Manager</option>
                            <option value="TEAM_MEMBER">Team Member</option>
                            <option value="CEO" disabled={hasExistingCeo && m.role !== 'CEO'}>
                              CEO {hasExistingCeo && m.role !== 'CEO' ? '(1/1 Assigned)' : ''}
                            </option>
                            <option value="ORGANIZATION_ADMIN">Org Admin</option>
                          </select>
                        ) : (
                          <span className={m.role === 'CEO' ? 'pf-pill-gold' : 'pf-pill-muted'}>
                            {formatRoleLabel(m.role)}
                          </span>
                        )}
                      </td>
                      {canManageMembers && (
                        <td className="text-end">
                          <button
                            type="button"
                            className="btn btn-link btn-sm text-danger p-0"
                            onClick={() => orgApi.removeMember(activeOrgId, m.userId).then(load).catch((e) => setError(extractErrorMessage(e)))}
                          >
                            Remove
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="col-lg-5">
          {canManageTeams && (
            <div className="pf-card p-3 mb-3">
              <h6 className="fw-semibold mb-3">Create Team</h6>
              <form onSubmit={handleCreateTeam}>
                <input
                  className="form-control form-control-sm mb-2"
                  placeholder="Team name (e.g. Platform Backend)"
                  required
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                />
                <textarea
                  className="form-control form-control-sm mb-2"
                  rows={2}
                  placeholder="Short description"
                  value={teamDesc}
                  onChange={(e) => setTeamDesc(e.target.value)}
                />
                <button type="submit" className="btn pf-btn-primary btn-sm">Create Team</button>
              </form>
            </div>
          )}

          {teams.length === 0 ? (
            <div className="pf-card p-3 small text-muted">No functional teams created yet.</div>
          ) : (
            teams.map((t) => (
              <div key={t.id} className="pf-card p-3 mb-3">
                <div className="d-flex justify-content-between align-items-start mb-1">
                  <h6 className="fw-semibold mb-0">{t.name}</h6>
                  {canManageTeams && (
                    <button
                      type="button"
                      className="btn btn-link btn-sm text-danger p-0"
                      onClick={() => orgApi.deleteTeam(activeOrgId, t.id).then(load).catch((e) => setError(extractErrorMessage(e)))}
                    >
                      Delete
                    </button>
                  )}
                </div>
                <p className="text-muted small mb-2">{t.description || 'No description'}</p>
                <div className="d-flex flex-wrap gap-1 mb-2">
                  {(t.members || []).map((tm) => (
                    <span key={tm.userId} className="badge bg-primary bg-opacity-10 text-primary d-inline-flex align-items-center gap-1">
                      {tm.fullName}
                      {canManageTeams && (
                        <button
                          type="button"
                          className="btn-close btn-close-sm"
                          style={{ fontSize: '0.55rem' }}
                          onClick={() => orgApi.removeTeamMember(activeOrgId, t.id, tm.userId).then(load).catch((e) => setError(extractErrorMessage(e)))}
                        />
                      )}
                    </span>
                  ))}
                </div>
                {canManageTeams && (
                  <select
                    className="form-select form-select-sm"
                    defaultValue=""
                    onChange={(e) => {
                      handleAddTeamMember(t.id, e.target.value);
                      e.target.value = '';
                    }}
                  >
                    <option value="">+ Add member to team...</option>
                    {members.map((m) => (
                      <option key={m.userId} value={m.userId}>{m.fullName}</option>
                    ))}
                  </select>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Onboarding Invitations (Organization Admin only) */}
      {canManageMembers && (
        <div className="row g-3 mt-1">
          <div className="col-lg-8">
            <div className="pf-card p-3 h-100">
              <h6 className="fw-semibold mb-1">Generate Onboarding Invitation</h6>
              <p className="text-muted small mb-3">
                Issue a single-use expiring link for a new Employee or Manager. Roles are enforced strictly by the invitation.
              </p>
              <form onSubmit={handleGenerateInvitation} className="row g-2 mb-3">
                <div className="col-sm-12">
                  <select
                    className="form-select form-select-sm"
                    value={genInviteRole}
                    onChange={(e) => {
                      setGenInviteType('USER');
                      setGenInviteRole(e.target.value);
                    }}
                  >
                    <option value="EMPLOYEE">Employee</option>
                    <option value="PROJECT_MANAGER">Project Manager</option>
                    <option value="MARKETING_MANAGER">Client / Marketing Manager</option>
                    <option value="CEO" disabled={hasExistingCeo}>
                      CEO {hasExistingCeo ? '(1/1 Assigned)' : '(Exactly 1)'}
                    </option>
                    <option value="ORGANIZATION_ADMIN">Org Admin</option>
                  </select>
                </div>
                <div className="col-sm-6">
                  <input
                    type="email"
                    className="form-control form-control-sm"
                    placeholder="Lock to email (optional)"
                    value={genInviteEmail}
                    onChange={(e) => setGenInviteEmail(e.target.value)}
                  />
                </div>
                <div className="col-sm-6">
                  <input
                    className="form-control form-control-sm"
                    placeholder="Department (optional)"
                    value={genInviteDept}
                    onChange={(e) => setGenInviteDept(e.target.value)}
                  />
                </div>
                <div className="col-12">
                  <button type="submit" className="btn pf-btn-primary btn-sm">
                    Create Invitation Link
                  </button>
                </div>
              </form>

              {createdInvite && (
                <div className="p-2 mb-3 rounded-3 small" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                  <div className="fw-semibold mb-1">Latest Invitation Link (shown once):</div>
                  <div className="input-group input-group-sm">
                    <input className="form-control" readOnly value={createdInvite.invitationLink} />
                    <button
                      type="button"
                      className="btn pf-btn-ghost"
                      onClick={() => navigator.clipboard?.writeText(createdInvite.invitationLink)}
                    >
                      Copy
                    </button>
                  </div>
                </div>
              )}

              <div className="table-responsive">
                <table className="table table-sm align-middle small mb-0">
                  <thead>
                    <tr>
                      <th>Type / Role</th>
                      <th>Email</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {invitations.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="text-muted text-center py-2">No invitations issued yet</td>
                      </tr>
                    ) : (
                      invitations.slice(0, 8).map((inv) => {
                        const status = inv.revoked
                          ? 'Revoked'
                          : inv.acceptedAt
                          ? 'Accepted'
                          : new Date(inv.expiresAt) < new Date()
                          ? 'Expired'
                          : 'Active';
                        return (
                          <tr key={inv.id}>
                            <td>
                              <span className="fw-medium">{inv.invitationType}</span>{' '}
                              <span className="text-muted">({inv.invitedRole})</span>
                            </td>
                            <td className="text-muted">{inv.email || 'Any'}</td>
                            <td>
                              <span className={`badge ${status === 'Active' ? 'bg-success bg-opacity-10 text-success' : 'bg-secondary bg-opacity-10 text-secondary'}`}>
                                {status}
                              </span>
                            </td>
                            <td className="text-end">
                              {status === 'Active' && (
                                <button
                                  type="button"
                                  className="btn btn-link btn-sm text-danger p-0"
                                  onClick={() => handleRevokeInvitation(inv.id)}
                                >
                                  Revoke
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
