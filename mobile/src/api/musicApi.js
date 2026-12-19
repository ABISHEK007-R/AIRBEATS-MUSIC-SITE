import { ENV } from '../config/env';
import { apiClient } from './apiClient';
import { DEFAULT_LOCATION } from '../services/locationStore';
import { networkHealthService } from '../services/networkHealthService';
import { offlineDownloadManager } from '../services/offlineDownloadManager';
import { openCatalogService } from '../services/openCatalogService';
import { mediaSafety } from '../utils/mediaSafety';

export const musicApi = {
  async getFeatured(limit = 300, location = DEFAULT_LOCATION, options = {}) {
    await networkHealthService.refreshConnectivity().catch(() => {});
    if (ENV.HAS_REMOTE_BACKEND && !networkHealthService.isOffline) {
      try {
        const { data } = await apiClient.get('/tracks/featured', {
          params: {
            limit,
            country: location?.countryCode,
            state: location?.state,
          },
          timeout: networkHealthService.getHttpTimeoutMs(3000),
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

  async search(query, limit = 20, location = DEFAULT_LOCATION, options = {}) {
    const cleanQuery = mediaSafety.sanitizeText(query, 100, '');
    if (!cleanQuery) return this.getFeatured(300, location);

    await networkHealthService.refreshConnectivity().catch(() => {});
    if (networkHealthService.isOffline) {
      return openCatalogService.searchOfflineLibrary(cleanQuery, limit);
    }

    if (ENV.HAS_REMOTE_BACKEND) {
      try {
        const { data } = await apiClient.get('/tracks/search', {
          params: {
            q: cleanQuery,
            limit,
            country: location?.countryCode,
            state: location?.state,
          },
          timeout: networkHealthService.getHttpTimeoutMs(3500),
          signal: options?.signal,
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

    return openCatalogService.searchOpenProviders(cleanQuery, limit, location, options);
  },

  async getAuthorTopSongs(authorName, subquery = '', location = DEFAULT_LOCATION, limit = 220) {
    return openCatalogService.searchAuthorSongs(authorName, subquery, location, limit);
  },

  async findRelatedNextTrack(finishedTrack, excludedKeys = new Set(), location = DEFAULT_LOCATION, options = {}) {
    return openCatalogService.findRelatedNextTrack(finishedTrack, excludedKeys, location, options);
  },

  async buildUpcomingQueue(seedTrack, excludedKeys = new Set(), location = DEFAULT_LOCATION, limit = 8, options = {}) {
    return openCatalogService.buildUpcomingQueue(seedTrack, excludedKeys, location, limit, options);
  },

  async getStreamAccess(track, { offlineOnly = false } = {}) {
    // Always prefer verified offline downloaded file first for zero-latency offline & slow-kbps playback
    const localUri = await offlineDownloadManager.getVerifiedLocalUri(track).catch(() => null);
    if (localUri) {
      return {
        trackId: track.id,
        title: track.title,
        artistName: track.artistName,
        streamUrl: localUri,
        isLocalOffline: true,
        grantedQualityKbps: track.audioQualityKbps || 320,
        adFree: true,
        premiumOnly: false,
      };
    }

    if (offlineOnly) {
      throw new Error(`Offline queue locked — "${track?.title || 'this song'}" is not downloaded.`);
    }

    await networkHealthService.refreshConnectivity().catch(() => {});
    if (networkHealthService.isOffline) {
      throw new Error(`Offline — "${track?.title || 'this song'}" is not downloaded yet.`);
    }

    if (track?.playbackUrl) {
      const verified = await openCatalogService.verifyStreamUrl(track.playbackUrl);
      if (verified) {
        return {
          trackId: track.id,
          title: track.title,
          artistName: track.artistName,
          streamUrl: verified,
          isLocalOffline: false,
          grantedQualityKbps: track.audioQualityKbps || 320,
          adFree: true,
          premiumOnly: false,
        };
      }
    }

    if (!ENV.HAS_REMOTE_BACKEND) {
      throw new Error('Unable to resolve trusted stream for this track.');
    }

    const { data } = await apiClient.get(`/tracks/${track.id}/stream`, {
      params: { quality: 320 },
      timeout: networkHealthService.getHttpTimeoutMs(5000),
    });
    const safeUrl = mediaSafety.validateTrustedAudioUrl(data?.streamUrl);
    if (!safeUrl) {
      throw new Error('Blocked untrusted or invalid audio stream URL.');
    }
    return { ...data, streamUrl: safeUrl, isLocalOffline: false };
  },
};
