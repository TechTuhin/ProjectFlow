import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { employeeApi } from '../../api/services';
import { useOrg } from '../../context/OrgContext';
import { extractErrorMessage } from '../../api/axiosClient';
import { LoadingSpinner } from '../../components/UiBits';
import ProfileAccountSettings from '../../components/profile/ProfileAccountSettings';
import EmployeeOverviewSection from './EmployeeOverviewSection';
import EmployeeOrganizationsSection from './EmployeeOrganizationsSection';
import { MyProjectsSection, MyTasksSection } from './EmployeeProjectsTasksSections';
import {
  FilesDocumentsSection,
  MyDeadlinesSection,
  MyPerformanceSection,
  TaskCalendarSection,
} from './EmployeeWorkspaceSections';

const TABS = [
  { key: 'dashboard', label: 'Overview', icon: 'bi-speedometer2' },
  { key: 'organizations', label: 'Organizations', icon: 'bi-buildings' },
  { key: 'projects', label: 'My Projects', icon: 'bi-folder2-open' },
  { key: 'tasks', label: 'My Tasks', icon: 'bi-list-task' },
  { key: 'calendar', label: 'Task Calendar', icon: 'bi-calendar3' },
  { key: 'deadlines', label: 'My Deadlines', icon: 'bi-clock-history' },
  { key: 'files', label: 'Files & Documents', icon: 'bi-paperclip' },
  { key: 'performance', label: 'My Performance', icon: 'bi-graph-up-arrow' },
  { key: 'profile', label: 'Profile & Settings', icon: 'bi-person-badge' },
];

export default function EmployeeDashboardPage() {
  const { section } = useParams();
  const navigate = useNavigate();
  const { activeOrgId } = useOrg();

  const activeTab = section && TABS.some((t) => t.key === section) ? section : 'dashboard';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState(null);
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [calendarItems, setCalendarItems] = useState([]);
  const [files, setFiles] = useState([]);
  const [performance, setPerformance] = useState(null);
  const [profile, setProfile] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [joinRequests, setJoinRequests] = useState([]);

  const [selectedProject, setSelectedProject] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const orgParam = activeOrgId || undefined;
      const [dash, projList, taskList, calList, fileList, perf, prof, orgList, reqList] = await Promise.all([
        employeeApi.dashboard(orgParam),
        employeeApi.projects(orgParam ? { organizationId: orgParam } : {}),
        employeeApi.tasks(orgParam ? { organizationId: orgParam } : {}),
        employeeApi.calendar(orgParam ? { organizationId: orgParam } : {}),
        employeeApi.files(orgParam ? { organizationId: orgParam } : {}),
        employeeApi.performance(orgParam),
        employeeApi.profile(),
        employeeApi.organizations ? employeeApi.organizations().catch(() => []) : Promise.resolve([]),
        employeeApi.joinRequests ? employeeApi.joinRequests().catch(() => []) : Promise.resolve([]),
      ]);
      setSummary(dash);
      setProjects(projList || []);
      setTasks(taskList || []);
      setCalendarItems(calList || []);
      setFiles(fileList || []);
      setPerformance(perf);
      setProfile(prof);
      setOrganizations(orgList || []);
      setJoinRequests(reqList || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load Employee Dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const navigateTab = (key) => {
    setSelectedProject(null);
    setSelectedTask(null);
    navigate(`/employee/${key}`);
  };

  const openProjectDetail = async (projectId) => {
    try {
      const detail = await employeeApi.projectDetail(projectId);
      setSelectedProject(detail);
      navigate('/employee/projects');
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const openTaskDetail = async (taskId) => {
    try {
      const detail = await employeeApi.taskDetail(taskId);
      setSelectedTask(detail);
      navigate('/employee/tasks');
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleTaskUpdated = async (taskId) => {
    await loadAll();
    if (taskId) {
      try {
        const refreshed = await employeeApi.taskDetail(taskId);
        setSelectedTask(refreshed);
      } catch {
        setSelectedTask(null);
      }
    }
  };

  if (loading) return <LoadingSpinner label="Loading employee workspace..." />;

  const activeLabel = TABS.find((t) => t.key === activeTab)?.label || 'Overview';

  return (
    <div>
      {/* Breadcrumb & Header */}
      <div className="pf-dash-hero mb-3">
        <div>
          <div className="pf-breadcrumb">
            <span className="pf-breadcrumb-root">Employee Dashboard</span>
            <span>/</span>
            <span>{activeLabel}</span>
          </div>
          <h1 className="pf-dash-title">
            {activeTab === 'dashboard' ? 'My Workspace' : activeLabel}
          </h1>
        </div>
        <div className="d-flex align-items-center gap-2">
          <Link to="/chat" className="btn pf-btn-ghost btn-sm px-3">
            <i className="bi bi-chat-dots me-1" /> Collaboration
          </Link>
          <button
            type="button"
            className="pf-icon-action"
            onClick={loadAll}
            title="Refresh workspace"
            aria-label="Refresh workspace"
          >
            <i className="bi bi-arrow-clockwise" />
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger py-2 small rounded-3">{error}</div>}

      {/* Section Tabs */}
      <div className="pf-section-tabs mb-3" role="tablist" aria-label="Employee dashboard sections">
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

      {activeTab === 'dashboard' && !activeOrgId && (
        <div
          className="pf-card p-3 mb-3 d-flex flex-wrap justify-content-between align-items-center gap-2"
          style={{ borderLeft: '3px solid var(--pf-gold)' }}
        >
          <div>
            <div className="fw-bold small">Join an Organization to Get Started</div>
            <div className="small" style={{ color: 'var(--pf-text-muted)' }}>
              You are not currently a member of any organization. Browse all active organizations and request a role (Employee, Project Manager, or Team Member).
            </div>
          </div>
          <button type="button" className="btn pf-btn-primary btn-sm" onClick={() => navigateTab('organizations')}>
            <i className="bi bi-buildings me-1" /> Browse Organizations
          </button>
        </div>
      )}

      {activeTab === 'dashboard' && summary && (
        <EmployeeOverviewSection
          summary={summary}
          onNavigate={navigateTab}
          onOpenTask={openTaskDetail}
          onOpenProject={openProjectDetail}
        />
      )}
      {activeTab === 'organizations' && (
        <EmployeeOrganizationsSection
          organizations={organizations}
          joinRequests={joinRequests}
          onRefresh={loadAll}
        />
      )}
      {activeTab === 'projects' && (
        <MyProjectsSection
          projects={projects}
          selectedProject={selectedProject}
          onSelectProject={openProjectDetail}
          onCloseDetail={() => setSelectedProject(null)}
          onOpenTask={openTaskDetail}
        />
      )}
      {activeTab === 'tasks' && (
        <MyTasksSection
          tasks={tasks}
          projects={projects}
          selectedTask={selectedTask}
          onSelectTask={openTaskDetail}
          onCloseTask={() => setSelectedTask(null)}
          onTaskUpdated={handleTaskUpdated}
        />
      )}
      {activeTab === 'calendar' && (
        <TaskCalendarSection calendarItems={calendarItems} onOpenTask={openTaskDetail} />
      )}
      {activeTab === 'deadlines' && (
        <MyDeadlinesSection tasks={tasks} onOpenTask={openTaskDetail} />
      )}
      {activeTab === 'files' && (
        <FilesDocumentsSection files={files} tasks={tasks} onRefresh={loadAll} />
      )}
      {activeTab === 'performance' && (
        <MyPerformanceSection performance={performance} />
      )}
      {activeTab === 'profile' && (
        <ProfileAccountSettings embedded onProfileUpdated={(updated) => setProfile(updated)} />
      )}
    </div>
  );
}
