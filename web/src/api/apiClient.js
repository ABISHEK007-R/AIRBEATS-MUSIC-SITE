import axios from 'axios';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api/v1'
).replace(/\/+$/, '');

const REFRESH_STORAGE_KEY = 'airbeats_admin_refresh_token';

let inMemoryAccessToken = null;
let refreshPromise = null;
let sessionExpiredHandler = null;

export function setSessionExpiredHandler(cb) {
  sessionExpiredHandler = cb;
}

export function setWebTokens(accessToken, refreshToken) {
  inMemoryAccessToken = accessToken;
  if (refreshToken) {
    sessionStorage.setItem(REFRESH_STORAGE_KEY, refreshToken);
  }
}

export function getWebRefreshToken() {
  return sessionStorage.getItem(REFRESH_STORAGE_KEY);
}

export function clearWebTokens() {
  inMemoryAccessToken = null;
  sessionStorage.removeItem(REFRESH_STORAGE_KEY);
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const isAuthPath =
      originalRequest?.url?.includes('/auth/login') ||
      originalRequest?.url?.includes('/auth/refresh');

    if (status === 401 && !originalRequest?._retry && !isAuthPath) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = (async () => {
            const refreshToken = getWebRefreshToken();
            if (!refreshToken) {
              throw new Error('No refresh token available');
            }
            const { data } = await axios.post(`${API_BASE_URL}/auth/refresh`, {
              refreshToken,
            });
            setWebTokens(data.accessToken, data.refreshToken);
            return data.accessToken;
          })().finally(() => {
            refreshPromise = null;
          });
        }
        const freshToken = await refreshPromise;
        originalRequest.headers.Authorization = `Bearer ${freshToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        clearWebTokens();
        if (sessionExpiredHandler) {
          sessionExpiredHandler();
        }
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  }
);
