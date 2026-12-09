import { apiClient } from './apiClient';
import { openCatalogService } from '../services/openCatalogService';
import { mediaSafety } from '../utils/mediaSafety';

export const musicApi = {
  async getFeatured(limit = 20) {
    try {
      const { data } = await apiClient.get('/tracks/featured', {
        params: { limit },
        timeout: 4500,
      });
      const safe = (Array.isArray(data) ? data : [])
        .map((t) => mediaSafety.sanitizeTrack(t))
        .filter(Boolean);
      if (safe.length > 0) {
        openCatalogService.cacheTracks(safe);
        return safe;
      }
    } catch {
      // Fallback to open starter tracks if backend is offline.
    }
    return openCatalogService.getFeaturedTracks(limit);
  },

  async search(query, limit = 20) {
    const cleanQuery = mediaSafety.sanitizeText(query, 100, '');
    if (!cleanQuery) return this.getFeatured(limit);

    try {
      const { data } = await apiClient.get('/tracks/search', {
        params: { q: cleanQuery, limit },
        timeout: 5500,
      });
      const safe = (Array.isArray(data) ? data : [])
        .map((t) => mediaSafety.sanitizeTrack(t))
        .filter(Boolean);
      if (safe.length > 0) {
        openCatalogService.cacheTracks(safe);
        return safe;
      }
    } catch {
      // Fall back to direct validated iTunes open search when backend is offline.
    }

    return openCatalogService.searchOpenProviders(cleanQuery, limit);
  },

  async getStreamAccess(track) {
    const directSafeUrl = mediaSafety.validateTrustedAudioUrl(track?.playbackUrl);
    if (directSafeUrl) {
      return {
        trackId: track.id,
        title: track.title,
        artistName: track.artistName,
        streamUrl: directSafeUrl,
        grantedQualityKbps: 320,
        adFree: true,
        premiumOnly: false,
      };
    }

    const { data } = await apiClient.get(`/tracks/${track.id}/stream`, {
      params: { quality: 320 },
    });
    const safeUrl = mediaSafety.validateTrustedAudioUrl(data?.streamUrl);
    if (!safeUrl) {
      throw new Error('Blocked untrusted or invalid audio stream URL.');
    }
    return { ...data, streamUrl: safeUrl };
  },
};
