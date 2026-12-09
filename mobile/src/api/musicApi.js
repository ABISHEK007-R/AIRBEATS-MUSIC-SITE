import { apiClient } from './apiClient';
import { guestFallbackStore } from '../services/guestFallbackStore';

export const musicApi = {
  async getFeatured(limit = 20) {
    if (guestFallbackStore.isOfflineGuestActive()) {
      return guestFallbackStore.getFeaturedTracks(limit);
    }
    const { data } = await apiClient.get('/tracks/featured', { params: { limit } });
    return data;
  },

  async search(query, limit = 20) {
    if (guestFallbackStore.isOfflineGuestActive()) {
      return guestFallbackStore.searchTracks(query, limit);
    }
    const { data } = await apiClient.get('/tracks/search', { params: { q: query, limit } });
    return data;
  },

  async getStreamAccess(trackId, quality) {
    if (guestFallbackStore.isOfflineGuestActive()) {
      return guestFallbackStore.getStreamAccess(trackId);
    }
    const { data } = await apiClient.get(`/tracks/${trackId}/stream`, {
      params: quality ? { quality } : undefined,
    });
    return data;
  },
};
