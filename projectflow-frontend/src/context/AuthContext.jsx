import React, { createContext, useContext, useEffect, useState } from 'react';
import { authApi, userApi } from '../api/services';
import { TOKEN_KEYS } from '../api/axiosClient';
import { useTheme } from './ThemeContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(TOKEN_KEYS.user);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);
  const { setTheme } = useTheme();

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEYS.access);
    if (!token) {
      setLoading(false);
      return;
    }
    userApi
      .me()
      .then((profile) => {
        setUser(profile);
        localStorage.setItem(TOKEN_KEYS.user, JSON.stringify(profile));
        if (profile.themePreference) setTheme(profile.themePreference);
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_KEYS.access);
        localStorage.removeItem(TOKEN_KEYS.refresh);
        localStorage.removeItem(TOKEN_KEYS.user);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const persistAuth = (authData) => {
    localStorage.setItem(TOKEN_KEYS.access, authData.accessToken);
    localStorage.setItem(TOKEN_KEYS.refresh, authData.refreshToken);
    localStorage.setItem(TOKEN_KEYS.user, JSON.stringify(authData.user));
    setUser(authData.user);
    if (authData.user?.themePreference) setTheme(authData.user.themePreference);
  };

  const login = async (credentials) => {
    const data = await authApi.login(credentials);
    persistAuth(data);
    return data;
  };

  const loginWithGoogle = async (idToken, accountType) => {
    const data = await authApi.googleLogin(idToken, accountType);
    persistAuth(data);
    return data;
  };

  const register = async (payload) => {
    const data = await authApi.register(payload);
    persistAuth(data);
    return data;
  };

  const logout = async () => {
    const refresh = localStorage.getItem(TOKEN_KEYS.refresh);
    try {
      await authApi.logout(refresh);
    } catch {
      // Clear local session regardless
    }
    localStorage.removeItem(TOKEN_KEYS.access);
    localStorage.removeItem(TOKEN_KEYS.refresh);
    localStorage.removeItem(TOKEN_KEYS.user);
    localStorage.removeItem(TOKEN_KEYS.orgId);
    setUser(null);
  };

  const refreshProfile = async () => {
    const profile = await userApi.me();
    setUser(profile);
    localStorage.setItem(TOKEN_KEYS.user, JSON.stringify(profile));
    return profile;
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, loginWithGoogle, register, persistAuth, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
