import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export const TOKEN_KEYS = {
  access: 'pf_access_token',
  refresh: 'pf_refresh_token',
  user: 'pf_user',
  orgId: 'pf_active_org_id',
};

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEYS.access);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    if (typeof config.headers?.delete === 'function') {
      config.headers.delete('Content-Type');
    } else if (config.headers) {
      delete config.headers['Content-Type'];
      delete config.headers['content-type'];
    }
  }
  return config;
});

let isRefreshing = false;
let pendingQueue = [];

const flushQueue = (error, token = null) => {
  pendingQueue.forEach((p) => {
    if (error) p.reject(error);
    else p.resolve(token);
  });
  pendingQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 503 && error.response?.data?.data?.maintenanceMode) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('pf:maintenance', {
            detail: {
              maintenanceMode: true,
              supportEmail: error.response.data.data.supportEmail || 'support@projectflow.local',
              message: error.response.data.message,
            },
          })
        );
      }
      return Promise.reject(error);
    }

    const original = error.config;
    const isAuthEndpoint =
      original?.url?.includes('/auth/login') ||
      original?.url?.includes('/auth/register') ||
      original?.url?.includes('/auth/invitations/preview') ||
      original?.url?.includes('/auth/organization/verify-email') ||
      original?.url?.includes('/auth/google') ||
      original?.url?.includes('/auth/refresh');

    if (error.response?.status === 401 && !original?._retry && !isAuthEndpoint) {
      const refreshToken = localStorage.getItem(TOKEN_KEYS.refresh);
      if (!refreshToken) {
        localStorage.removeItem(TOKEN_KEYS.access);
        localStorage.removeItem(TOKEN_KEYS.user);
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          pendingQueue.push({ resolve, reject });
        }).then((newToken) => {
          original.headers.Authorization = `Bearer ${newToken}`;
          return api(original);
        });
      }

      original._retry = true;
      isRefreshing = true;

      try {
        const res = await axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken });
        const payload = res.data?.data;
        if (!payload?.accessToken) throw new Error('Invalid refresh payload');

        localStorage.setItem(TOKEN_KEYS.access, payload.accessToken);
        localStorage.setItem(TOKEN_KEYS.refresh, payload.refreshToken);
        localStorage.setItem(TOKEN_KEYS.user, JSON.stringify(payload.user));
        api.defaults.headers.common.Authorization = `Bearer ${payload.accessToken}`;
        flushQueue(null, payload.accessToken);
        original.headers.Authorization = `Bearer ${payload.accessToken}`;
        return api(original);
      } catch (refreshErr) {
        flushQueue(refreshErr, null);
        localStorage.removeItem(TOKEN_KEYS.access);
        localStorage.removeItem(TOKEN_KEYS.refresh);
        localStorage.removeItem(TOKEN_KEYS.user);
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export function extractErrorMessage(err, fallback = 'Something went wrong') {
  return err?.response?.data?.message || err?.message || fallback;
}

export default api;
