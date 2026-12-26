import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { dashboardApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosClient';
import { LoadingSpinner } from '../components/UiBits';
import SuperAdminOverviewSection from '../features/superAdmin/SuperAdminOverviewSection';
import SuperAdminOrganizationsSection from '../features/superAdmin/SuperAdminOrganizationsSection';
import {
  SuperAdminAnalyticsReportsSection,
  SuperAdminAuditLogsSection,
  SuperAdminClientApprovalsSection,
  SuperAdminOrgRequestsSection,
  SuperAdminProjectsSection,
  SuperAdminSettingsSection,
  SuperAdminUsersSection,
} from '../features/superAdmin/SuperAdminGovernanceSections';

const TABS = [
  { key: 'dashboard', label: 'Overview', icon: 'bi-speedometer2' },
  { key: 'organizations', label: 'Organizations', icon: 'bi-buildings' },
  { key: 'users', label: 'Users', icon: 'bi-people' },
  { key: 'requests', label: 'Organization Requests', icon: 'bi-envelope-exclamation' },
  { key: 'client-approvals', label: 'Client Approvals', icon: 'bi-person-check' },
  { key: 'projects', label: 'Projects', icon: 'bi-kanban' },
  { key: 'analytics', label: 'Platform Analytics', icon: 'bi-graph-up-arrow' },
  { key: 'reports', label: 'Reports', icon: 'bi-file-earmark-spreadsheet' },
  { key: 'audit', label: 'Audit Logs', icon: 'bi-shield-check' },
  { key: 'settings', label: 'System Settings', icon: 'bi-gear' },
];

export default function SuperAdminDashboardPage() {
  const { section, orgId: routeOrgId } = useParams();
  const navigate = useNavigate();

  const activeTab = routeOrgId
    ? 'organizations'
    : section && TABS.some((t) => t.key === section)
    ? section
    : 'dashboard';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [summary, setSummary] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [orgs, setOrgs] = useState([]);
  const [users, setUsers] = useState([]);
  const [orgRequests, setOrgRequests] = useState([]);
  const [clientApprovals, setClientApprovals] = useState([]);
  const [projects, setProjects] = useState([]);
  const [logs, setLogs] = useState([]);
  const [settings, setSettings] = useState(null);

  const [selectedOrgId, setSelectedOrgId] = useState(routeOrgId || null);
  const [orgDetail, setOrgDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);

  const loadOrgDetail = useCallback(async (id) => {
    if (!id) {
      setOrgDetail(null);
      return;
    }
    setDetailLoading(true);
    try {
      const detail = await dashboardApi.superOrgDetail(id);
      setOrgDetail(detail);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load organization details.'));
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const loadAll = useCallback(async (silent = false) => {
    if (silent !== true) setLoading(true);
    setError('');
    try {
      const safe = (fn, fallback) => (fn ? fn().catch(() => fallback) : Promise.resolve(fallback));
      const [dash, anal, orgList, userPage, reqList, clientAppList, projList, logPage, platSettings] = await Promise.all([
        dashboardApi.superAdmin(),
        safe(dashboardApi.superAnalytics, null),
        dashboardApi.superOrgs(),
        dashboardApi.superUsers(),
        safe(dashboardApi.superOrgRequests, []),
        safe(dashboardApi.superClientApprovals, []),
        safe(dashboardApi.superProjects, []),
        dashboardApi.superAuditLogs(),
        safe(dashboardApi.superSettings, null),
      ]);
      setSummary(dash);
      setAnalytics(anal);
      setOrgs(orgList || []);
      setUsers(userPage?.content || []);
      setOrgRequests(reqList || []);
      setClientApprovals(clientAppList || []);
      setProjects(projList || []);
      setLogs(logPage?.content || []);
      setSettings(platSettings);

      const targetId = routeOrgId || selectedOrgId;
      if (targetId) {
        const d = await safe(() => dashboardApi.superOrgDetail(targetId), null);
        setOrgDetail(d);
      }
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [routeOrgId, selectedOrgId]);

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (routeOrgId) {
      setSelectedOrgId(routeOrgId);
      loadOrgDetail(routeOrgId);
    }
  }, [routeOrgId, loadOrgDetail]);

  const navigateTab = (key) => {
    setNotice('');
    setError('');
    if (key !== 'organizations') {
      setSelectedOrgId(null);
      setOrgDetail(null);
    }
    navigate(key === 'dashboard' ? '/admin/super' : `/admin/super/${key}`);
  };

  const handleSelectOrg = (id) => {
    setSelectedOrgId(id);
    navigate(`/admin/super/organizations/${id}`);
  };

  const handleClearOrg = () => {
    setSelectedOrgId(null);
    setOrgDetail(null);
    navigate('/admin/super/organizations');
  };

  const runAction = async (fn, successMsg) => {
    setError('');
    setNotice('');
    try {
      await fn();
      if (successMsg) setNotice(successMsg);
      await loadAll(true);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  if (loading) return <LoadingSpinner label="Loading platform administration..." />;

  const activeLabel = TABS.find((t) => t.key === activeTab)?.label || 'Overview';

  return (
    <div>
      <div className="pf-dash-hero mb-3">
        <div>
          <div className="pf-breadcrumb">
            <span className="pf-breadcrumb-root">Super Admin</span>
            <span>/</span>
            <span>{activeLabel}</span>
          </div>
          <h1 className="pf-dash-title">
            {activeTab === 'dashboard' ? 'Super Admin Console' : activeLabel}
          </h1>
          <p className="small mb-0 mt-1" style={{ color: 'var(--pf-text-muted)' }}>
            Platform-wide administration for organizations, users, requests, analytics, reports, audit logs, and system settings.
          </p>
        </div>
        <button type="button" className="btn pf-btn-ghost btn-sm px-3" onClick={() => loadAll()}>
          <i className="bi bi-arrow-clockwise me-1" /> Refresh
        </button>
      </div>

      {error && <div className="alert alert-danger py-2 small rounded-3">{error}</div>}
      {notice && <div className="alert alert-success py-2 small rounded-3">{notice}</div>}

      <div className="pf-section-tabs mb-3" role="tablist" aria-label="Super Admin sections">
        {TABS.map((t) => (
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

      {activeTab === 'dashboard' && (
        <SuperAdminOverviewSection
          analytics={analytics}
          summary={summary}
          pendingRequestsCount={orgRequests.filter((r) => r.verificationStatus === 'PENDING_VERIFICATION').length}
          onNavigate={navigateTab}
        />
      )}
      {activeTab === 'organizations' && (
        <SuperAdminOrganizationsSection
          orgs={orgs}
          selectedOrgId={selectedOrgId}
          orgDetail={orgDetail}
          detailLoading={detailLoading}
          onSelectOrg={handleSelectOrg}
          onClearSelection={handleClearOrg}
          onToggleOrg={(org) =>
            runAction(
              () => dashboardApi.toggleOrg(org.id, !org.active),
              `${org.name} ${org.active ? 'suspended' : 'activated'}.`
            )
          }
        />
      )}
      {activeTab === 'users' && (
        <SuperAdminUsersSection
          users={users}
          selectedUser={selectedUser}
          onCloseUser={() => setSelectedUser(null)}
          onViewUser={async (userId) => {
            try {
              const detail = await dashboardApi.superUserDetail(userId);
              setSelectedUser(detail);
            } catch (err) {
              setError(extractErrorMessage(err));
            }
          }}
          onToggleUser={(u) =>
            runAction(
              () => dashboardApi.updateUser(u.id, { active: !u.active, role: u.role }),
              `${u.fullName} ${u.active ? 'suspended' : 'reactivated'}.`
            )
          }
          onDeleteUser={(u) =>
            runAction(
              () => dashboardApi.deleteUser(u.id),
              `${u.fullName} (${u.email}) deleted from ProjectFlow.`
            )
          }
        />
      )}
      {activeTab === 'requests' && (
        <SuperAdminOrgRequestsSection
          requests={orgRequests}
          onApprove={(id, note) =>
            runAction(() => dashboardApi.approveOrgRequest(id, note), 'Organization approved and activated.')
          }
          onReject={(id, note) =>
            runAction(() => dashboardApi.rejectOrgRequest(id, note), 'Organization request rejected/suspended.')
          }
        />
      )}
      {activeTab === 'client-approvals' && (
        <SuperAdminClientApprovalsSection
          approvals={clientApprovals}
          onApprove={(id, note) =>
            runAction(() => dashboardApi.approveClientAccount(id, note), 'Client Portal account approved.')
          }
          onReject={(id, note) =>
            runAction(() => dashboardApi.rejectClientAccount(id, note), 'Client Portal account rejected.')
          }
        />
      )}
      {activeTab === 'projects' && <SuperAdminProjectsSection projects={projects} />}
      {activeTab === 'analytics' && (
        <SuperAdminAnalyticsReportsSection analytics={analytics} orgs={orgs} users={users} projects={projects} mode="analytics" />
      )}
      {activeTab === 'reports' && (
        <SuperAdminAnalyticsReportsSection analytics={analytics} orgs={orgs} users={users} projects={projects} mode="reports" />
      )}
      {activeTab === 'audit' && (
        <SuperAdminAuditLogsSection
          logs={logs}
          onClearLogs={() =>
            runAction(
              () => dashboardApi.clearSuperAuditLogs(),
              'Audit logs cleared. A record of this action has been preserved.'
            )
          }
        />
      )}
      {activeTab === 'settings' && (
        <SuperAdminSettingsSection
          settings={settings}
          onSave={(form) =>
            runAction(async () => {
              const updated = await dashboardApi.updateSuperSettings(form);
              window.dispatchEvent(new CustomEvent('pf:maintenance-updated', { detail: updated || form }));
            }, 'Platform settings saved and audited.')
          }
        />
      )}
    </div>
  );
}
