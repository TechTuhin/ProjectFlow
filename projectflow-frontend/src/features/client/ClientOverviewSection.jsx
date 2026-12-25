import React from 'react';
import { EmptyState, MetricCard, PriorityBadge, StatusBadge } from '../../components/UiBits';
import { formatDate, formatDateTime } from '../../utils/formatters';

export default function ClientOverviewSection({ summary, onNavigate, onOpenProject }) {
  return (
    <div>
      <div className="row g-3 mb-3">
        <div className="col-6 col-md-4 col-xl-2"><MetricCard label="Total Projects" value={summary?.totalProjects ?? 0} icon="bi-kanban" accent="dark" /></div>
        <div className="col-6 col-md-4 col-xl-2"><MetricCard label="Active Projects" value={summary?.activeProjects ?? 0} icon="bi-lightning-charge" accent="gold" /></div>
        <div className="col-6 col-md-4 col-xl-2"><MetricCard label="Pending Requests" value={summary?.pendingRequests ?? 0} icon="bi-send" accent="info" /></div>
        <div className="col-6 col-md-4 col-xl-2"><MetricCard label="Proposals" value={summary?.receivedProposals ?? 0} icon="bi-envelope-open" accent="gold" /></div>
        <div className="col-6 col-md-4 col-xl-2"><MetricCard label="Under Review" value={summary?.projectsUnderReview ?? 0} icon="bi-eye" accent="info" /></div>
        <div className="col-6 col-md-4 col-xl-2"><MetricCard label="Completed" value={summary?.completedProjects ?? 0} icon="bi-check2-circle" accent="dark" /></div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-lg-7">
          <div className="pf-card p-3 p-md-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Recent Projects &amp; Progress</h6>
              <button type="button" className="btn btn-link p-0 text-decoration-none fw-medium" style={{ fontSize: '0.73rem', color: 'var(--pf-gold-text)' }} onClick={() => onNavigate('projects')}>
                All projects →
              </button>
            </div>
            {(summary?.recentProjects || []).length === 0 ? (
              <EmptyState
                icon="bi-buildings"
                title="No active projects yet"
                description="Discover organizations and submit a project request or accept a received proposal to begin."
                action={<button type="button" className="btn pf-btn-primary btn-sm" onClick={() => onNavigate('organizations')}>Discover Organizations</button>}
              />
            ) : (
              <div className="d-flex flex-column gap-3">
                {summary.recentProjects.map((p) => (
                  <button key={p.id} type="button" className="btn w-100 text-start p-0 border-0 bg-transparent" style={{ color: 'var(--pf-text)' }} onClick={() => onOpenProject(p.id)}>
                    <div className="d-flex justify-content-between align-items-center mb-1" style={{ fontSize: '0.79rem' }}>
                      <span className="fw-semibold text-truncate">{p.name} <span style={{ color: 'var(--pf-text-muted)', fontWeight: 400 }}>· {p.organizationName}</span></span>
                      <span className="pf-tabular" style={{ fontSize: '0.72rem', color: 'var(--pf-text-muted)' }}>{p.progressPercent}%</span>
                    </div>
                    <div className="progress" style={{ height: 5 }}><div className="progress-bar" style={{ width: `${p.progressPercent}%` }} /></div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="col-lg-5">
          <div className="pf-card p-3 p-md-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Pending Proposals</h6>
              <button type="button" className="btn btn-link p-0 text-decoration-none fw-medium" style={{ fontSize: '0.73rem', color: 'var(--pf-gold-text)' }} onClick={() => onNavigate('proposals')}>
                Review →
              </button>
            </div>
            {(summary?.pendingProposalItems || []).length === 0 ? (
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No proposals waiting for your decision.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {summary.pendingProposalItems.map((r) => (
                  <div key={r.id} className="p-2 px-3 rounded-3 d-flex justify-content-between align-items-center" style={{ background: 'var(--pf-surface-muted)', border: '1px solid var(--pf-border)' }}>
                    <div className="min-width-0">
                      <div className="fw-semibold text-truncate" style={{ fontSize: '0.78rem' }}>{r.title}</div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--pf-text-muted)' }}>{r.organizationName} · {r.proposedDeadline ? formatDate(r.proposedDeadline) : 'TBD'}</div>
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
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Recent Deliverables</h6>
              <button type="button" className="btn btn-link p-0 text-decoration-none fw-medium" style={{ fontSize: '0.73rem', color: 'var(--pf-gold-text)' }} onClick={() => onNavigate('deliverables')}>
                Reviews →
              </button>
            </div>
            {(summary?.recentDeliverables || []).length === 0 ? (
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>Submitted deliverables will appear here.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {summary.recentDeliverables.map((d) => (
                  <div key={d.id} className="d-flex justify-content-between align-items-center py-1 border-bottom" style={{ borderColor: 'var(--pf-border)', fontSize: '0.77rem' }}>
                    <div className="min-width-0">
                      <div className="fw-semibold text-truncate">{d.title}</div>
                      <div style={{ fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>{d.projectName}</div>
                    </div>
                    <StatusBadge value={d.reviewStatus} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="col-lg-4">
          <div className="pf-card p-3 p-md-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Upcoming Meetings</h6>
              <button type="button" className="btn btn-link p-0 text-decoration-none fw-medium" style={{ fontSize: '0.73rem', color: 'var(--pf-gold-text)' }} onClick={() => onNavigate('meetings')}>
                Open →
              </button>
            </div>
            {(summary?.upcomingMeetings || []).length === 0 ? (
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No meetings scheduled.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {summary.upcomingMeetings.map((m) => (
                  <div key={m.id} className="py-1 border-bottom" style={{ borderColor: 'var(--pf-border)', fontSize: '0.76rem' }}>
                    <div className="fw-semibold text-truncate">{m.title}</div>
                    <div style={{ fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>{formatDateTime(m.scheduledAt)} · {m.organizationName}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="col-lg-3">
          <div className="pf-card p-3 p-md-4 h-100">
            <h6 className="fw-bold mb-3">Notifications</h6>
            {(summary?.notifications || []).length === 0 ? (
              <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>No notifications yet.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {summary.notifications.slice(0, 5).map((n) => (
                  <div key={n.id} className="pb-2 border-bottom" style={{ borderColor: 'var(--pf-border)' }}>
                    <div className="fw-semibold text-truncate" style={{ fontSize: '0.74rem' }}>{n.title}</div>
                    <div className="text-truncate" style={{ fontSize: '0.67rem', color: 'var(--pf-text-muted)' }}>{n.message}</div>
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
