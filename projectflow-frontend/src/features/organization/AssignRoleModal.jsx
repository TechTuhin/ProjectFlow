import React, { useState } from 'react';

const ASSIGNABLE_ROLES = [
  {
    value: 'CEO',
    label: 'CEO',
    icon: 'bi-award',
    description: 'Exactly 1 per organization · Overall company leadership.',
  },
  {
    value: 'PROJECT_MANAGER',
    label: 'Project Manager',
    icon: 'bi-kanban',
    description: '1 or more · Project planning and team management.',
  },
  {
    value: 'EMPLOYEE',
    label: 'Employee',
    icon: 'bi-people',
    description: '1 or more · Task execution.',
  },
  {
    value: 'MARKETING_MANAGER',
    label: 'Client / Marketing Manager',
    icon: 'bi-megaphone',
    description: '1 or more · Client coordination and marketing management.',
  },
];

function formatRoleName(role) {
  return ASSIGNABLE_ROLES.find((r) => r.value === role)?.label || String(role || '').replace(/_/g, ' ');
}

export default function AssignRoleModal({ request, hasExistingCeo = false, onClose, onConfirm }) {
  const allowedDefaults = ['CEO', 'PROJECT_MANAGER', 'EMPLOYEE', 'MARKETING_MANAGER'];
  const requested = allowedDefaults.includes(request?.requestedRole) ? request.requestedRole : 'EMPLOYEE';
  const defaultRole = requested === 'CEO' && hasExistingCeo ? 'EMPLOYEE' : requested;

  const [selectedRole, setSelectedRole] = useState(defaultRole);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [approvedSuccess, setApprovedSuccess] = useState(false);

  if (!request) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    setError('');
    try {
      await onConfirm(request.id, selectedRole, note.trim() || undefined);
      setApprovedSuccess(true);
    } catch (err) {
      setError(err?.message || 'Unable to approve request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style={{ background: 'rgba(12, 13, 14, 0.65)', backdropFilter: 'blur(3px)', zIndex: 1080 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="assign-role-modal-title"
    >
      <div
        className="pf-card w-100 overflow-hidden"
        style={{ maxWidth: 440, borderTop: '3px solid var(--pf-gold)', boxShadow: '0 24px 60px rgba(0,0,0,0.35)' }}
      >
        {approvedSuccess ? (
          <div className="p-4 text-center">
            <div
              className="mx-auto mb-3 d-flex align-items-center justify-content-center rounded-circle"
              style={{ width: 52, height: 52, background: 'rgba(22, 163, 74, 0.12)', color: '#16a34a' }}
            >
              <i className="bi bi-check-lg fs-3" />
            </div>
            <h5 id="assign-role-modal-title" className="fw-bold mb-1">
              Employee Approved!
            </h5>
            <p className="small mb-3" style={{ color: 'var(--pf-text-muted)' }}>
              Role Assigned Successfully — <strong>{request.userFullName}</strong> joined as{' '}
              <span className="pf-pill-gold">{formatRoleName(selectedRole)}</span>.
            </p>
            <button type="button" className="btn pf-btn-primary btn-sm px-4" onClick={onClose}>
              Done
            </button>
          </div>
        ) : (
          <div className="p-4">
            <div className="d-flex justify-content-between align-items-start gap-2 mb-3">
              <div>
                <h6 id="assign-role-modal-title" className="fw-bold mb-0">
                  <i className="bi bi-patch-check me-1" style={{ color: 'var(--pf-gold)' }} />
                  Assign Role
                </h6>
                <div className="small mt-1" style={{ color: 'var(--pf-text-muted)' }}>
                  Approve <strong>{request.userFullName}</strong> ({request.userEmail})
                </div>
              </div>
              <button
                type="button"
                className="btn-close"
                aria-label="Close modal"
                onClick={onClose}
              />
            </div>

            {error && <div className="alert alert-danger py-2 small rounded-3 mb-3">{error}</div>}

            <div className="d-flex flex-column gap-2 mb-3" role="radiogroup" aria-label="Select role to assign">
              {ASSIGNABLE_ROLES.map((r) => {
                const disabled = r.value === 'CEO' && hasExistingCeo;
                const checked = selectedRole === r.value && !disabled;
                return (
                  <label
                    key={r.value}
                    className="d-flex align-items-start gap-2 p-2 px-3 rounded-3"
                    style={{
                      cursor: disabled ? 'not-allowed' : 'pointer',
                      opacity: disabled ? 0.58 : 1,
                      background: checked ? 'rgba(201, 154, 46, 0.1)' : 'var(--pf-surface-muted)',
                      border: `1px solid ${checked ? 'var(--pf-gold)' : 'var(--pf-border)'}`,
                    }}
                  >
                    <input
                      type="radio"
                      className="form-check-input mt-1 flex-shrink-0"
                      name="assignRoleChoice"
                      value={r.value}
                      checked={checked}
                      disabled={disabled}
                      onChange={() => setSelectedRole(r.value)}
                    />
                    <div className="min-width-0">
                      <div className="fw-semibold small d-flex align-items-center gap-1 flex-wrap">
                        <i className={`bi ${r.icon}`} style={{ color: checked ? 'var(--pf-gold)' : 'var(--pf-text-muted)' }} />
                        {r.label}
                        {request.requestedRole === r.value && !disabled && (
                          <span className="badge bg-secondary bg-opacity-10 text-secondary ms-1" style={{ fontSize: '0.62rem' }}>
                            Requested
                          </span>
                        )}
                        {disabled && (
                          <span className="badge bg-warning bg-opacity-10 text-warning ms-1" style={{ fontSize: '0.62rem' }}>
                            Limit reached (1/1)
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--pf-text-muted)' }}>{r.description}</div>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="mb-3">
              <label className="form-label small fw-medium mb-1" htmlFor="assignRoleNote">
                Welcome / Review Note (optional)
              </label>
              <input
                id="assignRoleNote"
                className="form-control form-control-sm"
                placeholder="Welcome to the team!"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn pf-btn-ghost btn-sm px-3" onClick={onClose} disabled={submitting}>
                Cancel
              </button>
              <button
                type="button"
                className="btn pf-btn-primary btn-sm px-3"
                disabled={submitting}
                onClick={handleConfirm}
              >
                {submitting ? 'Approving...' : 'Confirm Approval'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
