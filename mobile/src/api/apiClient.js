import axios from 'axios';
import { ENV } from '../config/env';
import { secureTokenStorage } from '../services/secureTokenStorage';

let onSessionExpiredCallback = null;
let refreshPromise = null;

export function registerSessionExpiredHandler(cb) {
  onSessionExpiredCallback = cb;
}

export const apiClient = axios.create({
  baseURL: ENV.API_BASE_URL,
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

apiClient.interceptors.request.use(async (config) => {
  const token = await secureTokenStorage.getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;

    const isAuthEndpoint =
      originalRequest?.url?.includes('/auth/login') ||
      originalRequest?.url?.includes('/auth/register') ||
      originalRequest?.url?.includes('/auth/refresh') ||
      originalRequest?.url?.includes('/auth/forgot-password') ||
      originalRequest?.url?.includes('/auth/reset-password');

    if (status === 401 && !originalRequest?._retry && !isAuthEndpoint) {
      originalRequest._retry = true;

      try {
        if (!refreshPromise) {
          refreshPromise = (async () => {
            const refreshToken = await secureTokenStorage.getRefreshToken();
            if (!refreshToken) {
              throw new Error('Missing refresh token');
            }
            const res = await axios.post(`${ENV.API_BASE_URL}/auth/refresh`, {
              refreshToken,
            });
            const { accessToken, refreshToken: nextRefresh } = res.data;
            await secureTokenStorage.saveTokens(accessToken, nextRefresh);
            return accessToken;
          })().finally(() => {
            refreshPromise = null;
          });
        }

        const freshAccessToken = await refreshPromise;
        originalRequest.headers.Authorization = `Bearer ${freshAccessToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        await secureTokenStorage.clearTokens();
        if (onSessionExpiredCallback) {
          onSessionExpiredCallback();
        }
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);
