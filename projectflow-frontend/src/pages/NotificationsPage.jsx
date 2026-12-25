import React, { useCallback, useEffect, useState } from 'react';
import { notificationApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosClient';
import { useOrg } from '../context/OrgContext';
import { LoadingSpinner } from '../components/UiBits';
import { formatDateTime } from '../utils/formatters';

export default function NotificationsPage() {
  const { refreshUnreadCount } = useOrg();
  const [items, setItems] = useState([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const page = await notificationApi.list(unreadOnly);
      setItems(page?.content || []);
      await refreshUnreadCount();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, refreshUnreadCount]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkRead = async (id) => {
    try {
      await notificationApi.markRead(id);
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleMarkAll = async () => {
    try {
      await notificationApi.markAllRead();
      load();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
        <div>
          <h3 className="fw-bold mb-0">Notification Center</h3>
          <p className="text-muted small mb-0">Task assignments, invitations, mentions, and deadline reminders.</p>
        </div>
        <div className="d-flex gap-2 align-items-center">
          <div className="form-check form-switch mb-0 me-2">
            <input className="form-check-input" type="checkbox" id="unreadOnly" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
            <label className="form-check-label small" htmlFor="unreadOnly">Unread only</label>
          </div>
          <button type="button" className="btn btn-sm btn-outline-primary" onClick={handleMarkAll}>
            Mark all read
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger small">{error}</div>}

      {loading ? (
        <LoadingSpinner label="Loading notifications..." />
      ) : items.length === 0 ? (
        <div className="pf-card p-5 text-center text-muted small">You&apos;re all caught up!</div>
      ) : (
        <div className="pf-card overflow-hidden">
          {items.map((n) => (
            <div
              key={n.id}
              className="p-3 border-bottom d-flex justify-content-between align-items-start gap-3"
              style={{
                borderColor: 'var(--pf-border)',
                background: n.read ? 'transparent' : 'var(--pf-primary-soft)',
              }}
            >
              <div>
                <div className="fw-semibold small">{n.title}</div>
                <div className="text-muted small">{n.message}</div>
                <div className="text-muted mt-1" style={{ fontSize: '0.72rem' }}>
                  {n.type.replace(/_/g, ' ')} · {formatDateTime(n.createdAt)}
                </div>
              </div>
              {!n.read && (
                <button type="button" className="btn btn-sm btn-outline-secondary py-0 px-2" onClick={() => handleMarkRead(n.id)}>
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
