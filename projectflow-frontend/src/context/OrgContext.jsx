import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { notificationApi, orgApi } from '../api/services';
import { TOKEN_KEYS } from '../api/axiosClient';
import { useAuth } from './AuthContext';

const OrgContext = createContext(null);

export function OrgProvider({ children }) {
  const { user } = useAuth();
  const [organizations, setOrganizations] = useState([]);
  const [activeOrgId, setActiveOrgId] = useState(() => localStorage.getItem(TOKEN_KEYS.orgId) || '');
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loadingOrgs, setLoadingOrgs] = useState(false);

  const loadOrganizations = useCallback(async () => {
    if (!user) {
      setOrganizations([]);
      setActiveOrgId('');
      return;
    }
    setLoadingOrgs(true);
    try {
      const list = await orgApi.list();
      setOrganizations(list || []);
      const saved = localStorage.getItem(TOKEN_KEYS.orgId);
      const exists = list?.some((o) => o.id === saved);
      const chosen = exists ? saved : list?.[0]?.id || '';
      setActiveOrgId(chosen);
      if (chosen) localStorage.setItem(TOKEN_KEYS.orgId, chosen);
    } catch {
      setOrganizations([]);
    } finally {
      setLoadingOrgs(false);
    }
  }, [user]);

  const refreshUnreadCount = useCallback(async () => {
    if (!user) {
      setUnreadNotifications(0);
      return;
    }
    try {
      const res = await notificationApi.unreadCount();
      setUnreadNotifications(res?.count || 0);
    } catch {
      // ignore transient poll failures
    }
  }, [user]);

  useEffect(() => {
    loadOrganizations();
    refreshUnreadCount();
  }, [loadOrganizations, refreshUnreadCount]);

  useEffect(() => {
    if (!user) return;
    const id = setInterval(refreshUnreadCount, 30000);
    return () => clearInterval(id);
  }, [user, refreshUnreadCount]);

  const selectOrg = (orgId) => {
    setActiveOrgId(orgId);
    if (orgId) localStorage.setItem(TOKEN_KEYS.orgId, orgId);
  };

  const activeOrg = organizations.find((o) => o.id === activeOrgId) || null;

  return (
    <OrgContext.Provider
      value={{
        organizations,
        activeOrg,
        activeOrgId,
        loadingOrgs,
        selectOrg,
        reloadOrganizations: loadOrganizations,
        unreadNotifications,
        refreshUnreadCount,
      }}
    >
      {children}
    </OrgContext.Provider>
  );
}

export const useOrg = () => useContext(OrgContext);
