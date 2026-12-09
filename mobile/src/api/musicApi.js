import { apiClient } from './apiClient';

export const musicApi = {
  async getFeatured(limit = 20) {
    const { data } = await apiClient.get('/tracks/featured', { params: { limit } });
    return data;
  },

  async search(query, limit = 20) {
    const { data } = await apiClient.get('/tracks/search', { params: { q: query, limit } });
    return data;
  },

  async getStreamAccess(trackId, quality) {
    const { data } = await apiClient.get(`/tracks/${trackId}/stream`, {
      params: quality ? { quality } : undefined,
    });
    return data;
  },
};
