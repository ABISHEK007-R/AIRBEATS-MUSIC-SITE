import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { registerSessionExpiredHandler } from '../api/apiClient';
import { authApi } from '../api/authApi';
import { guestFallbackStore } from '../services/guestFallbackStore';
import { secureTokenStorage } from '../services/secureTokenStorage';

const AuthContext = createContext(null);

const OFFLINE_GUEST_USER = {
  publicId: 'offline-guest',
  username: 'guest_listener',
  email: 'Guest Session (Local Preview)',
  displayName: 'Guest Listener',
  roles: ['ROLE_USER'],
  primaryRole: 'ROLE_USER',
  premium: false,
  admin: false,
  guest: true,
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isHydrating, setIsHydrating] = useState(true);
  const [adminPreviewListenerMode, setAdminPreviewListenerMode] = useState(false);

  const clearSession = useCallback(async () => {
    guestFallbackStore.setOfflineGuestActive(false);
    await secureTokenStorage.clearTokens();
    setUser(null);
    setAdminPreviewListenerMode(false);
  }, []);

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      guestFallbackStore.setOfflineGuestActive(false);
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
    guestFallbackStore.setOfflineGuestActive(false);
    const data = await authApi.login({ identifier, password });
    await secureTokenStorage.saveTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    setAdminPreviewListenerMode(false);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    guestFallbackStore.setOfflineGuestActive(false);
    const data = await authApi.register(payload);
    await secureTokenStorage.saveTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    setAdminPreviewListenerMode(false);
    return data.user;
  }, []);

  const continueAsGuest = useCallback(async () => {
    try {
      const data = await authApi.continueAsGuest();
      guestFallbackStore.setOfflineGuestActive(false);
      await secureTokenStorage.saveTokens(data.accessToken, data.refreshToken);
      setUser(data.user);
      setAdminPreviewListenerMode(false);
      return data.user;
    } catch (err) {
      // If the backend server is not yet reachable (e.g. standalone APK testing),
      // seamlessly start an offline-capable guest session instead of blocking entry.
      if (!err.response) {
        await secureTokenStorage.clearTokens();
        guestFallbackStore.setOfflineGuestActive(true);
        setUser(OFFLINE_GUEST_USER);
        setAdminPreviewListenerMode(false);
        return OFFLINE_GUEST_USER;
      }
      throw err;
    }
  }, []);

  const upgradeGuestAccount = useCallback(async (payload) => {
    if (guestFallbackStore.isOfflineGuestActive()) {
      return register(payload);
    }
    const data = await authApi.upgradeGuest(payload);
    await secureTokenStorage.saveTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    return data.user;
  }, [register]);

  const refreshProfile = useCallback(async () => {
    if (guestFallbackStore.isOfflineGuestActive()) {
      return OFFLINE_GUEST_USER;
    }
    const profile = await authApi.me();
    setUser(profile);
    return profile;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (!guestFallbackStore.isOfflineGuestActive()) {
        const refreshToken = await secureTokenStorage.getRefreshToken();
        if (refreshToken) {
          await authApi.logout(refreshToken);
        }
      }
    } catch {
      // Clear local secure storage even if network call fails.
    } finally {
      await clearSession();
    }
  }, [clearSession]);

  const isAdmin = Boolean(user?.admin || user?.roles?.includes('ROLE_ADMIN'));
  const isPremium = Boolean(user?.premium || user?.roles?.includes('ROLE_PREMIUM_USER') || isAdmin);
  const isGuest = Boolean(user?.guest);

  return (
    <AuthContext.Provider
      value={{
        user,
        isHydrating,
        isAuthenticated: Boolean(user),
        isAdmin,
        isPremium,
        isGuest,
        adminPreviewListenerMode,
        setAdminPreviewListenerMode,
        login,
        register,
        continueAsGuest,
        upgradeGuestAccount,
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
