import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { pmApi } from '../../api/services';
import { useOrg } from '../../context/OrgContext';
import { extractErrorMessage } from '../../api/axiosClient';
import { EmptyState, LoadingSpinner } from '../../components/UiBits';
import ProfileAccountSettings from '../../components/profile/ProfileAccountSettings';
import PmOverviewSection from './PmOverviewSection';
import { PmProjectsSection, PmRequestsSection } from './PmProjectsRequestsSections';
import { PmDeliverablesSection, PmMilestonesSection, PmTasksSection, PmTeamSection } from './PmExecutionSections';
import { PmCalendarSection, PmReportsSection } from './PmCalendarReportsSections';

const TABS = [
  { key: 'dashboard', label: 'Overview', icon: 'bi-speedometer2' },
  { key: 'projects', label: 'Projects', icon: 'bi-kanban' },
  { key: 'requests', label: 'Project Requests', icon: 'bi-envelope-paper' },
  { key: 'team', label: 'My Team', icon: 'bi-people' },
  { key: 'tasks', label: 'Tasks & Reviews', icon: 'bi-list-check' },
  { key: 'milestones', label: 'Milestones', icon: 'bi-flag' },
  { key: 'deliverables', label: 'Deliverables', icon: 'bi-box-seam' },
  { key: 'calendar', label: 'Calendar', icon: 'bi-calendar3' },
  { key: 'reports', label: 'Reports', icon: 'bi-graph-up' },
  { key: 'profile', label: 'Profile & Settings', icon: 'bi-person-badge' },
];

export default function ProjectManagerDashboardPage() {
  const { section } = useParams();
  const navigate = useNavigate();
  const { activeOrgId } = useOrg();

  const activeTab = section && TABS.some((t) => t.key === section) ? section : 'dashboard';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [summary, setSummary] = useState(null);
  const [projects, setProjects] = useState([]);
  const [sentRequests, setSentRequests] = useState([]);
  const [receivedRequests, setReceivedRequests] = useState([]);
  const [team, setTeam] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [calendarItems, setCalendarItems] = useState([]);
  const [reports, setReports] = useState(null);
  const [partnerOrgs, setPartnerOrgs] = useState([]);
  const [clients, setClients] = useState([]);

  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [milestones, setMilestones] = useState([]);
  const [deliverables, setDeliverables] = useState([]);

  const loadAll = useCallback(async () => {
    if (!activeOrgId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [dash, projList, sent, rec, teamList, taskList, cal, rep, orgs, cls] = await Promise.all([
        pmApi.dashboard(activeOrgId),
        pmApi.projects(activeOrgId),
        pmApi.sentRequests(activeOrgId),
        pmApi.receivedRequests(activeOrgId),
        pmApi.team(activeOrgId),
        pmApi.tasks(activeOrgId),
        pmApi.calendar(activeOrgId),
        pmApi.reports(activeOrgId),
        pmApi.partnerOrgs(activeOrgId),
        pmApi.approvedClients(activeOrgId),
      ]);
      setSummary(dash);
      setProjects(projList || []);
      setSentRequests(sent || []);
      setReceivedRequests(rec || []);
      setTeam(teamList || []);
      setTasks(taskList || []);
      setCalendarItems(cal || []);
      setReports(rep);
      setPartnerOrgs(orgs || []);
      setClients(cls || []);
      setSelectedProjectId((prev) =>
        prev && (projList || []).some((p) => p.id === prev) ? prev : projList?.[0]?.id || ''
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load Project Manager Dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId]);

  const loadProjectArtifacts = useCallback(async () => {
    if (!selectedProjectId) {
      setMilestones([]);
      setDeliverables([]);
      return;
    }
    try {
      const [ms, dlv] = await Promise.all([
        pmApi.milestones(selectedProjectId),
        pmApi.deliverables(selectedProjectId),
      ]);
      setMilestones(ms || []);
      setDeliverables(dlv || []);
    } catch {
      setMilestones([]);
      setDeliverables([]);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    loadProjectArtifacts();
  }, [loadProjectArtifacts]);

  const runAction = async (fn, successMsg) => {
    setError('');
    setNotice('');
    try {
      await fn();
      if (successMsg) setNotice(successMsg);
      await loadAll();
      await loadProjectArtifacts();
      return true;
    } catch (err) {
      setError(extractErrorMessage(err));
      return false;
    }
  };

  if (!activeOrgId) {
    return (
      <EmptyState
        icon="bi-kanban"
        title="No organization selected"
        description="Select an organization workspace to open the Project Manager Dashboard."
      />
    );
  }

  if (loading) return <LoadingSpinner label="Loading Project Manager workspace..." />;

  const activeLabel = TABS.find((t) => t.key === activeTab)?.label || 'Overview';

  return (
    <div>
      <div className="pf-dash-hero mb-3">
        <div>
          <div className="pf-breadcrumb">
            <span className="pf-breadcrumb-root">Project Manager</span>
            <span>/</span>
            <span>{activeLabel}</span>
          </div>
          <h1 className="pf-dash-title">
            {activeTab === 'dashboard' ? 'Project Manager Dashboard' : activeLabel}
          </h1>
        </div>
        <div className="d-flex align-items-center gap-2">
          <Link to="/chat" className="btn pf-btn-ghost btn-sm px-3">
            <i className="bi bi-chat-dots me-1" /> Collaboration
          </Link>
          <button type="button" className="pf-icon-action" onClick={loadAll} aria-label="Refresh" title="Refresh">
            <i className="bi bi-arrow-clockwise" />
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger py-2 small rounded-3">{error}</div>}
      {notice && <div className="alert alert-success py-2 small rounded-3">{notice}</div>}

      <div className="pf-section-tabs mb-3" role="tablist" aria-label="Project manager sections">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={activeTab === t.key}
            className={`pf-section-tab ${activeTab === t.key ? 'active' : ''}`}
            onClick={() => navigate(`/project-manager/${t.key}`)}
          >
            <i className={`bi ${t.icon}`} />
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'dashboard' && summary && (
        <PmOverviewSection summary={summary} onNavigate={(key) => navigate(`/project-manager/${key}`)} />
      )}
      {activeTab === 'projects' && (
        <PmProjectsSection
          projects={projects}
          partnerOrgs={partnerOrgs}
          clients={clients}
          onCreate={(payload) => runAction(() => pmApi.createProject(activeOrgId, payload), 'Project created.')}
          onUpdate={(id, payload) => runAction(() => pmApi.updateProject(id, payload), 'Project updated.')}
        />
      )}
      {activeTab === 'requests' && (
        <PmRequestsSection
          sentRequests={sentRequests}
          receivedRequests={receivedRequests}
          partnerOrgs={partnerOrgs}
          clients={clients}
          onSend={(payload) => runAction(() => pmApi.sendRequest(activeOrgId, payload), 'Project proposal sent.')}
          onAccept={(id, note) => runAction(() => pmApi.acceptRequest(id, note), 'Request accepted and project workspace created.')}
          onReject={(id, note) => runAction(() => pmApi.rejectRequest(id, note), 'Request rejected.')}
          onRequestChanges={(id, note) => runAction(() => pmApi.requestChanges(id, note), 'Change request sent.')}
        />
      )}
      {activeTab === 'team' && (
        <PmTeamSection
          team={team}
          projects={projects}
          onAssignMember={(pid, payload) => runAction(() => pmApi.addMember(pid, payload), 'Employee assigned to project.')}
          onRemoveMember={(pid, uid) => runAction(() => pmApi.removeMember(pid, uid), 'Member removed from project.')}
        />
      )}
      {activeTab === 'tasks' && (
        <PmTasksSection
          tasks={tasks}
          projects={projects}
          team={team}
          onCreateTask={(payload) => runAction(() => pmApi.createTask(payload), 'Task created and assigned.')}
          onReviewTask={(id, payload) => runAction(() => pmApi.reviewTask(id, payload), 'Task review recorded.')}
        />
      )}
      {activeTab === 'milestones' && (
        <PmMilestonesSection
          projects={projects}
          selectedProjectId={selectedProjectId}
          onSelectProject={setSelectedProjectId}
          milestones={milestones}
          team={team}
          onCreateMilestone={(pid, payload) => runAction(() => pmApi.createMilestone(pid, payload), 'Milestone created.')}
          onUpdateStatus={(id, status) => runAction(() => pmApi.updateMilestone(id, { status }), 'Milestone updated.')}
        />
      )}
      {activeTab === 'deliverables' && (
        <PmDeliverablesSection
          projects={projects}
          selectedProjectId={selectedProjectId}
          onSelectProject={setSelectedProjectId}
          deliverables={deliverables}
          onCreateDeliverable={(pid, payload) => runAction(() => pmApi.createDeliverable(pid, payload), 'Deliverable created.')}
          onSubmitDeliverable={(id, note) => runAction(() => pmApi.submitDeliverable(id, note), 'Deliverable submitted for review.')}
          onReviewDeliverable={(id, payload) => runAction(() => pmApi.reviewDeliverable(id, payload), 'Deliverable review saved.')}
        />
      )}
      {activeTab === 'calendar' && <PmCalendarSection items={calendarItems} />}
      {activeTab === 'reports' && <PmReportsSection reports={reports} />}
      {activeTab === 'profile' && <ProfileAccountSettings embedded />}
    </div>
  );
}
