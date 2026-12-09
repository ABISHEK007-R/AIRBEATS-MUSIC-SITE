import { apiClient } from './apiClient';
import { openCatalogService } from '../services/openCatalogService';
import { DEFAULT_LOCATION } from '../services/locationStore';
import { mediaSafety } from '../utils/mediaSafety';

export const musicApi = {
  async getFeatured(limit = 10, location = DEFAULT_LOCATION) {
    try {
      const { data } = await apiClient.get('/tracks/featured', {
        params: {
          limit,
          country: location?.countryCode,
          state: location?.state,
        },
        timeout: 4500,
      });
      const safe = (Array.isArray(data) ? data : [])
        .map((t) => mediaSafety.sanitizeTrack(t, { filterRingtones: true }))
        .filter(Boolean);
      if (safe.length > 0) {
        openCatalogService.cacheTracks(safe);
        return safe;
      }
    } catch {
      // Fallback to direct location-aware Top 10 open sources when backend is offline.
    }
    return openCatalogService.getLocationTop10(location);
  },

  async search(query, limit = 20, location = DEFAULT_LOCATION) {
    const cleanQuery = mediaSafety.sanitizeText(query, 100, '');
    if (!cleanQuery) return this.getFeatured(10, location);

    try {
      const { data } = await apiClient.get('/tracks/search', {
        params: {
          q: cleanQuery,
          limit,
          country: location?.countryCode,
          state: location?.state,
        },
        timeout: 6500,
      });
      const safe = (Array.isArray(data) ? data : [])
        .map((t) => mediaSafety.sanitizeTrack(t, { filterRingtones: true }))
        .filter(Boolean);
      if (safe.length > 0) {
        openCatalogService.cacheTracks(safe);
        return safe;
      }
    } catch {
      // Fall back to direct validated ringtone-free search when backend is offline.
    }

    return openCatalogService.searchOpenProviders(cleanQuery, limit, location);
  },

  async getStreamAccess(track) {
    if (track?.playbackUrl) {
      const verified = await openCatalogService.verifyStreamUrl(track.playbackUrl);
      if (verified) {
        return {
          trackId: track.id,
          title: track.title,
          artistName: track.artistName,
          streamUrl: verified,
          grantedQualityKbps: 320,
          adFree: true,
          premiumOnly: false,
        };
      }
    }

    const { data } = await apiClient.get(`/tracks/${track.id}/stream`, {
      params: { quality: 320 },
      timeout: 7000,
    });
    const safeUrl = mediaSafety.validateTrustedAudioUrl(data?.streamUrl);
    if (!safeUrl) {
      throw new Error('Blocked untrusted or invalid audio stream URL.');
    }
    return { ...data, streamUrl: safeUrl };
  },
};
