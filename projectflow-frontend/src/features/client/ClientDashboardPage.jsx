import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { clientApi } from '../../api/services';
import { extractErrorMessage } from '../../api/axiosClient';
import { useAuth } from '../../context/AuthContext';
import { LoadingSpinner } from '../../components/UiBits';
import ProfileAccountSettings from '../../components/profile/ProfileAccountSettings';
import ClientOverviewSection from './ClientOverviewSection';
import { ClientConnectionsSection, ClientMonthlyReportsSection } from './ClientConnectionsReportsSections';
import { ClientProposalsSection, ClientRequestsSection } from './ClientDiscoveryRequestsSections';
import {
  ClientDeliverablesSection,
  ClientFilesSection,
  ClientMeetingsSection,
  ClientMessagesSection,
  ClientProjectsSection,
} from './ClientProjectsWorkSections';

const TABS = [
  { key: 'dashboard', label: 'Overview', icon: 'bi-speedometer2' },
  { key: 'connections', label: 'Org Connections', icon: 'bi-diagram-3' },
  { key: 'requests', label: 'My Requests', icon: 'bi-send' },
  { key: 'proposals', label: 'Proposals', icon: 'bi-envelope-open' },
  { key: 'projects', label: 'My Projects', icon: 'bi-kanban' },
  { key: 'reports', label: 'Monthly Reports', icon: 'bi-file-earmark-bar-graph' },
  { key: 'deliverables', label: 'Deliverables', icon: 'bi-box-seam' },
  { key: 'messages', label: 'Messages', icon: 'bi-chat-dots' },
  { key: 'files', label: 'Files', icon: 'bi-paperclip' },
  { key: 'meetings', label: 'Meetings', icon: 'bi-calendar-event' },
  { key: 'profile', label: 'Profile & Settings', icon: 'bi-person-badge' },
];

export default function ClientDashboardPage() {
  const { section } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth() || {};
  const activeTab = section && TABS.some((t) => t.key === section) ? section : 'dashboard';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [summary, setSummary] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [requests, setRequests] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [projects, setProjects] = useState([]);
  const [deliverables, setDeliverables] = useState([]);
  const [files, setFiles] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [profile, setProfile] = useState(null);
  const [approvalInfo, setApprovalInfo] = useState(null);
  const [connections, setConnections] = useState([]);
  const [monthlyReports, setMonthlyReports] = useState([]);

  const [preselectedOrgId, setPreselectedOrgId] = useState('');
  const [selectedProject, setSelectedProject] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const safe = (fn, fallback) => (fn ? fn().catch(() => fallback) : Promise.resolve(fallback));
      const [dash, orgs, reqs, props, projs, dlvs, fls, mtgs, prof, appInfo, conns, mReports] = await Promise.all([
        clientApi.dashboard(),
        clientApi.organizations(),
        clientApi.requests(),
        clientApi.proposals(),
        clientApi.projects(),
        clientApi.deliverables(),
        clientApi.files(),
        clientApi.meetings(),
        clientApi.profile(),
        safe(clientApi.approvalStatus, null),
        safe(clientApi.connections, []),
        safe(clientApi.monthlyReports, []),
      ]);
      setSummary(dash);
      setOrganizations(orgs || []);
      setRequests(reqs || []);
      setProposals(props || []);
      setProjects(projs || []);
      setDeliverables(dlvs || []);
      setFiles(fls || []);
      setMeetings(mtgs || []);
      setProfile(prof);
      setApprovalInfo(appInfo);
      setConnections(conns || []);
      setMonthlyReports(mReports || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load Client Dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const runAction = async (fn, msg) => {
    setError('');
    setNotice('');
    try {
      await fn();
      if (msg) setNotice(msg);
      await loadAll();
      return true;
    } catch (err) {
      setError(extractErrorMessage(err));
      return false;
    }
  };

  const openProjectDetail = async (projectId) => {
    try {
      const detail = await clientApi.projectDetail(projectId);
      setSelectedProject(detail);
      navigate('/client/projects');
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleDownloadFile = async (f) => {
    try {
      const res = await clientApi.downloadFile(f.taskId, f.id);
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = f.fileName || 'download';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  if (section === 'organizations') return <Navigate to="/client/connections" replace />;
  if (loading) return <LoadingSpinner label="Loading client workspace..." />;

  const activeLabel = TABS.find((t) => t.key === activeTab)?.label || 'Overview';

  return (
    <div>
      <div className="pf-dash-hero mb-3">
        <div>
          <div className="pf-breadcrumb">
            <span className="pf-breadcrumb-root">{user?.role === 'MARKETING_MANAGER' ? 'Marketing Manager' : 'Client'}</span>
            <span>/</span>
            <span>{activeLabel}</span>
          </div>
          <h1 className="pf-dash-title">{activeTab === 'dashboard' ? 'Client Dashboard' : activeLabel}</h1>
        </div>
        <button type="button" className="pf-icon-action" onClick={loadAll} aria-label="Refresh" title="Refresh">
          <i className="bi bi-arrow-clockwise" />
        </button>
      </div>

      {error && <div className="alert alert-danger py-2 small rounded-3">{error}</div>}
      {notice && <div className="alert alert-success py-2 small rounded-3">{notice}</div>}
      {approvalInfo?.approvalStatus && approvalInfo.approvalStatus !== 'APPROVED' && (
        <div
          className="pf-card p-3 mb-3 small"
          style={{ borderLeft: '3px solid var(--pf-gold)', background: 'rgba(201, 154, 46, 0.08)' }}
        >
          <strong>Account Status: {approvalInfo.approvalStatus}</strong> —{' '}
          {approvalInfo.approvalStatus === 'PENDING'
            ? 'Your Client Portal account is awaiting first-time Super Admin approval before you can connect with organizations.'
            : approvalInfo.reviewNote || 'Please contact platform support for details.'}
        </div>
      )}

      <div className="pf-section-tabs mb-3" role="tablist" aria-label="Client dashboard sections">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={activeTab === t.key}
            className={`pf-section-tab ${activeTab === t.key ? 'active' : ''}`}
            onClick={() => {
              setSelectedProject(null);
              navigate(`/client/${t.key}`);
            }}
          >
            <i className={`bi ${t.icon}`} />
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'dashboard' && summary && (
        <ClientOverviewSection
          summary={summary}
          onNavigate={(k) => navigate(`/client/${k}`)}
          onOpenProject={openProjectDetail}
        />
      )}
      {activeTab === 'connections' && (
        <ClientConnectionsSection
          organizations={organizations}
          connections={connections}
          approvalStatus={approvalInfo?.approvalStatus}
          onRequestConnection={(orgId, note) =>
            runAction(() => clientApi.requestConnection(orgId, note), 'Organization connection request submitted.')
          }
          onStartProject={(orgId) => {
            setPreselectedOrgId(orgId);
            navigate('/client/requests');
          }}
        />
      )}
      {activeTab === 'reports' && <ClientMonthlyReportsSection reports={monthlyReports} />}
      {activeTab === 'requests' && (
        <ClientRequestsSection
          organizations={organizations}
          preselectedOrgId={preselectedOrgId}
          requests={requests}
          onCreate={(payload) => runAction(() => clientApi.createRequest(payload), 'Project request submitted.')}
          onCancel={(id) => runAction(() => clientApi.cancelRequest(id), 'Request cancelled.')}
        />
      )}
      {activeTab === 'proposals' && (
        <ClientProposalsSection
          proposals={proposals}
          onAccept={(id, note) => runAction(() => clientApi.acceptProposal(id, note), 'Proposal accepted and project created!')}
          onReject={(id, note) => runAction(() => clientApi.rejectProposal(id, note), 'Proposal rejected.')}
          onRequestChanges={(id, note) => runAction(() => clientApi.requestProposalChanges(id, note), 'Changes requested.')}
        />
      )}
      {activeTab === 'projects' && (
        <ClientProjectsSection
          projects={projects}
          selectedProject={selectedProject}
          onOpenProject={openProjectDetail}
          onCloseDetail={() => setSelectedProject(null)}
          onDownloadFile={handleDownloadFile}
        />
      )}
      {activeTab === 'deliverables' && (
        <ClientDeliverablesSection
          deliverables={deliverables}
          onApprove={(id, note) => runAction(() => clientApi.approveDeliverable(id, note), 'Deliverable approved.')}
          onRequestRevision={(id, note) => runAction(() => clientApi.requestDeliverableRevision(id, note), 'Revision requested.')}
        />
      )}
      {activeTab === 'messages' && <ClientMessagesSection projects={projects} />}
      {activeTab === 'files' && <ClientFilesSection files={files} />}
      {activeTab === 'meetings' && <ClientMeetingsSection meetings={meetings} />}
      {activeTab === 'profile' && <ProfileAccountSettings embedded onProfileUpdated={setProfile} />}
    </div>
  );
}
