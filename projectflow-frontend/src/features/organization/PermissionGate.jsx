import React from 'react';

/**
 * Usability helper to show/hide controls based on backend-resolved permission codes.
 * Security is always enforced server-side.
 */
export default function PermissionGate({ permission, permissions = [], fallback = null, children }) {
  if (!permission || permissions.includes(permission)) {
    return children;
  }
  return fallback;
}
