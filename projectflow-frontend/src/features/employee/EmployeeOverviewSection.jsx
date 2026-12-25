import React from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EmptyState, MetricCard, PriorityBadge, StatusBadge } from '../../components/UiBits';
import { formatDate, formatDateTime } from '../../utils/formatters';

const BAR_COLORS = ['#0f1012', '#c99a2e', '#4d4a44', '#e0b84f', '#8e897f', '#26272b', '#b88c22'];

function prettyLabel(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function EmployeeOverviewSection({ summary, onNavigate, onOpenTask, onOpenProject }) {
  const statusData = summary?.tasksByStatus || [];
  const totalStatus = statusData.reduce((sum, item) => sum + (item.value || 0), 0);
  const breakdown = statusData.map((item, idx) => ({
    name: prettyLabel(item.name),
    value: item.value || 0,
    pct: totalStatus > 0 ? Math.round(((item.value || 0) / totalStatus) * 100) : 0,
    color: BAR_COLORS[idx % BAR_COLORS.length],
  }));

  const recentProjects = summary?.recentProjects || [];
  const todaysTasks = summary?.todaysTasks || [];
  const upcomingDeadlines = summary?.upcomingDeadlines || [];
  const recentActivities = summary?.recentActivities || [];
  const notifications = summary?.teamNotifications || [];
  const announcements = summary?.announcements || [];

  return (
    <div>
      {/* 6 Required Summary KPI Cards */}
      <div className="row g-3 mb-3">
        <div className="col-6 col-md-4 col-xl-2">
          <MetricCard
            label="Assigned Projects"
            value={summary?.totalAssignedProjects ?? 0}
            icon="bi-folder2-open"
            accent="dark"
          />
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <MetricCard
            label="Assigned Tasks"
            value={summary?.totalAssignedTasks ?? 0}
            icon="bi-list-task"
            accent="gold"
          />
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <MetricCard
            label="Pending Tasks"
            value={summary?.pendingTasks ?? 0}
            icon="bi-hourglass-split"
            accent="info"
          />
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <MetricCard
            label="In Progress"
            value={summary?.inProgressTasks ?? 0}
            icon="bi-lightning-charge"
            accent="gold"
          />
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <MetricCard
            label="Completed Tasks"
            value={summary?.completedTasks ?? 0}
            icon="bi-check2-circle"
            accent="dark"
          />
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <MetricCard
            label="Upcoming Deadlines"
            value={summary?.upcomingDeadlinesCount ?? 0}
            icon="bi-calendar-event"
            accent="info"
            hint={summary?.overdueTasksCount ? `${summary.overdueTasksCount} overdue` : 'On track'}
          />
        </div>
      </div>

      {/* Analytics Row: Chart + Task Progress Overview */}
      <div className="row g-3 mb-3">
        <div className="col-xl-8">
          <div className="pf-card p-3 p-md-4 h-100 d-flex flex-column">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Task Progress Overview</h6>
              <div className="d-flex align-items-center gap-2">
                {summary?.blockedTasks > 0 && (
                  <span className="pf-pill-danger">{summary.blockedTasks} blocked</span>
                )}
                {summary?.revisionRequiredTasks > 0 && (
                  <span className="pf-pill-gold">{summary.revisionRequiredTasks} revision</span>
                )}
              </div>
            </div>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }} barSize={28}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--pf-border)" />
                  <XAxis
                    dataKey="name"
                    tickFormatter={prettyLabel}
                    tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: 'var(--pf-gold-soft)' }}
                    contentStyle={{
                      borderRadius: 10,
                      border: '1px solid var(--pf-border)',
                      background: 'var(--pf-surface)',
                      color: 'var(--pf-text)',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {statusData.map((_, idx) => (
                      <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="col-xl-4">
          <div className="pf-card p-3 p-md-4 h-100 d-flex flex-column">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h6 className="fw-bold mb-0">Completion Summary</h6>
              <button type="button" className="btn btn-link p-0 text-decoration-none fw-medium" style={{ fontSize: '0.73rem', color: 'var(--pf-gold-text)' }} onClick={() => onNavigate('performance')}>
                Performance →
              </button>
            </div>
            <div className="d-flex align-items-baseline gap-2 mb-1">
              <span className="pf-kpi-value" style={{ fontSize: '1.6rem' }}>{summary?.averageProgressPercent ?? 0}%</span>
              <span style={{ fontSize: '0.72rem', color: 'var(--pf-gold-text)', fontWeight: 600 }}>avg task progress</span>
            </div>
            <div className="mb-3" style={{ fontSize: '0.71rem', color: 'var(--pf-text-muted)' }}>
              {summary?.submittedTasks ?? 0} awaiting manager review
            </div>
            <div className="pf-perf-bar mb-3">
              {totalStatus > 0 ? (
                breakdown.filter((b) => b.value > 0).map((seg) => (
                  <div key={seg.name} className="pf-perf-seg" style={{ width: `${Math.max(seg.pct, 4)}%`, background: seg.color }} title={`${seg.name}: ${seg.value}`} />
                ))
              ) : (
                <div className="pf-perf-seg" style={{ width: '100%', background: 'var(--pf-border)' }} />
              )}
            </div>
            <div className="d-flex flex-column gap-1 flex-grow-1">
              {breakdown.filter((b) => b.value > 0 || ['Todo', 'In Progress', 'Submitted', 'Completed'].includes(b.name)).slice(0, 5).map((item) => (
                <div key={item.name} className="d-flex align-items-center justify-content-between py-1 border-bottom" style={{ borderColor: 'var(--pf-border)', fontSize: '0.74rem' }}>
                  <div className="d-flex align-items-center gap-2 fw-medium">
                    <span className="pf-perf-dot" style={{ borderColor: item.color }} />
                    <span>{item.name}</span>
                  </div>
                  <div className="d-flex align-items-center gap-3 pf-tabular">
                    <span className="fw-bold">{item.value}</span>
                    <span style={{ color: 'var(--pf-text-muted)', minWidth: 28, textAlign: 'right', fontSize: '0.71rem' }}>{item.pct}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Today's Tasks + Upcoming Deadlines */}
      <div className="row g-3 mb-3">
        <div className="col-lg-7">
          <div className="pf-card p-3 p-md-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Today&apos;s Tasks</h6>
              <button type="button" className="btn btn-link p-0 text-decoration-none fw-medium" style={{ fontSize: '0.73rem', color: 'var(--pf-gold-text)' }} onClick={() => onNavigate('tasks')}>
                All tasks →
              </button>
            </div>
            {todaysTasks.length === 0 ? (
              <EmptyState icon="bi-check2-all" title="No urgent tasks for today" description="Tasks due today, in progress, or needing revision will appear here." />
            ) : (
              <div className="d-flex flex-column gap-2">
                {todaysTasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="btn w-100 text-start p-2 px-3 rounded-3 d-flex justify-content-between align-items-center gap-2"
                    style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)', color: 'var(--pf-text)' }}
                    onClick={() => onOpenTask(t.id)}
                  >
                    <div className="min-width-0">
                      <div className="fw-semibold text-truncate" style={{ fontSize: '0.79rem' }}>{t.title}</div>
                      <div style={{ fontSize: '0.69rem', color: 'var(--pf-text-muted)' }}>
                        {t.projectName} · {t.dueDate ? `Due ${formatDate(t.dueDate)}` : 'No due date'} · {t.progressPercent}%
                      </div>
                    </div>
                    <div className="d-flex align-items-center gap-1 flex-shrink-0">
                      <PriorityBadge value={t.priority} />
                      <StatusBadge value={t.status} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="col-lg-5">
          <div className="pf-card p-3 p-md-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Upcoming Deadlines</h6>
              <button type="button" className="btn btn-link p-0 text-decoration-none fw-medium" style={{ fontSize: '0.73rem', color: 'var(--pf-gold-text)' }} onClick={() => onNavigate('deadlines')}>
                Schedule →
              </button>
            </div>
            {upcomingDeadlines.length === 0 ? (
              <EmptyState icon="bi-calendar-check" title="All caught up" description="No upcoming task deadlines scheduled." />
            ) : (
              <div className="d-flex flex-column gap-2">
                {upcomingDeadlines.slice(0, 6).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="btn w-100 text-start p-2 px-3 rounded-3 d-flex justify-content-between align-items-center gap-2"
                    style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)', color: 'var(--pf-text)' }}
                    onClick={() => onOpenTask(d.id)}
                  >
                    <div className="min-width-0">
                      <div className="fw-semibold text-truncate" style={{ fontSize: '0.78rem' }}>{d.title}</div>
                      <div style={{ fontSize: '0.68rem', color: d.overdue ? '#991b1b' : 'var(--pf-text-muted)' }}>
                        {d.overdue ? 'Overdue · ' : 'Due · '}{formatDate(d.dueDate)} · {d.projectName}
                      </div>
                    </div>
                    <StatusBadge value={d.overdue ? 'OVERDUE' : d.status} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Projects + Team Notifications & Activity */}
      <div className="row g-3">
        <div className="col-lg-5">
          <div className="pf-card p-3 p-md-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Recent Projects</h6>
              <button type="button" className="btn btn-link p-0 text-decoration-none fw-medium" style={{ fontSize: '0.73rem', color: 'var(--pf-gold-text)' }} onClick={() => onNavigate('projects')}>
                View all →
              </button>
            </div>
            {recentProjects.length === 0 ? (
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>You are not assigned to any active projects yet.</p>
            ) : (
              <div className="d-flex flex-column gap-3">
                {recentProjects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="btn w-100 text-start p-0 border-0 bg-transparent"
                    style={{ color: 'var(--pf-text)' }}
                    onClick={() => onOpenProject(p.id)}
                  >
                    <div className="d-flex justify-content-between align-items-center mb-1" style={{ fontSize: '0.79rem' }}>
                      <span className="fw-semibold text-truncate">{p.name} <span style={{ color: 'var(--pf-text-muted)', fontWeight: 400 }}>({p.code})</span></span>
                      <span className="pf-tabular" style={{ color: 'var(--pf-text-muted)', fontSize: '0.72rem' }}>{p.progressPercent}%</span>
                    </div>
                    <div className="progress" style={{ height: 5 }}>
                      <div className="progress-bar" style={{ width: `${p.progressPercent}%` }} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="col-lg-4">
          <div className="pf-card p-3 p-md-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Team Notifications</h6>
              <Link to="/notifications" className="text-decoration-none fw-medium" style={{ fontSize: '0.73rem', color: 'var(--pf-gold-text)' }}>
                Open →
              </Link>
            </div>
            {notifications.length === 0 && announcements.length === 0 ? (
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No notifications or announcements yet.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {announcements.slice(0, 2).map((a) => (
                  <div key={a.id} className="p-2 px-3 rounded-3" style={{ background: 'var(--pf-gold-soft)', border: '1px solid rgba(201, 154, 46, 0.3)' }}>
                    <div className="fw-semibold" style={{ fontSize: '0.75rem', color: 'var(--pf-gold-text)' }}>
                      <i className="bi bi-megaphone me-1" />{a.title}
                    </div>
                    <div className="text-truncate" style={{ fontSize: '0.7rem', color: 'var(--pf-text-muted)' }}>{a.content}</div>
                  </div>
                ))}
                {notifications.slice(0, 4).map((n) => (
                  <div key={n.id} className="py-1 border-bottom" style={{ borderColor: 'var(--pf-border)' }}>
                    <div className="fw-semibold d-flex align-items-center gap-2" style={{ fontSize: '0.76rem' }}>
                      {!n.read && <span className="rounded-circle" style={{ width: 6, height: 6, background: 'var(--pf-gold)', flexShrink: 0 }} />}
                      <span className="text-truncate">{n.title}</span>
                    </div>
                    <div className="text-truncate" style={{ fontSize: '0.69rem', color: 'var(--pf-text-muted)' }}>{n.message}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="col-lg-3">
          <div className="pf-card p-3 p-md-4 h-100">
            <h6 className="fw-bold mb-3">Recent Activity</h6>
            {recentActivities.length === 0 ? (
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No recent actions recorded.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {recentActivities.slice(0, 6).map((a) => (
                  <div key={a.id} className="pb-2 border-bottom" style={{ borderColor: 'var(--pf-border)' }}>
                    <div className="fw-medium text-truncate" style={{ fontSize: '0.73rem' }}>{prettyLabel(a.action)}</div>
                    <div className="text-truncate" style={{ fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>{a.details}</div>
                    <div style={{ fontSize: '0.63rem', color: 'var(--pf-text-muted)' }}>{formatDateTime(a.createdAt)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
