import { apiClient } from './apiClient';

export const adminApi = {
  async getMetrics() {
    const { data } = await apiClient.get('/admin/metrics');
    return data;
  },

  async listUsers(page = 0, size = 25) {
    const { data } = await apiClient.get('/admin/users', { params: { page, size } });
    return data;
  },

  async updateUserTier(publicId, premium) {
    const { data } = await apiClient.patch(`/admin/users/${publicId}/tier`, { premium });
    return data;
  },

  async updateUserStatus(publicId, active, unlock = false) {
    const { data } = await apiClient.patch(`/admin/users/${publicId}/status`, { active, unlock });
    return data;
  },

  async createTrack(payload) {
    const { data } = await apiClient.post('/admin/tracks', payload);
    return data;
  },
};
