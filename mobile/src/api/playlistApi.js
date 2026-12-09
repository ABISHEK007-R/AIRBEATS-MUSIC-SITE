import { apiClient } from './apiClient';
import { guestFallbackStore } from '../services/guestFallbackStore';

export const playlistApi = {
  async getMyPlaylists() {
    if (guestFallbackStore.isOfflineGuestActive()) {
      return guestFallbackStore.getPlaylists();
    }
    const { data } = await apiClient.get('/playlists/me');
    return data;
  },

  async getPlaylist(publicId) {
    if (guestFallbackStore.isOfflineGuestActive()) {
      return guestFallbackStore.getPlaylist(publicId);
    }
    const { data } = await apiClient.get(`/playlists/${publicId}`);
    return data;
  },

  async createPlaylist(payload) {
    if (guestFallbackStore.isOfflineGuestActive()) {
      return guestFallbackStore.createPlaylist(payload);
    }
    const { data } = await apiClient.post('/playlists', payload);
    return data;
  },

  async deletePlaylist(publicId) {
    if (guestFallbackStore.isOfflineGuestActive()) {
      guestFallbackStore.deletePlaylist(publicId);
      return;
    }
    await apiClient.delete(`/playlists/${publicId}`);
  },

  async addTrack(publicId, trackId) {
    if (guestFallbackStore.isOfflineGuestActive()) {
      return guestFallbackStore.addTrack(publicId, trackId);
    }
    const { data } = await apiClient.post(`/playlists/${publicId}/tracks`, { trackId });
    return data;
  },

  async removeTrack(publicId, trackId) {
    if (guestFallbackStore.isOfflineGuestActive()) {
      return guestFallbackStore.removeTrack(publicId, trackId);
    }
    const { data } = await apiClient.delete(`/playlists/${publicId}/tracks/${trackId}`);
    return data;
  },
};
