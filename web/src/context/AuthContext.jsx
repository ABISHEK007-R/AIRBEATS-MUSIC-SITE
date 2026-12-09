import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  clearWebTokens,
  getWebRefreshToken,
  setSessionExpiredHandler,
  setWebTokens,
} from '../api/apiClient';
import { webAuthApi } from '../api/adminApi';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [hydrating, setHydrating] = useState(true);

  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null));

    (async () => {
      const refreshToken = getWebRefreshToken();
      if (!refreshToken) {
        setHydrating(false);
        return;
      }
      try {
        const data = await webAuthApi.refresh(refreshToken);
        if (!data.user?.admin && !data.user?.roles?.includes('ROLE_ADMIN')) {
          clearWebTokens();
          setUser(null);
        } else {
          setWebTokens(data.accessToken, data.refreshToken);
          setUser(data.user);
        }
      } catch {
        clearWebTokens();
        setUser(null);
      } finally {
        setHydrating(false);
      }
    })();
  }, []);

  const loginAdmin = useCallback(async (identifier, password) => {
    const data = await webAuthApi.login(identifier, password);
    const isAdmin = Boolean(data.user?.admin || data.user?.roles?.includes('ROLE_ADMIN'));
    if (!isAdmin) {
      try {
        await webAuthApi.logout(data.refreshToken);
      } catch {
        // Ignore cleanup failure
      }
      clearWebTokens();
      throw new Error('ROLE_ADMIN privileges are required for the Web Admin Console. Please use the AirBeats Mobile App.');
    }
    setWebTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = getWebRefreshToken();
    try {
      if (refreshToken) {
        await webAuthApi.logout(refreshToken);
      }
    } catch {
      // Ignore network errors during logout
    } finally {
      clearWebTokens();
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        hydrating,
        isAdminAuthenticated: Boolean(user),
        loginAdmin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useWebAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useWebAuth must be used inside AuthProvider');
  }
  return ctx;
}
