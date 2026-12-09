import { apiClient } from './apiClient';

export const webAuthApi = {
  async login(identifier, password) {
    const { data } = await apiClient.post('/auth/login', { identifier, password });
    return data;
  },
  async refresh(refreshToken) {
    const { data } = await apiClient.post('/auth/refresh', { refreshToken });
    return data;
  },
  async logout(refreshToken) {
    await apiClient.post('/auth/logout', { refreshToken });
  },
};

export const webAdminApi = {
  async getMetrics() {
    const { data } = await apiClient.get('/admin/metrics');
    return data;
  },
  async listUsers(page = 0, size = 30) {
    const { data } = await apiClient.get('/admin/users', { params: { page, size } });
    return data;
  },
  async updateUserTier(publicId, premium, admin) {
    const payload = admin !== undefined ? { premium, admin } : { premium };
    const { data } = await apiClient.patch(`/admin/users/${publicId}/tier`, payload);
    return data;
  },
  async updateUserStatus(publicId, active, unlock = false) {
    const { data } = await apiClient.patch(`/admin/users/${publicId}/status`, { active, unlock });
    return data;
  },
  async listTracks(page = 0, size = 30) {
    const { data } = await apiClient.get('/admin/tracks', { params: { page, size } });
    return data;
  },
  async createTrack(payload) {
    const { data } = await apiClient.post('/admin/tracks', payload);
    return data;
  },
  async deleteTrack(trackId) {
    await apiClient.delete(`/admin/tracks/${trackId}`);
  },
  async listAuditLogs(severity, page = 0, size = 30) {
    const { data } = await apiClient.get('/admin/audit-logs', {
      params: { ...(severity ? { severity } : {}), page, size },
    });
    return data;
  },
};
