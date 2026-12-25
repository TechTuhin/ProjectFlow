import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { clientApi } from '../../api/services';
import { extractErrorMessage } from '../../api/axiosClient';
import { LoadingSpinner } from '../../components/UiBits';
import ClientOverviewSection from './ClientOverviewSection';
import { ClientProposalsSection, ClientRequestsSection, DiscoverOrgsSection } from './ClientDiscoveryRequestsSections';
import {
  ClientDeliverablesSection,
  ClientFilesSection,
  ClientMeetingsSection,
  ClientMessagesSection,
  ClientProfileSection,
  ClientProjectsSection,
} from './ClientProjectsWorkSections';

const TABS = [
  { key: 'dashboard', label: 'Overview', icon: 'bi-speedometer2' },
  { key: 'organizations', label: 'Discover Organizations', icon: 'bi-buildings' },
  { key: 'requests', label: 'My Requests', icon: 'bi-send' },
  { key: 'proposals', label: 'Proposals', icon: 'bi-envelope-open' },
  { key: 'projects', label: 'My Projects', icon: 'bi-kanban' },
  { key: 'deliverables', label: 'Deliverables', icon: 'bi-box-seam' },
  { key: 'messages', label: 'Messages', icon: 'bi-chat-dots' },
  { key: 'files', label: 'Files', icon: 'bi-paperclip' },
  { key: 'meetings', label: 'Meetings', icon: 'bi-calendar-event' },
  { key: 'profile', label: 'My Profile', icon: 'bi-person-badge' },
];

export default function ClientDashboardPage() {
  const { section } = useParams();
  const navigate = useNavigate();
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

  const [preselectedOrgId, setPreselectedOrgId] = useState('');
  const [selectedProject, setSelectedProject] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dash, orgs, reqs, props, projs, dlvs, fls, mtgs, prof] = await Promise.all([
        clientApi.dashboard(),
        clientApi.organizations(),
        clientApi.requests(),
        clientApi.proposals(),
        clientApi.projects(),
        clientApi.deliverables(),
        clientApi.files(),
        clientApi.meetings(),
        clientApi.profile(),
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

  if (loading) return <LoadingSpinner label="Loading client & marketing workspace..." />;

  const activeLabel = TABS.find((t) => t.key === activeTab)?.label || 'Overview';

  return (
    <div>
      <div className="pf-dash-hero mb-3">
        <div>
          <div className="pf-breadcrumb">
            <span className="pf-breadcrumb-root">Client / Marketing Manager</span>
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
      {activeTab === 'organizations' && (
        <DiscoverOrgsSection
          organizations={organizations}
          onStartRequest={(orgId) => {
            setPreselectedOrgId(orgId);
            navigate('/client/requests');
          }}
        />
      )}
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
      {activeTab === 'profile' && <ClientProfileSection profile={profile} onSaved={setProfile} />}
    </div>
  );
}
