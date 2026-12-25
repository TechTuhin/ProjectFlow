import React from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EmptyState, MetricCard, PriorityBadge, StatusBadge } from '../../components/UiBits';
import { formatDate, formatDateTime } from '../../utils/formatters';

const BAR_COLORS = ['#0f1012', '#c99a2e', '#4d4a44', '#e0b84f', '#8e897f'];

const pretty = (v) =>
  String(v || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

export default function PmOverviewSection({ summary, onNavigate }) {
  const statusData = summary?.projectsByStatus || [];
  return (
    <div>
      <div className="row g-3 mb-3">
        <div className="col-6 col-md-4 col-xl-2"><MetricCard label="Total Projects" value={summary?.totalProjects ?? 0} icon="bi-kanban" accent="dark" /></div>
        <div className="col-6 col-md-4 col-xl-2"><MetricCard label="Active Projects" value={summary?.activeProjects ?? 0} icon="bi-lightning-charge" accent="gold" /></div>
        <div className="col-6 col-md-4 col-xl-2"><MetricCard label="Pending Requests" value={summary?.pendingRequests ?? 0} icon="bi-envelope-paper" accent="info" /></div>
        <div className="col-6 col-md-4 col-xl-2"><MetricCard label="Under Review" value={summary?.projectsUnderReview ?? 0} icon="bi-eye" accent="gold" hint={`${summary?.pendingTaskReviews ?? 0} task reviews`} /></div>
        <div className="col-6 col-md-4 col-xl-2"><MetricCard label="Completed" value={summary?.completedProjects ?? 0} icon="bi-check2-circle" accent="dark" /></div>
        <div className="col-6 col-md-4 col-xl-2"><MetricCard label="Overdue Projects" value={summary?.overdueProjects ?? 0} icon="bi-exclamation-triangle" accent="info" hint={`${summary?.delayedMilestones ?? 0} delayed milestones`} /></div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-xl-7">
          <div className="pf-card p-3 p-md-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Project Progress Overview</h6>
              <button type="button" className="btn btn-link p-0 text-decoration-none fw-medium" style={{ fontSize: '0.73rem', color: 'var(--pf-gold-text)' }} onClick={() => onNavigate('projects')}>
                Manage projects →
              </button>
            </div>
            <div style={{ width: '100%', height: 225 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusData} margin={{ top: 6, right: 8, left: -20, bottom: 0 }} barSize={28}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--pf-border)" />
                  <XAxis dataKey="name" tickFormatter={pretty} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid var(--pf-border)', background: 'var(--pf-surface)', fontSize: 12 }} />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {statusData.map((_, idx) => <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="col-xl-5">
          <div className="pf-card p-3 p-md-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Pending Reviews ({summary?.pendingReviews?.length || 0})</h6>
              <button type="button" className="btn btn-link p-0 text-decoration-none fw-medium" style={{ fontSize: '0.73rem', color: 'var(--pf-gold-text)' }} onClick={() => onNavigate('tasks')}>
                Review queue →
              </button>
            </div>
            {(summary?.pendingReviews || []).length === 0 ? (
              <EmptyState icon="bi-clipboard-check" title="All caught up" description="Submitted employee tasks awaiting your review appear here." />
            ) : (
              <div className="d-flex flex-column gap-2">
                {summary.pendingReviews.slice(0, 5).map((t) => (
                  <div key={t.id} className="p-2 px-3 rounded-3 d-flex justify-content-between align-items-center gap-2" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="min-width-0">
                      <div className="fw-semibold text-truncate" style={{ fontSize: '0.78rem' }}>{t.title}</div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--pf-text-muted)' }}>{t.projectName} · {t.assigneeName}</div>
                    </div>
                    <StatusBadge value={t.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-lg-6">
          <div className="pf-card p-3 p-md-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Recent Projects</h6>
              <button type="button" className="btn btn-link p-0 text-decoration-none fw-medium" style={{ fontSize: '0.73rem', color: 'var(--pf-gold-text)' }} onClick={() => onNavigate('projects')}>
                View all →
              </button>
            </div>
            {(summary?.recentProjects || []).length === 0 ? (
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No projects created yet.</p>
            ) : (
              <div className="d-flex flex-column gap-3">
                {summary.recentProjects.slice(0, 5).map((p) => (
                  <div key={p.id}>
                    <div className="d-flex justify-content-between align-items-center mb-1" style={{ fontSize: '0.79rem' }}>
                      <span className="fw-semibold text-truncate">{p.name} <span style={{ color: 'var(--pf-text-muted)', fontWeight: 400 }}>({p.code})</span></span>
                      <span className="pf-tabular" style={{ fontSize: '0.72rem', color: 'var(--pf-text-muted)' }}>{p.progressPercent}%</span>
                    </div>
                    <div className="progress" style={{ height: 5 }}><div className="progress-bar" style={{ width: `${p.progressPercent}%` }} /></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="col-lg-6">
          <div className="pf-card p-3 p-md-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Pending Project Requests</h6>
              <button type="button" className="btn btn-link p-0 text-decoration-none fw-medium" style={{ fontSize: '0.73rem', color: 'var(--pf-gold-text)' }} onClick={() => onNavigate('requests')}>
                Open requests →
              </button>
            </div>
            {(summary?.pendingRequestItems || []).length === 0 ? (
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No incoming project requests waiting for review.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {summary.pendingRequestItems.map((r) => (
                  <div key={r.id} className="p-2 px-3 rounded-3 d-flex justify-content-between align-items-center" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="min-width-0">
                      <div className="fw-semibold text-truncate" style={{ fontSize: '0.78rem' }}>{r.title}</div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--pf-text-muted)' }}>
                        From: {r.senderOrganizationName || r.senderUserName} · {pretty(r.requestType)}
                      </div>
                    </div>
                    <PriorityBadge value={r.priority} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-lg-5">
          <div className="pf-card p-3 p-md-4 h-100">
            <h6 className="fw-bold mb-3">Team Workload</h6>
            {(summary?.teamWorkload || []).length === 0 ? (
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No employees in organization yet.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {summary.teamWorkload.slice(0, 6).map((w) => (
                  <div key={w.userId} className="d-flex justify-content-between align-items-center py-1 border-bottom" style={{ borderColor: 'var(--pf-border)', fontSize: '0.76rem' }}>
                    <div className="min-width-0">
                      <div className="fw-semibold text-truncate">{w.fullName}</div>
                      <div style={{ fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>{w.assignedProjects} project(s) · {w.inProgressTasks} active</div>
                    </div>
                    <span className="pf-pill-muted pf-tabular">{w.openTasks} open</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="col-lg-4">
          <div className="pf-card p-3 p-md-4 h-100">
            <h6 className="fw-bold mb-3">Upcoming Deadlines</h6>
            {(summary?.upcomingDeadlines || []).length === 0 ? (
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No scheduled deadlines yet.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {summary.upcomingDeadlines.slice(0, 6).map((d) => (
                  <div key={`${d.kind}-${d.id}`} className="d-flex justify-content-between align-items-center py-1 border-bottom" style={{ borderColor: 'var(--pf-border)', fontSize: '0.75rem' }}>
                    <div className="min-width-0">
                      <div className="fw-semibold text-truncate">{d.title}</div>
                      <div style={{ fontSize: '0.66rem', color: d.overdue ? '#991b1b' : 'var(--pf-text-muted)' }}>
                        {d.kind} · {formatDate(d.date)} {d.overdue ? '(Overdue)' : ''}
                      </div>
                    </div>
                    <span className="pf-pill-muted">{d.projectName}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="col-lg-3">
          <div className="pf-card p-3 p-md-4 h-100">
            <h6 className="fw-bold mb-3">Recent Activities</h6>
            {(summary?.recentActivities || []).length === 0 ? (
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No recent events recorded.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {summary.recentActivities.slice(0, 6).map((a) => (
                  <div key={a.id} className="pb-2 border-bottom" style={{ borderColor: 'var(--pf-border)' }}>
                    <div className="fw-semibold text-truncate" style={{ fontSize: '0.72rem' }}>{pretty(a.action)}</div>
                    <div className="text-truncate" style={{ fontSize: '0.66rem', color: 'var(--pf-text-muted)' }}>{a.details}</div>
                    <div style={{ fontSize: '0.62rem', color: 'var(--pf-text-muted)' }}>{formatDateTime(a.createdAt)}</div>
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
