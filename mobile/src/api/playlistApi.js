import { apiClient } from './apiClient';

export const playlistApi = {
  async getMyPlaylists() {
    const { data } = await apiClient.get('/playlists/me');
    return data;
  },

  async getPlaylist(publicId) {
    const { data } = await apiClient.get(`/playlists/${publicId}`);
    return data;
  },

  async createPlaylist(payload) {
    const { data } = await apiClient.post('/playlists', payload);
    return data;
  },

  async deletePlaylist(publicId) {
    await apiClient.delete(`/playlists/${publicId}`);
  },

  async addTrack(publicId, trackId) {
    const { data } = await apiClient.post(`/playlists/${publicId}/tracks`, { trackId });
    return data;
  },

  async removeTrack(publicId, trackId) {
    const { data } = await apiClient.delete(`/playlists/${publicId}/tracks/${trackId}`);
    return data;
  },
};
