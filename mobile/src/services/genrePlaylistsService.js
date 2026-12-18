import * as FileSystem from 'expo-file-system';
import { genrePlaylistRegistry } from '../core/genreRegistry';
import { mediaSafety } from '../utils/mediaSafety';
import {
  detectTrackLanguage,
  evaluateGenrePurity,
  trackMatchesAllowedLanguages,
} from '../utils/trackIntelligence';
import {
  DEFAULT_LOCATION,
  getStateLanguageProfile,
} from './locationStore';
import { networkHealthService } from './networkHealthService';
import {
  extractPrimaryArtist,
  getBaseSongKey,
  openCatalogService,
} from './openCatalogService';

export { genrePlaylistRegistry };

const GENRE_CACHE_FILE = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_genre_playlists_v3.json`
  : null;

const GENRE_CACHE_SCHEMA_VERSION = 4;
const MIN_GENRE_TRACKS = 50;
const TARGET_GENRE_TRACKS = 75;
const MAX_GENRE_TRACKS = 100;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

function isTamilTrackOrMix(track) {
  if (!track || typeof track !== 'object') return false;
  const lang = String(track.language || '').toLowerCase();
  if (lang === 'tamil') return true;
  if (detectTrackLanguage(track) === 'tamil') return true;
  const metaText = `${track.title || ''} ${track.albumName || ''} ${track.genre || ''} ${track._sourceQuery || ''}`;
  return /[\u0B80-\u0BFF]|\b(tamil|kollywood)\b/i.test(metaText);
}

function stripTamilFromLanguages(allowedLanguages = []) {
  return (Array.isArray(allowedLanguages) ? allowedLanguages : [])
    .map((l) => String(l || '').toLowerCase().trim())
    .filter((l) => l && l !== 'tamil');
}

let memoryCache = {};
let cacheLoaded = false;

function getLocationKey(location = DEFAULT_LOCATION) {
  const cc = (location?.countryCode || 'IN').toUpperCase();
  const st = String(location?.state || 'default').toLowerCase().trim();
  return `${cc}|${st}`;
}

async function loadDiskCache() {
  if (cacheLoaded) return memoryCache;
  cacheLoaded = true;
  if (!GENRE_CACHE_FILE) return memoryCache;
  try {
    const info = await FileSystem.getInfoAsync(GENRE_CACHE_FILE);
    if (!info.exists) return memoryCache;
    const raw = await FileSystem.readAsStringAsync(GENRE_CACHE_FILE);
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      memoryCache = parsed;
    }
  } catch {
    // Keep empty cache cleanly
  }
  return memoryCache;
}

async function saveDiskCache() {
  if (!GENRE_CACHE_FILE) return;
  try {
    await FileSystem.writeAsStringAsync(GENRE_CACHE_FILE, JSON.stringify(memoryCache));
  } catch {
    // Non-fatal
  }
}

function collectGenreCovers(tracks = []) {
  const seen = new Set();
  const out = [];
  for (const t of tracks) {
    if (out.length >= 4) break;
    const url = t?.albumArtUrl;
    if (typeof url === 'string' && url.startsWith('https://') && !seen.has(url)) {
      seen.add(url);
      out.push(url);
    }
  }
  return out;
}

export const genrePlaylistsService = {
  getGenreDefinitions(location = DEFAULT_LOCATION) {
    const locKey = getLocationKey(location);
    const langProfile = getStateLanguageProfile(location);
    const nonTamilAllowed = stripTamilFromLanguages(langProfile.languages);
    // Remove Tamil genre mix playlists/entries cleanly
    if (langProfile.primaryLanguage === 'tamil' || nonTamilAllowed.length === 0) {
      return [];
    }
    const cachedBucket = memoryCache[locKey] || {};
    return genrePlaylistRegistry.getAll().map((spec) => {
      const saved = cachedBucket[spec.id];
      const isCurrentSchema = saved?.schemaVersion === GENRE_CACHE_SCHEMA_VERSION;
      const rawTracks = isCurrentSchema && Array.isArray(saved?.tracks) ? saved.tracks : [];
      const tracks = rawTracks.filter(
        (t) => !isTamilTrackOrMix(t) && trackMatchesAllowedLanguages(t, nonTamilAllowed)
      );
      const coverUrls = collectGenreCovers(tracks);
      return {
        ...spec,
        languageLabel: langProfile.displayLanguage,
        allowedLanguages: nonTamilAllowed,
        locationLabel: `${langProfile.state} (${langProfile.displayLanguage})`,
        trackCount: tracks.length || TARGET_GENRE_TRACKS,
        tracks,
        coverUrls,
        coverImageUrl: coverUrls[0] || null,
      };
    });
  },

  async loadCachedGenresForLocation(location = DEFAULT_LOCATION) {
    await loadDiskCache();
    return this.getGenreDefinitions(location);
  },

  async getGenrePlaylistTracks(
    genreId,
    location = DEFAULT_LOCATION,
    { forceRefresh = false, desiredCount = 75 } = {}
  ) {
    await loadDiskCache();
    const spec = genrePlaylistRegistry.getById(genreId);
    if (!spec) {
      throw new Error('Genre playlist not found.');
    }

    const langProfile = getStateLanguageProfile(location);
    const nonTamilAllowed = stripTamilFromLanguages(langProfile.languages);
    if (langProfile.primaryLanguage === 'tamil' || nonTamilAllowed.length === 0) {
      return {
        ...spec,
        languageLabel: langProfile.displayLanguage,
        tracks: [],
        coverUrls: [],
        coverImageUrl: null,
      };
    }

    const cap = Math.min(MAX_GENRE_TRACKS, Math.max(MIN_GENRE_TRACKS, Number(desiredCount) || TARGET_GENRE_TRACKS));
    const locKey = getLocationKey(location);
    if (!memoryCache[locKey]) memoryCache[locKey] = {};
    const existing = memoryCache[locKey][spec.id];

    const validCachedTracks =
      existing?.schemaVersion === GENRE_CACHE_SCHEMA_VERSION && Array.isArray(existing.tracks)
        ? existing.tracks.filter(
            (t) => !isTamilTrackOrMix(t) && trackMatchesAllowedLanguages(t, nonTamilAllowed)
          )
        : [];

    if (
      !forceRefresh &&
      validCachedTracks.length >= MIN_GENRE_TRACKS &&
      Date.now() - (existing?.updatedAtMs || 0) < CACHE_TTL_MS
    ) {
      openCatalogService.cacheTracks(validCachedTracks);
      const sliced = validCachedTracks.slice(0, cap);
      const coverUrls = collectGenreCovers(sliced);
      return {
        ...spec,
        languageLabel: langProfile.displayLanguage,
        tracks: sliced,
        coverUrls,
        coverImageUrl: coverUrls[0] || null,
      };
    }

    await networkHealthService.refreshConnectivity().catch(() => {});
    const cc = (langProfile.countryCode || 'IN').toUpperCase();
    const stateTag = location?.musicTag || `${langProfile.displayLanguage} hits`;
    const allowedLanguages = nonTamilAllowed;

    const candidates = [];
    if (!networkHealthService.isOffline) {
      const queries = spec.buildQueries(langProfile, stateTag);
      const rawBatch = await openCatalogService.fetchGenreCandidateTracks(queries, cc, {
        pagesPerQuery: 3,
        perPage: 40,
        audiusQuery: allowedLanguages.includes('english') ? spec.audiusQuery : '',
      });
      candidates.push(...rawBatch);
    }

    const strictMatched = [];
    const seenStrict = new Set();

    for (const item of candidates) {
      if (!item || strictMatched.length >= cap * 2) break;
      const safe = mediaSafety.sanitizeTrack(item, { filterRingtones: true });
      if (!safe) continue;
      if (isTamilTrackOrMix({ ...safe, _sourceQuery: item._sourceQuery })) continue;
      if (mediaSafety.hasUnoriginalModifier(safe.title, '')) continue;
      if (!trackMatchesAllowedLanguages(safe, allowedLanguages)) continue;

      const purity = evaluateGenrePurity({ ...safe, _sourceQuery: item._sourceQuery }, spec);
      if (!purity.allowed) continue;

      const baseKey = `${getBaseSongKey(safe.title)}|${extractPrimaryArtist(safe.artistName).toLowerCase()}`;
      if (!baseKey || seenStrict.has(baseKey)) continue;
      seenStrict.add(baseKey);
      strictMatched.push({
        ...safe,
        genre: spec.title,
        genreId: spec.id,
        mood: safe.mood || spec.primaryMood || safe.genre,
        _purityScore: purity.score,
      });
    }

    // Never mix non-genre or Tamil tracks! Sort strictly matched state-language tracks
    strictMatched.sort((a, b) => {
      const aPrimary = detectTrackLanguage(a) === langProfile.primaryLanguage ? 1 : 0;
      const bPrimary = detectTrackLanguage(b) === langProfile.primaryLanguage ? 1 : 0;
      if (aPrimary !== bPrimary) return bPrimary - aPrimary;
      const pDiff = (b._purityScore || 0) - (a._purityScore || 0);
      if (pDiff !== 0) return pDiff;
      return (b.popularityScore || 65) - (a.popularityScore || 65);
    });

    const finalTracks = strictMatched.slice(0, cap).map(({ _purityScore, ...cleanTrack }) => cleanTrack);

    if (finalTracks.length > 0) {
      openCatalogService.cacheTracks(finalTracks);
      memoryCache[locKey][spec.id] = {
        schemaVersion: GENRE_CACHE_SCHEMA_VERSION,
        updatedAtMs: Date.now(),
        tracks: finalTracks,
      };
      await saveDiskCache();
    } else if (validCachedTracks.length > 0) {
      const sliced = validCachedTracks.slice(0, cap);
      const coverUrls = collectGenreCovers(sliced);
      return {
        ...spec,
        languageLabel: langProfile.displayLanguage,
        tracks: sliced,
        coverUrls,
        coverImageUrl: coverUrls[0] || null,
      };
    }

    const coverUrls = collectGenreCovers(finalTracks);
    return {
      ...spec,
      languageLabel: langProfile.displayLanguage,
      tracks: finalTracks,
      coverUrls,
      coverImageUrl: coverUrls[0] || null,
    };
  },
};
