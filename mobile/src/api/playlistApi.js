import { apiClient } from './apiClient';
import { openCatalogService } from '../services/openCatalogService';
import { secureTokenStorage } from '../services/secureTokenStorage';

async function hasBackendSession() {
  const token = await secureTokenStorage.getAccessToken();
  return Boolean(token);
}

export const playlistApi = {
  async getMyPlaylists() {
    if (await hasBackendSession()) {
      try {
        const { data } = await apiClient.get('/playlists/me');
        return data;
      } catch {
        // Fallback to local device playlists seamlessly.
      }
    }
    return openCatalogService.getPlaylists();
  },

  async getPlaylist(publicId) {
    if ((await hasBackendSession()) && !String(publicId).startsWith('local-')) {
      try {
        const { data } = await apiClient.get(`/playlists/${publicId}`);
        return data;
      } catch {
        // Fallback to local device playlist.
      }
    }
    return openCatalogService.getPlaylist(publicId);
  },

  async createPlaylist(payload) {
    if (await hasBackendSession()) {
      try {
        const { data } = await apiClient.post('/playlists', payload);
        return data;
      } catch {
        // Fallback to local device playlist.
      }
    }
    return openCatalogService.createPlaylist(payload);
  },

  async renamePlaylist(publicId, payload) {
    if ((await hasBackendSession()) && !String(publicId).startsWith('local-')) {
      try {
        const { data } = await apiClient.put(`/playlists/${publicId}`, payload);
        return data;
      } catch {
        // Fallback to local device playlist.
      }
    }
    return openCatalogService.renamePlaylist(publicId, payload);
  },

  async deletePlaylist(publicId) {
    if ((await hasBackendSession()) && !String(publicId).startsWith('local-')) {
      try {
        await apiClient.delete(`/playlists/${publicId}`);
        return;
      } catch {
        // Fallback to local device playlist.
      }
    }
    return openCatalogService.deletePlaylist(publicId);
  },

  async addTrack(publicId, track) {
    const trackId = typeof track === 'object' ? track.id : track;
    if ((await hasBackendSession()) && !String(publicId).startsWith('local-')) {
      try {
        const { data } = await apiClient.post(`/playlists/${publicId}/tracks`, { trackId });
        return data;
      } catch {
        // Fallback to local device playlist.
      }
    }
    return openCatalogService.addTrack(publicId, track);
  },

  async removeTrack(publicId, trackId) {
    if ((await hasBackendSession()) && !String(publicId).startsWith('local-')) {
      try {
        const { data } = await apiClient.delete(`/playlists/${publicId}/tracks/${trackId}`);
        return data;
      } catch {
        // Fallback to local device playlist.
      }
    }
    return openCatalogService.removeTrack(publicId, trackId);
  },
};
