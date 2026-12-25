import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { motion } from 'framer-motion';
import { useOrg } from '../context/OrgContext';
import { useAuth } from '../context/AuthContext';
import { dashboardApi, orgApi, projectApi, taskApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosClient';
import { AvatarStack, EmptyState, LoadingSpinner, PriorityBadge, StatusBadge } from '../components/UiBits';
import { formatDate, formatDateTime, formatFileSize } from '../utils/formatters';

const KANBAN_COLS = [
  { key: 'TODO', label: 'To do' },
  { key: 'IN_PROGRESS', label: 'In Progress' },
  { key: 'IN_REVIEW', label: 'Need Review' },
  { key: 'DONE', label: 'Done' },
];

export default function DashboardPage() {
  const { user } = useAuth();
  const { activeOrgId, organizations, reloadOrganizations, selectOrg } = useOrg();

  const [summary, setSummary] = useState(null);
  const [projects, setProjects] = useState([]);
  const [members, setMembers] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [projectTasks, setProjectTasks] = useState([]);
  const [projectDetail, setProjectDetail] = useState(null);
  const [projectHistory, setProjectHistory] = useState([]);
  const [myTasks, setMyTasks] = useState([]);

  const [activeTab, setActiveTab] = useState('tasks');
  const [viewMode, setViewMode] = useState('board');
  const [selectedDateKey, setSelectedDateKey] = useState(() => new Date().toISOString().slice(0, 10));
  const [draggedId, setDraggedId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [newOrgName, setNewOrgName] = useState('');
  const [creatingOrg, setCreatingOrg] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!activeOrgId) return;
    setLoading(true);
    setError('');
    try {
      const [dash, projPage, memList, assigned] = await Promise.all([
        dashboardApi.user(activeOrgId),
        projectApi.list(activeOrgId, { size: 20, archived: false }),
        orgApi.members(activeOrgId),
        taskApi.myTasks(),
      ]);
      const projList = projPage?.content || [];
      setSummary(dash);
      setProjects(projList);
      setMembers(memList || []);
      setMyTasks(assigned || []);
      setSelectedProjectId((prev) =>
        prev && projList.some((p) => p.id === prev) ? prev : projList[0]?.id || ''
      );
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId]);

  const loadSelectedProject = useCallback(async () => {
    if (!selectedProjectId) {
      setProjectDetail(null);
      setProjectTasks([]);
      setProjectHistory([]);
      return;
    }
    try {
      const [detail, tasks, hist] = await Promise.all([
        projectApi.get(selectedProjectId),
        taskApi.listByProject(selectedProjectId),
        projectApi.history(selectedProjectId),
      ]);
      setProjectDetail(detail);
      setProjectTasks(tasks || []);
      setProjectHistory(hist || []);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }, [selectedProjectId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    loadSelectedProject();
  }, [loadSelectedProject]);

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    setCreatingOrg(true);
    try {
      const created = await orgApi.create({ name: newOrgName.trim() });
      setNewOrgName('');
      await reloadOrganizations();
      selectOrg(created.id);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setCreatingOrg(false);
    }
  };

  const handleDropTask = async (targetStatus) => {
    setDragOverCol(null);
    if (!draggedId) return;
    const task = projectTasks.find((t) => t.id === draggedId);
    setDraggedId(null);
    if (!task || task.status === targetStatus) return;

    const targetPos = projectTasks.filter((t) => t.status === targetStatus).length;
    setProjectTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: targetStatus, position: targetPos } : t))
    );
    try {
      await taskApi.move(task.id, { status: targetStatus, position: targetPos });
      loadSelectedProject();
      dashboardApi.user(activeOrgId).then(setSummary).catch(() => {});
    } catch (err) {
      setError(extractErrorMessage(err));
      loadSelectedProject();
    }
  };

  // Compute week strip dates around today
  const weekDays = useMemo(() => {
    const today = new Date();
    const start = new Date(today);
    start.setDate(today.getDate() - 3);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return {
        key: d.toISOString().slice(0, 10),
        dayName: d.toLocaleDateString(undefined, { weekday: 'short' }),
        dayNum: d.getDate(),
        isToday: d.toDateString() === today.toDateString(),
      };
    });
  }, []);

  const totalTasks = (summary?.pendingTasks || 0) + (summary?.completedTasks || 0);
  const targetPercent = projects.length
    ? Math.round(projects.reduce((acc, p) => acc + (p.progressPercent || 0), 0) / projects.length)
    : 0;

  const upcomingDeadlines = useMemo(() => {
    const combined = [...myTasks, ...projectTasks];
    const seen = new Set();
    return combined
      .filter((t) => {
        if (!t.dueDate || t.status === 'DONE' || seen.has(t.id)) return false;
        seen.add(t.id);
        return true;
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [myTasks, projectTasks]);

  const monthLabel = new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const chartData = summary?.tasksByStatus || [];
  const memberNames = (projectDetail?.members?.length ? projectDetail.members : members).map((m) => m.fullName);

  const PERF_COLORS = ['#0f1012', '#c99a2e', '#4d4a44', '#e0b84f', '#8e897f'];
  const statusTotal = chartData.reduce((sum, item) => sum + (item.value || 0), 0);
  const perfBreakdown = chartData.map((item, idx) => {
    const val = item.value || 0;
    return {
      name: String(item.name || '')
        .toLowerCase()
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase()),
      value: val,
      pct: statusTotal > 0 ? Math.round((val / statusTotal) * 100) : 0,
      color: PERF_COLORS[idx % PERF_COLORS.length],
    };
  });

  // Collect attachments across project tasks for Files tab
  const allProjectFiles = useMemo(() => {
    const list = [];
    projectTasks.forEach((t) => {
      (t.attachments || []).forEach((a) => list.push({ ...a, taskTitle: t.title, taskId: t.id }));
    });
    return list;
  }, [projectTasks]);

  if (!activeOrgId && organizations.length === 0) {
    return (
      <div className="py-5 mx-auto" style={{ maxWidth: 540 }}>
        <EmptyState
          icon="bi-building-add"
          title={`Welcome, ${user?.fullName || 'there'}!`}
          description="Create your first organization workspace to unlock your projects, Kanban board, calendar, and analytics."
          action={
            <form onSubmit={handleCreateOrg} className="d-flex gap-2 justify-content-center mt-2">
              <input
                type="text"
                className="form-control"
                style={{ maxWidth: 260 }}
                placeholder="e.g. Acme Studio"
                value={newOrgName}
                onChange={(e) => setNewOrgName(e.target.value)}
                required
              />
              <button type="submit" className="btn pf-btn-primary" disabled={creatingOrg}>
                {creatingOrg ? 'Creating...' : 'Create Workspace'}
              </button>
            </form>
          }
        />
      </div>
    );
  }

  if (loading) return <LoadingSpinner label="Loading workspace..." />;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      {/* Breadcrumb & Page Header (Dashbyte style) */}
      <div className="pf-dash-hero mb-3">
        <div>
          <div className="pf-breadcrumb">
            <span className="pf-breadcrumb-root">Dashboard</span>
            <span>/</span>
            <span>Workspace Overview</span>
          </div>
          <h1 className="pf-dash-title">Welcome to Dashboard</h1>
        </div>
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="pf-icon-action"
            onClick={loadWorkspace}
            title="Refresh dashboard"
            aria-label="Refresh dashboard"
          >
            <i className="bi bi-arrow-clockwise" />
          </button>
          <Link to="/projects" className="btn pf-btn-primary btn-sm px-3">
            <i className="bi bi-plus-lg me-1" /> Projects
          </Link>
        </div>
      </div>

      {/* Top 3 Crisp KPI Cards (matching reference top row) */}
      <div className="row g-3 mb-3">
        <div className="col-md-4">
          <div className="pf-kpi-card h-100 d-flex justify-content-between align-items-center gap-3">
            <div>
              <div className="pf-kpi-value">{totalTasks}</div>
              <div className="pf-kpi-label">Total Tasks</div>
              <div className="pf-kpi-hint">Across active projects in this organization.</div>
            </div>
            <div className="pf-kpi-icon pf-kpi-icon-gold">
              <i className="bi bi-check2-square" style={{ fontSize: '1.05rem' }} />
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="pf-kpi-card h-100 d-flex justify-content-between align-items-center gap-3">
            <div>
              <div className="pf-kpi-value">{summary?.completedTasks || 0}</div>
              <div className="pf-kpi-label">Completed Tasks</div>
              <div className="pf-kpi-hint">Delivered work marked done by your team.</div>
            </div>
            <div className="pf-kpi-icon pf-kpi-icon-dark">
              <i className="bi bi-bar-chart-line" style={{ fontSize: '1.05rem' }} />
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="pf-kpi-card h-100 d-flex justify-content-between align-items-center gap-3">
            <div>
              <div className="pf-kpi-value">{summary?.totalUsers ?? members.length}</div>
              <div className="pf-kpi-label">Active Members</div>
              <div className="pf-kpi-hint">{upcomingDeadlines.length} upcoming deadline{upcomingDeadlines.length === 1 ? '' : 's'} scheduled.</div>
            </div>
            <div className="pf-kpi-icon pf-kpi-icon-soft-gold">
              <i className="bi bi-people" style={{ fontSize: '1.05rem' }} />
            </div>
          </div>
        </div>
      </div>

      {/* Main 8/4 Analytics Row (Bar Chart + Segmented Performance Card) */}
      <div className="row g-3 mb-3">
        <div className="col-xl-8">
          <div className="pf-card p-3 p-md-4 h-100 d-flex flex-column">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Tasks by Status</h6>
              <span className="pf-pill-muted">{projects.length} active project{projects.length === 1 ? '' : 's'}</span>
            </div>
            <div style={{ width: '100%', height: 245 }}>
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 10, left: -20, bottom: 0 }} barSize={30}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--pf-border)" />
                    <XAxis
                      dataKey="name"
                      tickFormatter={(v) =>
                        String(v || '')
                          .toLowerCase()
                          .replace(/_/g, ' ')
                          .replace(/\b\w/g, (c) => c.toUpperCase())
                      }
                      tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: 'var(--pf-primary-soft)' }}
                      contentStyle={{
                        borderRadius: 10,
                        border: '1px solid var(--pf-border)',
                        background: 'var(--pf-surface)',
                        color: 'var(--pf-text)',
                        boxShadow: 'var(--pf-shadow)',
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                      {chartData.map((_, idx) => (
                        <Cell key={idx} fill={['#0f1012', '#c99a2e', '#4d4a44', '#e0b84f'][idx % 4]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-100 d-flex align-items-center justify-content-center small" style={{ color: 'var(--pf-text-muted)' }}>
                  No task metrics yet
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Segmented Performance Card (exact dashbyte style with real data) */}
        <div className="col-xl-4">
          <div className="pf-card p-3 p-md-4 h-100 d-flex flex-column">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h6 className="fw-bold mb-0">Delivery Performance</h6>
              <Link to="/projects" className="text-decoration-none fw-medium" style={{ color: 'var(--pf-primary)', fontSize: '0.74rem' }}>
                View all
              </Link>
            </div>
            <div className="d-flex align-items-baseline gap-2 mb-1">
              <span className="pf-kpi-value" style={{ fontSize: '1.62rem' }}>{targetPercent}%</span>
              <span className="fw-semibold" style={{ color: 'var(--pf-gold-text)', fontSize: '0.72rem' }}>
                avg progress
              </span>
            </div>
            <div className="mb-3" style={{ color: 'var(--pf-text-muted)', fontSize: '0.72rem' }}>
              Task Status Distribution
            </div>

            <div className="pf-perf-bar mb-3">
              {perfBreakdown.length > 0 ? (
                perfBreakdown.map((seg) => (
                  <div
                    key={seg.name}
                    className="pf-perf-seg"
                    style={{ width: `${Math.max(seg.pct, seg.value > 0 ? 4 : 0)}%`, background: seg.color }}
                    title={`${seg.name}: ${seg.value}`}
                  />
                ))
              ) : (
                <div className="pf-perf-seg" style={{ width: '100%', background: 'var(--pf-border)' }} />
              )}
            </div>

            <div className="d-flex flex-column gap-1 flex-grow-1">
              {perfBreakdown.length === 0 ? (
                <div className="text-center py-3" style={{ color: 'var(--pf-text-muted)', fontSize: '0.75rem' }}>
                  No tasks tracked yet.
                </div>
              ) : (
                perfBreakdown.map((item) => (
                  <div key={item.name} className="d-flex align-items-center justify-content-between py-2 border-bottom" style={{ borderColor: 'var(--pf-border)' }}>
                    <div className="d-flex align-items-center gap-2 fw-medium" style={{ fontSize: '0.75rem' }}>
                      <span className="pf-perf-dot" style={{ borderColor: item.color }} />
                      <span>{item.name}</span>
                    </div>
                    <div className="d-flex align-items-center gap-3 pf-tabular" style={{ fontSize: '0.75rem' }}>
                      <span className="fw-bold">{item.value}</span>
                      <span style={{ color: 'var(--pf-text-muted)', minWidth: 30, textAlign: 'right', fontSize: '0.72rem' }}>{item.pct}%</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Calendar Week Strip & Upcoming Deadlines */}
      <div className="row g-3 mb-3">
        <div className="col-12">
          <div className="pf-card p-3 p-md-4">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">{monthLabel} · Upcoming Deadlines</h6>
              <Link to="/projects" className="text-decoration-none fw-medium" style={{ color: 'var(--pf-primary)', fontSize: '0.74rem' }}>
                View all projects
              </Link>
            </div>
            <div className="row g-3 align-items-center">
              <div className="col-lg-6">
                <div className="pf-week-strip">
                  {weekDays.map((day) => {
                    const isSelected = selectedDateKey === day.key;
                    const hasDue = upcomingDeadlines.some((t) => t.dueDate === day.key);
                    return (
                      <div
                        key={day.key}
                        className={`pf-day-cell ${isSelected ? 'active' : ''}`}
                        onClick={() => setSelectedDateKey(day.key)}
                      >
                        <div style={{ fontSize: '0.68rem', opacity: 0.72 }}>{day.dayName}</div>
                        <div className="fw-bold small mt-1">{day.dayNum}</div>
                        <div
                          className="mx-auto mt-1 rounded-circle"
                          style={{
                            width: 5,
                            height: 5,
                            background: hasDue ? (isSelected ? '#ffffff' : 'var(--pf-primary)') : 'transparent',
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="col-lg-6">
                {upcomingDeadlines.length === 0 ? (
                  <div className="small text-center py-2" style={{ color: 'var(--pf-text-muted)' }}>
                    No upcoming task deadlines scheduled.
                  </div>
                ) : (
                  <div className="d-flex flex-column gap-2">
                    {upcomingDeadlines.slice(0, 3).map((t) => (
                      <Link
                        key={t.id}
                        to={`/tasks/${t.id}`}
                        className="d-flex justify-content-between align-items-center px-3 py-2 rounded-3 text-decoration-none"
                        style={{
                          background: 'var(--pf-surface-muted)',
                          border: '1px solid var(--pf-border)',
                          color: 'var(--pf-text)',
                        }}
                      >
                        <div className="text-truncate me-2">
                          <div className="small fw-semibold text-truncate">{t.title}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--pf-text-muted)' }}>
                            Due {formatDate(t.dueDate)}
                          </div>
                        </div>
                        <PriorityBadge value={t.priority} />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Lower Active Project Workspace Card */}
      {projects.length === 0 ? (
        <EmptyState
          icon="bi-kanban"
          title="No projects in this workspace yet"
          description="Create your first project to view the Kanban board, Timeline, Calendar, List view, Files, and Activity."
          action={
            <Link to="/projects" className="btn pf-btn-primary btn-sm px-4">
              + Add Project
            </Link>
          }
        />
      ) : (
        <div className="pf-card p-4">
          {/* Project Header */}
          <div className="d-flex justify-content-between align-items-start flex-wrap gap-3 mb-3">
            <div>
              <div className="d-flex align-items-center gap-2 mb-1">
                <span className="pf-pill-muted">Shared · {projects.length} projects</span>
                {projectDetail?.status && <StatusBadge value={projectDetail.status} />}
              </div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <select
                  aria-label="Select active project"
                  className="form-select border-0 p-0 fw-bold fs-4 bg-transparent"
                  style={{ width: 'auto', boxShadow: 'none', color: 'var(--pf-text)', cursor: 'pointer' }}
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="small mt-1" style={{ color: 'var(--pf-text-muted)' }}>
                Last updated {formatDateTime(projectDetail?.updatedAt)} · Progress{' '}
                <strong style={{ color: 'var(--pf-text)' }}>{projectDetail?.progressPercent ?? 0}%</strong>
              </div>
            </div>

            <div className="d-flex align-items-center gap-3 flex-wrap">
              <AvatarStack names={memberNames} />
              <Link to={`/projects/${selectedProjectId}/board`} className="btn pf-btn-primary btn-sm px-3 py-2">
                + Add / Manage Tasks
              </Link>
            </div>
          </div>

          {/* Tabs + Board/List Toggle */}
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
            <div className="pf-tabs border-bottom-0">
              {[
                { key: 'overview', icon: 'bi-grid', label: 'Overview' },
                { key: 'tasks', icon: 'bi-kanban', label: 'Tasks' },
                { key: 'timeline', icon: 'bi-bar-chart-steps', label: 'Timeline' },
                { key: 'calendar', icon: 'bi-calendar3', label: 'Calendar' },
                { key: 'files', icon: 'bi-paperclip', label: 'Files' },
                { key: 'activity', icon: 'bi-clock-history', label: 'Activity' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`pf-tab-btn ${activeTab === tab.key ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.key)}
                >
                  <i className={`bi ${tab.icon}`} />
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'tasks' && (
              <div className="d-flex gap-1 p-1 rounded-pill" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                <button
                  type="button"
                  className={`btn btn-sm rounded-pill px-3 py-1 ${viewMode === 'board' ? 'pf-btn-primary' : 'border-0'}`}
                  onClick={() => setViewMode('board')}
                >
                  <i className="bi bi-columns-gap me-1" /> Board
                </button>
                <button
                  type="button"
                  className={`btn btn-sm rounded-pill px-3 py-1 ${viewMode === 'list' ? 'pf-btn-primary' : 'border-0'}`}
                  onClick={() => setViewMode('list')}
                >
                  <i className="bi bi-list-ul me-1" /> List
                </button>
              </div>
            )}
          </div>

          <hr className="mt-0 mb-3" style={{ borderColor: 'var(--pf-border)' }} />

          {/* Tab Content */}
          {activeTab === 'overview' && (
            <div className="row g-3">
              <div className="col-lg-8">
                <p className="small mb-3" style={{ color: 'var(--pf-text-muted)' }}>
                  {projectDetail?.description || 'No description added yet.'}
                </p>
                <div className="mb-2 d-flex justify-content-between small">
                  <span style={{ color: 'var(--pf-text-muted)' }}>Completion progress</span>
                  <span className="fw-bold">{projectDetail?.progressPercent ?? 0}%</span>
                </div>
                <div className="progress" style={{ height: 10 }}>
                  <div className="progress-bar" style={{ width: `${projectDetail?.progressPercent ?? 0}%` }} />
                </div>
              </div>
              <div className="col-lg-4">
                <div className="p-3 rounded-3 small" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                  <div className="d-flex justify-content-between py-1">
                    <span style={{ color: 'var(--pf-text-muted)' }}>Code</span>
                    <strong>{projectDetail?.code}</strong>
                  </div>
                  <div className="d-flex justify-content-between py-1">
                    <span style={{ color: 'var(--pf-text-muted)' }}>Priority</span>
                    <PriorityBadge value={projectDetail?.priority} />
                  </div>
                  <div className="d-flex justify-content-between py-1">
                    <span style={{ color: 'var(--pf-text-muted)' }}>Deadline</span>
                    <strong>{formatDate(projectDetail?.deadline)}</strong>
                  </div>
                  <div className="d-flex justify-content-between py-1">
                    <span style={{ color: 'var(--pf-text-muted)' }}>Tasks</span>
                    <strong>{projectTasks.length}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'tasks' && viewMode === 'board' && (
            <div className="pf-kanban-grid">
              {KANBAN_COLS.map((col) => {
                const colTasks = projectTasks
                  .filter((t) => t.status === col.key)
                  .sort((a, b) => a.position - b.position);
                return (
                  <div
                    key={col.key}
                    className={`pf-kanban-col ${dragOverCol === col.key ? 'drag-over' : ''}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverCol(col.key);
                    }}
                    onDragLeave={() => setDragOverCol(null)}
                    onDrop={() => handleDropTask(col.key)}
                  >
                    <div className="d-flex justify-content-between align-items-center px-1 mb-1">
                      <span className="fw-semibold small d-flex align-items-center gap-2">
                        <span
                          className="rounded-circle d-inline-block"
                          style={{
                            width: 7,
                            height: 7,
                            background: col.key === 'IN_PROGRESS' ? '#c99a2e' : col.key === 'IN_REVIEW' ? '#6b675e' : col.key === 'DONE' ? '#0f1012' : '#b8b3a8',
                          }}
                        />
                        {col.label}
                      </span>
                      <span className="pf-pill-muted">{colTasks.length}</span>
                    </div>

                    {colTasks.length === 0 ? (
                      <div className="small text-center py-4" style={{ color: 'var(--pf-text-muted)' }}>
                        Drop task here
                      </div>
                    ) : (
                      colTasks.map((task) => (
                        <div
                          key={task.id}
                          className="pf-task-card"
                          draggable
                          onDragStart={() => setDraggedId(task.id)}
                          onDragEnd={() => setDraggedId(null)}
                        >
                          <div className="d-flex justify-content-between align-items-center gap-1 mb-2">
                            <PriorityBadge value={task.priority} />
                            {task.dueDate && (
                              <span style={{ fontSize: '0.72rem', color: 'var(--pf-text-muted)' }}>
                                {formatDate(task.dueDate)}
                              </span>
                            )}
                          </div>
                          <Link
                            to={`/tasks/${task.id}`}
                            className="fw-semibold small text-decoration-none d-block mb-3"
                            style={{ color: 'var(--pf-text)' }}
                          >
                            {task.title}
                          </Link>
                          <div className="d-flex justify-content-between align-items-center" style={{ fontSize: '0.74rem', color: 'var(--pf-text-muted)' }}>
                            <AvatarStack names={task.assigneeName ? [task.assigneeName] : []} max={1} />
                            <span>
                              <i className="bi bi-check2-square me-1" />
                              {task.completedSubtaskCount || 0}/{task.subtaskCount || 0}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'tasks' && viewMode === 'list' && (
            <div className="table-responsive">
              <table className="table table-hover align-middle small mb-0">
                <thead>
                  <tr style={{ color: 'var(--pf-text-muted)' }}>
                    <th>Task</th>
                    <th>Status</th>
                    <th>Priority</th>
                    <th>Assignee</th>
                    <th>Subtasks</th>
                    <th>Due Date</th>
                  </tr>
                </thead>
                <tbody>
                  {projectTasks.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <Link to={`/tasks/${t.id}`} className="fw-semibold text-decoration-none" style={{ color: 'var(--pf-text)' }}>
                          {t.title}
                        </Link>
                      </td>
                      <td><StatusBadge value={t.status} /></td>
                      <td><PriorityBadge value={t.priority} /></td>
                      <td>{t.assigneeName || '—'}</td>
                      <td>{t.completedSubtaskCount || 0}/{t.subtaskCount || 0}</td>
                      <td style={{ color: 'var(--pf-text-muted)' }}>{formatDate(t.dueDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'timeline' && (
            <div>
              {projectTasks.length === 0 ? (
                <div className="small text-center py-4" style={{ color: 'var(--pf-text-muted)' }}>
                  No tasks to plot on timeline yet.
                </div>
              ) : (
                projectTasks.map((t) => {
                  const pct =
                    t.status === 'DONE' ? 100 : t.status === 'IN_REVIEW' ? 78 : t.status === 'IN_PROGRESS' ? 48 : 18;
                  return (
                    <div key={t.id} className="pf-timeline-row">
                      <Link to={`/tasks/${t.id}`} className="small fw-medium text-truncate text-decoration-none" style={{ color: 'var(--pf-text)' }}>
                        {t.title}
                      </Link>
                      <div className="pf-timeline-track">
                        <div
                          className={`pf-timeline-bar ${t.status === 'IN_PROGRESS' || t.status === 'IN_REVIEW' ? 'accent' : ''}`}
                          style={{ left: 0, width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'calendar' && (
            <div className="table-responsive">
              <table className="table table-hover align-middle small mb-0">
                <thead>
                  <tr style={{ color: 'var(--pf-text-muted)' }}>
                    <th>Due Date</th>
                    <th>Task</th>
                    <th>Status</th>
                    <th>Assignee</th>
                  </tr>
                </thead>
                <tbody>
                  {projectTasks
                    .filter((t) => t.dueDate)
                    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
                    .map((t) => (
                      <tr key={t.id}>
                        <td className="fw-semibold">{formatDate(t.dueDate)}</td>
                        <td>
                          <Link to={`/tasks/${t.id}`} className="text-decoration-none" style={{ color: 'var(--pf-text)' }}>
                            {t.title}
                          </Link>
                        </td>
                        <td><StatusBadge value={t.status} /></td>
                        <td>{t.assigneeName || 'Unassigned'}</td>
                      </tr>
                    ))}
                  {projectTasks.filter((t) => t.dueDate).length === 0 && (
                    <tr>
                      <td colSpan={4} className="text-center py-4" style={{ color: 'var(--pf-text-muted)' }}>
                        No tasks with due dates in this project yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'files' && (
            <div>
              {allProjectFiles.length === 0 ? (
                <div className="text-center py-4 small" style={{ color: 'var(--pf-text-muted)' }}>
                  <i className="bi bi-paperclip fs-3 d-block mb-2" />
                  Open any task card to upload attachments stored via Local / AWS S3 storage.
                  <div className="mt-2">
                    <Link to={`/projects/${selectedProjectId}`} className="btn pf-btn-ghost btn-sm">
                      Open Project Details
                    </Link>
                  </div>
                </div>
              ) : (
                allProjectFiles.map((f) => (
                  <div key={f.id} className="d-flex justify-content-between align-items-center py-2 border-bottom small" style={{ borderColor: 'var(--pf-border)' }}>
                    <span>
                      <i className="bi bi-file-earmark me-2" />
                      {f.fileName} ({formatFileSize(f.fileSize)}) — <Link to={`/tasks/${f.taskId}`}>{f.taskTitle}</Link>
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'activity' && (
            <ul className="list-unstyled mb-0 small">
              {projectHistory.length === 0 ? (
                <li className="text-center py-4" style={{ color: 'var(--pf-text-muted)' }}>
                  No activity recorded yet.
                </li>
              ) : (
                projectHistory.map((h) => (
                  <li key={h.id} className="py-2 border-bottom d-flex justify-content-between flex-wrap gap-2" style={{ borderColor: 'var(--pf-border)' }}>
                    <span>
                      <span className="pf-pill-muted me-2">{h.action.replace(/_/g, ' ')}</span>
                      {h.details}
                    </span>
                    <span style={{ color: 'var(--pf-text-muted)', fontSize: '0.75rem' }}>
                      {h.userEmail || 'System'} · {formatDateTime(h.createdAt)}
                    </span>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      )}
    </motion.div>
  );
}
