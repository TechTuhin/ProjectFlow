import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { MetricCard } from '../../components/UiBits';

const PIE_COLORS = ['#0f1012', '#c99a2e', '#9ca3af', '#e0b84f'];

function ChartTooltip() {
  return (
    <Tooltip
      contentStyle={{
        borderRadius: 10,
        border: '1px solid var(--pf-border)',
        background: 'var(--pf-surface)',
        color: 'var(--pf-text)',
        fontSize: 12,
      }}
    />
  );
}

export default function SuperAdminOverviewSection({ analytics, summary, pendingRequestsCount, onNavigate }) {
  const data = analytics || {};
  const monthly = data.monthlyGrowth || [];
  const orgStatus = (data.orgStatusDistribution || []).filter((s) => s.value >= 0);

  return (
    <div>
      {/* Platform KPI Cards */}
      <div className="row g-3 mb-3">
        <div className="col-6 col-md-4 col-xl-3">
          <MetricCard label="Total Organizations" value={data.totalOrganizations ?? 0} icon="bi-buildings" accent="dark" />
        </div>
        <div className="col-6 col-md-4 col-xl-3">
          <MetricCard label="Active Organizations" value={data.activeOrganizations ?? summary?.activeOrganizations ?? 0} icon="bi-check-circle" accent="gold" />
        </div>
        <div className="col-6 col-md-4 col-xl-3">
          <MetricCard label="Suspended Organizations" value={data.suspendedOrganizations ?? 0} icon="bi-slash-circle" accent="warning" />
        </div>
        <div className="col-6 col-md-4 col-xl-3">
          <MetricCard label="Pending Org Requests" value={pendingRequestsCount ?? data.pendingOrganizations ?? 0} icon="bi-envelope-exclamation" accent="info" />
        </div>
        <div className="col-6 col-md-4 col-xl-4">
          <MetricCard label="Total Registered Users" value={data.totalUsers ?? summary?.totalUsers ?? 0} icon="bi-people-fill" accent="dark" />
        </div>
        <div className="col-6 col-md-4 col-xl-4">
          <MetricCard label="Total Projects" value={data.totalProjects ?? summary?.totalProjects ?? 0} icon="bi-kanban" accent="gold" />
        </div>
        <div className="col-12 col-md-4 col-xl-4">
          <MetricCard label="Active Projects" value={data.activeProjects ?? 0} icon="bi-rocket-takeoff" accent="dark" />
        </div>
      </div>

      {/* Charts */}
      <div className="row g-3 mb-3">
        <div className="col-lg-8">
          <div className="pf-card p-3 h-100">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h6 className="fw-bold mb-0">Monthly Platform Activity &amp; Growth</h6>
              <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => onNavigate('analytics')}>
                Full Analytics →
              </button>
            </div>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <LineChart data={monthly}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--pf-border)" />
                  <XAxis dataKey="month" tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                  <ChartTooltip />
                  <Line type="monotone" dataKey="organizations" name="Organizations" stroke="#0f1012" strokeWidth={2.2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="users" name="Users" stroke="#c99a2e" strokeWidth={2.2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="projects" name="Projects" stroke="#66625a" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="col-lg-4">
          <div className="pf-card p-3 h-100">
            <h6 className="fw-bold mb-2">Organization Status Distribution</h6>
            <div style={{ width: '100%', height: 170 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={orgStatus} dataKey="value" nameKey="name" innerRadius={42} outerRadius={68} paddingAngle={2}>
                    {orgStatus.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <ChartTooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="d-flex flex-column gap-1 small mt-1">
              {orgStatus.map((s, idx) => (
                <div key={s.name} className="d-flex justify-content-between align-items-center">
                  <span className="d-flex align-items-center gap-2">
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: PIE_COLORS[idx % PIE_COLORS.length], display: 'inline-block' }} />
                    <span style={{ color: 'var(--pf-text-muted)' }}>{String(s.name).replace(/_/g, ' ')}</span>
                  </span>
                  <strong className="pf-tabular">{s.value}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Project Status Bar Chart + Quick Actions */}
      <div className="row g-3">
        <div className="col-lg-8">
          <div className="pf-card p-3 h-100">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h6 className="fw-bold mb-0">Platform Project Status Breakdown</h6>
              <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => onNavigate('projects')}>
                View Projects →
              </button>
            </div>
            <div style={{ width: '100%', height: 210 }}>
              <ResponsiveContainer>
                <BarChart data={data.projectStatusDistribution || []} barSize={28}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--pf-border)" />
                  <XAxis dataKey="name" tickFormatter={(v) => String(v).replace(/_/g, ' ')} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--pf-text-muted)' }} axisLine={false} tickLine={false} />
                  <ChartTooltip />
                  <Bar dataKey="value" name="Projects" fill="#c99a2e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="col-lg-4">
          <div className="pf-card p-3 h-100">
            <h6 className="fw-bold mb-2">Platform Shortcuts</h6>
            <div className="d-flex flex-column gap-2">
              <button type="button" className="btn pf-btn-primary btn-sm text-start" onClick={() => onNavigate('organizations')}>
                <i className="bi bi-buildings me-2" /> Manage Organizations
              </button>
              <button type="button" className="btn pf-btn-ghost btn-sm text-start" onClick={() => onNavigate('requests')}>
                <i className="bi bi-envelope-exclamation me-2" /> Review Organization Requests ({pendingRequestsCount ?? 0})
              </button>
              <button type="button" className="btn pf-btn-ghost btn-sm text-start" onClick={() => onNavigate('users')}>
                <i className="bi bi-people me-2" /> Manage Platform Users
              </button>
              <button type="button" className="btn pf-btn-ghost btn-sm text-start" onClick={() => onNavigate('reports')}>
                <i className="bi bi-file-earmark-spreadsheet me-2" /> Export Platform Reports
              </button>
              <button type="button" className="btn pf-btn-ghost btn-sm text-start" onClick={() => onNavigate('settings')}>
                <i className="bi bi-gear me-2" /> System Settings
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
