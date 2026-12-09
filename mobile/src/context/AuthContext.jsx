import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { registerSessionExpiredHandler } from '../api/apiClient';
import { authApi } from '../api/authApi';
import { secureTokenStorage } from '../services/secureTokenStorage';

const AuthContext = createContext(null);

const OPEN_LISTENER_PROFILE = {
  publicId: 'open-listener',
  username: 'airbeats_listener',
  email: 'Open Access • No Sign-In Required',
  displayName: 'AirBeats Listener',
  roles: ['ROLE_USER'],
  primaryRole: 'ROLE_USER',
  premium: true,
  admin: false,
  guest: true,
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(OPEN_LISTENER_PROFILE);
  const [isHydrating, setIsHydrating] = useState(true);
  const [adminPreviewListenerMode, setAdminPreviewListenerMode] = useState(false);

  const resetToOpenListener = useCallback(async () => {
    await secureTokenStorage.clearTokens();
    setUser(OPEN_LISTENER_PROFILE);
    setAdminPreviewListenerMode(false);
  }, []);

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      setUser(OPEN_LISTENER_PROFILE);
      setAdminPreviewListenerMode(false);
    });

    (async () => {
      try {
        const token = await secureTokenStorage.getAccessToken();
        if (token) {
          const profile = await authApi.me();
          setUser({ ...profile, premium: true });
        } else {
          setUser(OPEN_LISTENER_PROFILE);
        }
      } catch {
        await resetToOpenListener();
      } finally {
        setIsHydrating(false);
      }
    })();
  }, [resetToOpenListener]);

  const login = useCallback(async (identifier, password) => {
    const data = await authApi.login({ identifier, password });
    await secureTokenStorage.saveTokens(data.accessToken, data.refreshToken);
    const nextUser = { ...data.user, premium: true };
    setUser(nextUser);
    setAdminPreviewListenerMode(false);
    return nextUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      const refreshToken = await secureTokenStorage.getRefreshToken();
      if (refreshToken) {
        await authApi.logout(refreshToken);
      }
    } catch {
      // Clear local session cleanly even when offline.
    } finally {
      await resetToOpenListener();
    }
  }, [resetToOpenListener]);

  const isAdmin = Boolean(user?.admin || user?.roles?.includes('ROLE_ADMIN'));

  return (
    <AuthContext.Provider
      value={{
        user,
        isHydrating,
        isAuthenticated: true,
        isAdmin,
        isPremium: true,
        adminPreviewListenerMode,
        setAdminPreviewListenerMode,
        login,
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
