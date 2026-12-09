import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { registerSessionExpiredHandler } from '../api/apiClient';
import { authApi } from '../api/authApi';
import { secureTokenStorage } from '../services/secureTokenStorage';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isHydrating, setIsHydrating] = useState(true);
  const [adminPreviewListenerMode, setAdminPreviewListenerMode] = useState(false);

  const clearSession = useCallback(async () => {
    await secureTokenStorage.clearTokens();
    setUser(null);
    setAdminPreviewListenerMode(false);
  }, []);

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      setUser(null);
      setAdminPreviewListenerMode(false);
    });

    (async () => {
      try {
        const token = await secureTokenStorage.getAccessToken();
        if (token) {
          const profile = await authApi.me();
          setUser(profile);
        }
      } catch {
        await clearSession();
      } finally {
        setIsHydrating(false);
      }
    })();
  }, [clearSession]);

  const login = useCallback(async (identifier, password) => {
    const data = await authApi.login({ identifier, password });
    await secureTokenStorage.saveTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    setAdminPreviewListenerMode(false);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await authApi.register(payload);
    await secureTokenStorage.saveTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    setAdminPreviewListenerMode(false);
    return data.user;
  }, []);

  const refreshProfile = useCallback(async () => {
    const profile = await authApi.me();
    setUser(profile);
    return profile;
  }, []);

  const logout = useCallback(async () => {
    try {
      const refreshToken = await secureTokenStorage.getRefreshToken();
      if (refreshToken) {
        await authApi.logout(refreshToken);
      }
    } catch {
      // Clear local secure storage even if network call fails.
    } finally {
      await clearSession();
    }
  }, [clearSession]);

  const isAdmin = Boolean(user?.admin || user?.roles?.includes('ROLE_ADMIN'));
  const isPremium = Boolean(user?.premium || user?.roles?.includes('ROLE_PREMIUM_USER') || isAdmin);

  return (
    <AuthContext.Provider
      value={{
        user,
        isHydrating,
        isAuthenticated: Boolean(user),
        isAdmin,
        isPremium,
        adminPreviewListenerMode,
        setAdminPreviewListenerMode,
        login,
        register,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
