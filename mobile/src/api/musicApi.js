import { ENV } from '../config/env';
import { apiClient } from './apiClient';
import { DEFAULT_LOCATION } from '../services/locationStore';
import { openCatalogService } from '../services/openCatalogService';
import { mediaSafety } from '../utils/mediaSafety';

export const musicApi = {
  async getFeatured(limit = 300, location = DEFAULT_LOCATION, options = {}) {
    if (ENV.HAS_REMOTE_BACKEND) {
      try {
        const { data } = await apiClient.get('/tracks/featured', {
          params: {
            limit,
            country: location?.countryCode,
            state: location?.state,
          },
          timeout: 3000,
        });
        const safe = (Array.isArray(data) ? data : [])
          .map((t) => mediaSafety.sanitizeTrack(t, { filterRingtones: true }))
          .filter(Boolean);
        if (safe.length > 0) {
          openCatalogService.cacheTracks(safe);
          return safe;
        }
      } catch {
        // Fallback immediately to open catalog sources.
      }
    }
    return openCatalogService.getLocationTopHits(location, { ...options, targetLimit: limit });
  },

  async search(query, limit = 20, location = DEFAULT_LOCATION) {
    const cleanQuery = mediaSafety.sanitizeText(query, 100, '');
    if (!cleanQuery) return this.getFeatured(300, location);

    if (ENV.HAS_REMOTE_BACKEND) {
      try {
        const { data } = await apiClient.get('/tracks/search', {
          params: {
            q: cleanQuery,
            limit,
            country: location?.countryCode,
            state: location?.state,
          },
          timeout: 3500,
        });
        const safe = (Array.isArray(data) ? data : [])
          .map((t) => mediaSafety.sanitizeTrack(t, { filterRingtones: true }))
          .filter(Boolean);
        if (safe.length > 0) {
          openCatalogService.cacheTracks(safe);
          return safe;
        }
      } catch {
        // Fallback immediately to open catalog search.
      }
    }

    return openCatalogService.searchOpenProviders(cleanQuery, limit, location);
  },

  async getAuthorTopSongs(authorName, subquery = '', location = DEFAULT_LOCATION, limit = 220) {
    return openCatalogService.searchAuthorSongs(authorName, subquery, location, limit);
  },

  async findRelatedNextTrack(finishedTrack, excludedKeys = new Set(), location = DEFAULT_LOCATION) {
    return openCatalogService.findRelatedNextTrack(finishedTrack, excludedKeys, location);
  },

  async buildUpcomingQueue(seedTrack, excludedKeys = new Set(), location = DEFAULT_LOCATION, limit = 8) {
    return openCatalogService.buildUpcomingQueue(seedTrack, excludedKeys, location, limit);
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
          grantedQualityKbps: track.audioQualityKbps || 320,
          adFree: true,
          premiumOnly: false,
        };
      }
    }

    const { data } = await apiClient.get(`/tracks/${track.id}/stream`, {
      params: { quality: 320 },
      timeout: 5000,
    });
    const safeUrl = mediaSafety.validateTrustedAudioUrl(data?.streamUrl);
    if (!safeUrl) {
      throw new Error('Blocked untrusted or invalid audio stream URL.');
    }
    return { ...data, streamUrl: safeUrl };
  },
};
