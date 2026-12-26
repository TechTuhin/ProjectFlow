import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useOrg } from '../../context/OrgContext';
import { dashboardApi, invitationApi, orgApi, orgGovernanceApi, projectApi } from '../../api/services';
import { extractErrorMessage } from '../../api/axiosClient';
import { EmptyState, LoadingSpinner } from '../../components/UiBits';
import ProfileAccountSettings from '../../components/profile/ProfileAccountSettings';
import {
  ClientsSection,
  DepartmentsSection,
  EmployeesSection,
  OverviewSection,
  ProjectsSection,
  TeamsSection,
} from './OrgSections';
import {
  AnnouncementsSection,
  AuditLogsSection,
  OrgSettingsSection,
  ReportsSection,
} from './OrgGovernanceSections';
import AssignRoleModal from './AssignRoleModal';

const TABS = [
  { key: 'dashboard', label: 'Overview', icon: 'bi-grid-1x2', perm: 'organization.view' },
  { key: 'projects', label: 'Projects', icon: 'bi-kanban', perm: 'project.view' },
  { key: 'employees', label: 'Employees', icon: 'bi-people', perm: 'employee.view' },
  { key: 'departments', label: 'Departments', icon: 'bi-diagram-3', perm: 'department.view' },
  { key: 'teams', label: 'Teams', icon: 'bi-collection', perm: 'team.view' },
  { key: 'announcements', label: 'Announcements', icon: 'bi-megaphone', perm: 'announcement.view' },
  { key: 'reports', label: 'Reports', icon: 'bi-graph-up', perm: 'report.organization.view' },
  { key: 'audit-logs', label: 'Audit Logs', icon: 'bi-shield-check', perm: 'audit.view' },
  { key: 'settings', label: 'Settings', icon: 'bi-gear', perm: 'organization.settings.manage' },
  { key: 'profile', label: 'My Profile', icon: 'bi-person-badge', perm: 'organization.view', ceoOnly: true },
];

export default function OrganizationDashboardPage({ defaultMode }) {
  const { section } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { activeOrgId, reloadOrganizations } = useOrg();

  const activeTab = section && TABS.some((t) => t.key === section) ? section : 'dashboard';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [permState, setPermState] = useState({ role: null, permissions: [] });
  const [summary, setSummary] = useState(null);
  const [orgDetails, setOrgDetails] = useState(null);
  const [projects, setProjects] = useState([]);
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [teams, setTeams] = useState([]);
  const [clients, setClients] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [logs, setLogs] = useState([]);
  const [joinRequests, setJoinRequests] = useState([]);
  const [approveTarget, setApproveTarget] = useState(null);
  const [createdInvite, setCreatedInvite] = useState(null);

  const effectiveRole = permState.role || user?.role;
  const isExecutive = defaultMode === 'executive' || effectiveRole === 'CEO';
  const basePath = isExecutive ? '/executive' : '/organization';
  const permissions = permState.permissions || [];

  const loadAll = useCallback(async (silent = false) => {
    if (!activeOrgId) {
      setLoading(false);
      return;
    }
    if (silent !== true) setLoading(true);
    setError('');
    try {
      const perms = await orgGovernanceApi.myPermissions(activeOrgId);
      setPermState(perms || { role: null, permissions: [] });
      const pList = perms?.permissions || [];

      const [overview, org, projPage, memList, deptList, teamList, clientList, annList, auditPage] =
        await Promise.all([
          orgGovernanceApi.overview(activeOrgId),
          orgApi.get(activeOrgId),
          projectApi.list(activeOrgId, { size: 50, archived: false }),
          orgApi.members(activeOrgId),
          orgGovernanceApi.departments(activeOrgId, false),
          orgApi.teams(activeOrgId),
          pList.includes('client.view') ? invitationApi.listClients(activeOrgId).catch(() => []) : Promise.resolve([]),
          orgGovernanceApi.announcements(activeOrgId),
          pList.includes('audit.view') ? dashboardApi.orgAuditLogs(activeOrgId).catch(() => ({ content: [] })) : Promise.resolve({ content: [] }),
        ]);

      setSummary(overview);
      setOrgDetails(org);
      setProjects(projPage?.content || []);
      setMembers(memList || []);
      setDepartments(deptList || []);
      setTeams(teamList || []);
      setClients(clientList || []);
      setAnnouncements(annList || []);
      setLogs(auditPage?.content || []);

      const [inv, reqs] = await Promise.all([
        pList.includes('employee.invite') ? invitationApi.list(activeOrgId).catch(() => []) : Promise.resolve([]),
        pList.includes('join_request.review') ? invitationApi.listJoinRequests(activeOrgId).catch(() => []) : Promise.resolve([]),
      ]);
      setInvitations(inv || []);
      setJoinRequests(reqs || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load organization dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const navigateTab = (tabKey) => {
    setNotice('');
    setError('');
    navigate(`${basePath}/${tabKey}`);
  };

  const runAction = async (fn, successMsg) => {
    setError('');
    setNotice('');
    try {
      const res = await fn();
      if (successMsg) setNotice(successMsg);
      await loadAll();
      return res;
    } catch (err) {
      setError(extractErrorMessage(err));
      return null;
    }
  };

  if (!activeOrgId) {
    return (
      <EmptyState
        icon="bi-buildings"
        title="No organization selected"
        description="Select or create an organization workspace to open this dashboard."
      />
    );
  }

  if (loading) {
    return <LoadingSpinner label={isExecutive ? 'Loading executive overview...' : 'Loading organization dashboard...'} />;
  }

  if (error && !summary) {
    return (
      <div className="pf-card p-4 text-center">
        <i className="bi bi-shield-exclamation fs-1 text-danger d-block mb-2" />
        <h5 className="fw-bold">Access Restricted or Load Failed</h5>
        <p className="text-muted small mb-3">{error}</p>
        <button type="button" className="btn pf-btn-primary btn-sm" onClick={loadAll}>
          Retry
        </button>
      </div>
    );
  }

  const visibleTabs = TABS.filter((t) => permissions.includes(t.perm) && (!t.ceoOnly || (isExecutive && effectiveRole === 'CEO')));

  return (
    <div>
      {/* Header (Dashbyte breadcrumb style) */}
      <div className="pf-dash-hero mb-3">
        <div>
          <div className="pf-breadcrumb">
            <span className="pf-breadcrumb-root">Dashboard</span>
            <span>/</span>
            <span>{isExecutive ? 'Executive Oversight · CEO' : 'Organization Admin'}</span>
            {orgDetails?.name && (
              <>
                <span>/</span>
                <span>{orgDetails.name}</span>
              </>
            )}
          </div>
          <h1 className="pf-dash-title">
            {isExecutive ? 'Executive Organization Overview' : 'Organization Dashboard'}
          </h1>
          <p className="small mb-0 mt-1" style={{ color: 'var(--pf-text-muted)' }}>
            {isExecutive
              ? 'Read-oriented portfolio health, delivery progress, department snapshots, and authorized reports.'
              : 'Workspace setup, employee administration, departments, announcements, settings, and audit logs.'}
          </p>
        </div>

        <button type="button" className="btn pf-btn-ghost btn-sm px-3" onClick={loadAll}>
          <i className="bi bi-arrow-clockwise me-1" /> Refresh
        </button>
      </div>

      {error && <div className="alert alert-danger py-2 small rounded-3">{error}</div>}
      {notice && <div className="alert alert-success py-2 small rounded-3">{notice}</div>}

      {/* Role-aware Section Tabs */}
      <div className="pf-section-tabs mb-4" role="tablist" aria-label="Organization sections">
        {visibleTabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={activeTab === t.key}
            className={`pf-section-tab ${activeTab === t.key ? 'active' : ''}`}
            onClick={() => navigateTab(t.key)}
          >
            <i className={`bi ${t.icon}`} />
            {t.label}
          </button>
        ))}
      </div>

      {/* Active Section */}
      {activeTab === 'dashboard' && summary && (
        <OverviewSection
          summary={summary}
          isExecutive={isExecutive}
          departments={departments}
          joinRequests={joinRequests}
          permissions={permissions}
          onNavigateTab={navigateTab}
          onOpenApprove={(req) => setApproveTarget(req)}
          onRejectJoinRequest={(requestId, note) =>
            runAction(
              () => invitationApi.rejectJoinRequest(activeOrgId, requestId, { note }),
              'Join request rejected and applicant notified.'
            )
          }
        />
      )}
      {activeTab === 'projects' && <ProjectsSection projects={projects} permissions={permissions} />}
      {activeTab === 'employees' && (
        <EmployeesSection
          members={members}
          invitations={invitations}
          joinRequests={joinRequests}
          departments={departments}
          permissions={permissions}
          createdInvite={createdInvite}
          onAddExisting={(payload) => runAction(() => orgApi.inviteMember(activeOrgId, payload), 'Member added to organization and emailed.')}
          onRoleChange={(userId, role) => runAction(() => orgApi.updateMemberRole(activeOrgId, userId, role), 'Member role updated.')}
          onRemoveMember={(userId) => runAction(() => orgApi.removeMember(activeOrgId, userId), 'Member removed.')}
          onCreateInvitation={(payload) =>
            runAction(async () => {
              const res = await invitationApi.create(activeOrgId, payload);
              setCreatedInvite(res);
              return res;
            }, payload.email ? `Invitation emailed to ${payload.email} as ${String(payload.invitedRole || '').replace(/_/g, ' ')}.` : 'Single-use invitation generated.')
          }
          onRevokeInvitation={(id) => runAction(() => invitationApi.revoke(activeOrgId, id), 'Invitation revoked.')}
          onOpenApprove={(req) => setApproveTarget(req)}
          onRejectJoinRequest={(requestId, note) =>
            runAction(
              () => invitationApi.rejectJoinRequest(activeOrgId, requestId, { note }),
              'Join request rejected and applicant notified.'
            )
          }
        />
      )}
      {activeTab === 'departments' && (
        <DepartmentsSection
          departments={departments}
          members={members}
          permissions={permissions}
          onCreate={(payload) => runAction(() => orgGovernanceApi.createDepartment(activeOrgId, payload), 'Department created.')}
          onUpdate={(id, payload) => runAction(() => orgGovernanceApi.updateDepartment(id, payload), 'Department updated.')}
          onArchive={(id, archived) => runAction(() => orgGovernanceApi.archiveDepartment(id, archived), archived ? 'Department archived.' : 'Department restored.')}
        />
      )}
      {activeTab === 'teams' && (
        <TeamsSection
          teams={teams}
          members={members}
          departments={departments}
          permissions={permissions}
          onCreateTeam={(payload) => runAction(() => orgApi.createTeam(activeOrgId, payload), 'Team created.')}
          onDeleteTeam={(id) => runAction(() => orgApi.deleteTeam(activeOrgId, id), 'Team deleted.')}
          onAddMember={(teamId, userId) => runAction(() => orgApi.addTeamMember(activeOrgId, teamId, userId), 'Member added to team.')}
          onRemoveMember={(teamId, userId) => runAction(() => orgApi.removeTeamMember(activeOrgId, teamId, userId), 'Member removed from team.')}
        />
      )}
      {activeTab === 'announcements' && (
        <AnnouncementsSection
          announcements={announcements}
          permissions={permissions}
          onCreate={(payload) => runAction(() => orgGovernanceApi.createAnnouncement(activeOrgId, payload), 'Announcement published.')}
          onArchive={(id) => runAction(() => orgGovernanceApi.archiveAnnouncement(id), 'Announcement archived.')}
        />
      )}
      {activeTab === 'reports' && <ReportsSection summary={summary} isExecutive={isExecutive} permissions={permissions} />}
      {activeTab === 'audit-logs' && <AuditLogsSection logs={logs} />}
      {activeTab === 'settings' && (
        <OrgSettingsSection
          orgDetails={orgDetails}
          permissions={permissions}
          onSave={async (form) => {
            await runAction(() => orgApi.update(activeOrgId, form), 'Organization settings saved.');
            await reloadOrganizations();
          }}
        />
      )}
      {activeTab === 'profile' && isExecutive && effectiveRole === 'CEO' && (
        <ProfileAccountSettings embedded />
      )}

      {approveTarget && (
        <AssignRoleModal
          request={approveTarget}
          hasExistingCeo={(members || []).some((m) => m.role === 'CEO')}
          onClose={() => setApproveTarget(null)}
          onConfirm={async (requestId, approvedRole, note) => {
            try {
              await invitationApi.approveJoinRequest(activeOrgId, requestId, { approvedRole, note });
              await loadAll(true);
            } catch (err) {
              throw new Error(extractErrorMessage(err, 'Unable to approve request.'));
            }
          }}
        />
      )}
    </div>
  );
}
