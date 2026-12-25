import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EmptyState, MetricCard, StatusBadge } from '../../components/UiBits';
import { formatDate } from '../../utils/formatters';

const BAR_COLORS = ['#0f1012', '#c99a2e', '#4d4a44', '#e0b84f', '#8e897f'];

export function PmCalendarSection({ items }) {
  const [filterKind, setFilterKind] = useState('');
  const filtered = useMemo(
    () => items.filter((i) => !filterKind || i.kind === filterKind),
    [items, filterKind]
  );

  return (
    <div className="pf-card p-3 p-md-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h6 className="fw-bold mb-0">Project Calendar &amp; Deadlines</h6>
          <div style={{ fontSize: '0.7rem', color: 'var(--pf-text-muted)' }}>
            Unified timeline of project deadlines, milestones, and task due dates.
          </div>
        </div>
        <select className="form-select form-select-sm" style={{ width: 170 }} value={filterKind} onChange={(e) => setFilterKind(e.target.value)}>
          <option value="">All Events</option>
          <option value="PROJECT">Projects</option>
          <option value="MILESTONE">Milestones</option>
          <option value="TASK">Tasks</option>
        </select>
      </div>
      {filtered.length === 0 ? (
        <EmptyState icon="bi-calendar3" title="No scheduled items" description="Add deadlines to projects, milestones, or tasks to populate the calendar." />
      ) : (
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead><tr><th>Date</th><th>Type</th><th>Title</th><th>Project</th><th>Status</th></tr></thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={`${item.kind}-${item.id}`}>
                  <td style={{ color: item.overdue ? '#991b1b' : 'inherit', fontWeight: 600 }}>
                    {formatDate(item.date)} {item.overdue ? '· Overdue' : ''}
                  </td>
                  <td><span className="pf-pill-gold">{item.kind}</span></td>
                  <td className="fw-semibold">{item.title}</td>
                  <td>{item.projectName}</td>
                  <td><StatusBadge value={item.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function PmReportsSection({ reports }) {
  if (!reports) return null;

  const exportCsv = () => {
    const rows = [
      ['Metric', 'Value'],
      ['Total Projects', reports.totalProjects],
      ['Active Projects', reports.activeProjects],
      ['Completed Projects', reports.completedProjects],
      ['Delayed Projects', reports.delayedProjects],
      ['Total Tasks', reports.totalTasks],
      ['Completed Tasks', reports.completedTasks],
      ['Task Completion Rate (%)', reports.taskCompletionRate],
      ['Total Milestones', reports.totalMilestones],
      ['Completed Milestones', reports.completedMilestones],
      ['Milestone Completion Rate (%)', reports.milestoneCompletionRate],
      ['Approved Deliverables', reports.approvedDeliverables],
      ['Pending Reviews', reports.pendingReviews],
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'projectflow-pm-report.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="d-flex justify-content-end mb-3">
        <button type="button" className="btn pf-btn-primary btn-sm px-3" onClick={exportCsv}>
          <i className="bi bi-download me-1" /> Export CSV Report
        </button>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-6 col-xl-3"><MetricCard label="Task Completion" value={`${reports.taskCompletionRate}%`} icon="bi-check2-all" accent="gold" hint={`${reports.completedTasks}/${reports.totalTasks} tasks`} /></div>
        <div className="col-6 col-xl-3"><MetricCard label="Milestone Completion" value={`${reports.milestoneCompletionRate}%`} icon="bi-flag" accent="dark" hint={`${reports.completedMilestones}/${reports.totalMilestones} milestones`} /></div>
        <div className="col-6 col-xl-3"><MetricCard label="Delayed Projects" value={reports.delayedProjects} icon="bi-exclamation-triangle" accent="info" /></div>
        <div className="col-6 col-xl-3"><MetricCard label="Pending Reviews" value={reports.pendingReviews} icon="bi-eye" accent="gold" hint={`${reports.approvedDeliverables} approved deliverables`} /></div>
      </div>

      <div className="row g-3">
        <div className="col-lg-6">
          <div className="pf-card p-3 p-md-4 h-100">
            <h6 className="fw-bold mb-3">Projects by Status</h6>
            <div style={{ width: '100%', height: 225 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={reports.projectsByStatus || []} barSize={26}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--pf-border)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid var(--pf-border)', background: 'var(--pf-surface)', fontSize: 12 }} />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {(reports.projectsByStatus || []).map((_, idx) => <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="pf-card p-3 p-md-4 h-100">
            <h6 className="fw-bold mb-3">Tasks by Status</h6>
            <div style={{ width: '100%', height: 225 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={reports.tasksByStatus || []} barSize={26}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--pf-border)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid var(--pf-border)', background: 'var(--pf-surface)', fontSize: 12 }} />
                  <Bar dataKey="value" fill="#c99a2e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
