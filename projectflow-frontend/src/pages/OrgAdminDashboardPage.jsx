import React, { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useOrg } from '../context/OrgContext';
import { dashboardApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosClient';
import { LoadingSpinner, MetricCard } from '../components/UiBits';
import { formatDateTime } from '../utils/formatters';

export default function OrgAdminDashboardPage() {
  const { activeOrgId } = useOrg();
  const [summary, setSummary] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activeOrgId) return;
    setLoading(true);
    setError('');
    Promise.all([dashboardApi.orgAdmin(activeOrgId), dashboardApi.orgAuditLogs(activeOrgId)])
      .then(([dash, auditPage]) => {
        setSummary(dash);
        setLogs(auditPage?.content || []);
      })
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [activeOrgId]);

  if (loading) return <LoadingSpinner label="Loading organization admin analytics..." />;

  return (
    <div>
      <h3 className="fw-bold mb-1">Organization Admin Dashboard</h3>
      <p className="text-muted small mb-4">Organization-level KPIs, project performance, and audit trail.</p>

      {error && <div className="alert alert-danger small">{error}</div>}

      {summary && (
        <>
          <div className="row g-3 mb-4">
            <div className="col-6 col-lg-3"><MetricCard label="Org Members" value={summary.totalUsers} icon="bi-people" accent="primary" /></div>
            <div className="col-6 col-lg-3"><MetricCard label="Total Projects" value={summary.totalProjects} icon="bi-kanban" accent="info" /></div>
            <div className="col-6 col-lg-3"><MetricCard label="Completed Projects" value={summary.completedProjects} icon="bi-check-circle" accent="success" /></div>
            <div className="col-6 col-lg-3"><MetricCard label="Pending Tasks" value={summary.pendingTasks} icon="bi-list-task" accent="warning" /></div>
          </div>

          <div className="pf-card p-3 mb-4">
            <h6 className="fw-semibold mb-3">Tasks Breakdown</h6>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={summary.tasksByStatus}>
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#D6A52C" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}

      <div className="pf-card p-3">
        <h6 className="fw-semibold mb-3">Audit Logs</h6>
        <div className="table-responsive">
          <table className="table table-sm table-hover align-middle small mb-0">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="text-muted text-nowrap">{formatDateTime(l.createdAt)}</td>
                  <td>{l.userEmail || 'System'}</td>
                  <td><span className="badge bg-secondary bg-opacity-15 text-secondary">{l.action}</span></td>
                  <td>{l.entityType}</td>
                  <td className="text-muted">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
