import React from 'react';
import { PRIORITY_COLORS, STATUS_COLORS } from '../utils/formatters';

export function StatusBadge({ value }) {
  if (!value) return null;
  const label = String(value).replace(/_/g, ' ');
  const colorMap = {
    DONE: 'pf-pill-dark',
    COMPLETED: 'pf-pill-dark',
    ACTIVE: 'pf-pill-gold',
    APPROVED: 'pf-pill-gold',
    APPLIED: 'pf-pill-dark',
    ASSIGNED: 'pf-pill-muted',
    IN_PROGRESS: 'pf-pill-gold',
    IN_REVIEW: 'pf-pill-gold',
    SUBMITTED: 'pf-pill-gold',
    REVISION_REQUIRED: 'pf-pill-danger',
    BLOCKED: 'pf-pill-danger',
    PENDING_APPROVAL: 'pf-pill-gold',
    PENDING: 'pf-pill-gold',
    REJECTED: 'pf-pill-danger',
    REVOKED: 'pf-pill-danger',
    DISABLED: 'pf-pill-danger',
    OVERDUE: 'pf-pill-danger',
    ARCHIVED: 'pf-pill-muted',
  };
  const cls = colorMap[value] || `pf-pill-muted text-${STATUS_COLORS[value] || 'secondary'}`;
  return <span className={cls}>{label}</span>;
}

export function PriorityBadge({ value }) {
  if (!value) return null;
  if (value === 'CRITICAL') {
    return <span className="pf-pill-dark">{value}</span>;
  }
  if (value === 'HIGH') {
    return <span className="pf-pill-gold">{value}</span>;
  }
  const color = PRIORITY_COLORS[value] || 'secondary';
  return (
    <span className={`pf-pill-muted ${value === 'LOW' ? '' : `text-${color}`}`}>
      {String(value)}
    </span>
  );
}

export function AvatarStack({ names = [], max = 4 }) {
  const visible = names.slice(0, max);
  const extra = names.length - visible.length;
  const initials = (name) => {
    if (!name) return '?';
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');
  };
  return (
    <span className="pf-avatar-stack">
      {visible.map((name, i) => (
        <span
          key={`${name}-${i}`}
          className={`pf-avatar ${i === 0 ? 'pf-avatar-dark' : i === 1 ? 'pf-avatar-gold' : ''}`}
          title={name}
        >
          {initials(name)}
        </span>
      ))}
      {extra > 0 && <span className="pf-avatar">+{extra}</span>}
    </span>
  );
}

export function MetricCard({ label, value, icon, accent = 'primary', hint }) {
  const iconToneMap = {
    primary: 'pf-kpi-icon-dark',
    dark: 'pf-kpi-icon-dark',
    info: 'pf-kpi-icon-soft-gold',
    sky: 'pf-kpi-icon-soft-gold',
    success: 'pf-kpi-icon-gold',
    warning: 'pf-kpi-icon-gold',
    gold: 'pf-kpi-icon-gold',
    danger: 'pf-kpi-icon-dark',
  };
  const iconCls = iconToneMap[accent] || 'pf-kpi-icon-dark';
  return (
    <div className="pf-kpi-card h-100">
      <div className="d-flex justify-content-between align-items-start gap-3">
        <div className="min-width-0">
          <div className="pf-kpi-value">{value ?? 0}</div>
          <div className="pf-kpi-label">{label}</div>
          {hint && <div className="pf-kpi-hint">{hint}</div>}
        </div>
        <div className={`pf-kpi-icon ${iconCls}`}>
          <i className={`bi ${icon}`} style={{ fontSize: '1.05rem' }} />
        </div>
      </div>
    </div>
  );
}

export function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="d-flex flex-column align-items-center justify-content-center py-5" style={{ color: 'var(--pf-text-muted)' }}>
      <div className="spinner-border spinner-border-sm mb-2" style={{ color: 'var(--pf-primary)' }} role="status" />
      <span className="small">{label}</span>
    </div>
  );
}

export function EmptyState({ icon = 'bi-inbox', title, description, action }) {
  return (
    <div className="pf-card p-5 text-center">
      <div
        className="rounded-circle d-inline-flex align-items-center justify-content-center mb-3"
        style={{
          width: 56,
          height: 56,
          background: 'var(--pf-gold-soft)',
          border: '1px solid rgba(212, 162, 44, 0.3)',
          color: 'var(--pf-gold-text)',
        }}
      >
        <i className={`bi ${icon} fs-4`} />
      </div>
      <h6 className="fw-semibold mb-1">{title}</h6>
      {description && (
        <p className="small mb-3 mx-auto" style={{ color: 'var(--pf-text-muted)', maxWidth: 420 }}>
          {description}
        </p>
      )}
      {action}
    </div>
  );
}
