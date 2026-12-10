import * as FileSystem from 'expo-file-system';
import { mediaSafety } from '../utils/mediaSafety';
import { DEFAULT_LOCATION, getCountryDisplayName } from './locationStore';
import { locationTop10Store } from './locationTop10Store';
import { networkHealthService } from './networkHealthService';
import {
  extractPrimaryArtist,
  getBaseSongKey,
  openCatalogService,
} from './openCatalogService';

const GENRE_CACHE_FILE = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_genre_playlists_v1.json`
  : null;

const MIN_GENRE_TRACKS = 50;
const TARGET_GENRE_TRACKS = 75;
const MAX_GENRE_TRACKS = 100;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

/**
 * OCP Registry for Location-Based Genre Playlists.
 * New genres can be registered cleanly without modifying fetching or rendering logic.
 */
class GenrePlaylistRegistry {
  constructor() {
    this.specs = [];
  }

  register(spec) {
    if (!spec?.id || !spec?.title) return this;
    this.specs = [...this.specs.filter((s) => s.id !== spec.id), spec];
    return this;
  }

  getAll() {
    return [...this.specs];
  }

  getById(id) {
    return this.specs.find((s) => s.id === id) || null;
  }
}

export const genrePlaylistRegistry = new GenrePlaylistRegistry()
  .register({
    id: 'genre-love',
    title: 'Love Songs',
    tag: 'ROMANCE',
    accent: '#FF335F',
    subtitle: 'Heartfelt melodies & romantic chart favorites',
    keywords: ['love', 'romantic', 'ishq', 'pyaar', 'kadhal', 'prema', 'heart', 'forever', 'melody'],
    buildQueries: (stateTag, countryName) => [
      `${stateTag} romantic love songs`,
      `${stateTag} best love hits`,
      `${countryName} top love songs`,
    ],
    audiusQuery: 'romantic love pop',
  })
  .register({
    id: 'genre-vibe',
    title: 'Vibe Songs',
    tag: 'GROOVE',
    accent: '#FF5500',
    subtitle: 'Smooth rhythms & viral trending momentum',
    keywords: ['vibe', 'groove', 'drive', 'night', 'trending', 'chill', 'feel', 'flow'],
    buildQueries: (stateTag, countryName) => [
      `${stateTag} vibe hits trending`,
      `${stateTag} late night drive`,
      `${countryName} viral top hits`,
    ],
    audiusQuery: 'chill vibe groove',
  })
  .register({
    id: 'genre-sad',
    title: 'Sad Songs',
    tag: 'SOUL',
    accent: '#5B8DEF',
    subtitle: 'Acoustic ballads, emotional anthems & rainy evenings',
    keywords: ['sad', 'broken', 'tears', 'dard', 'tanhai', 'miss', 'pain', 'alone', 'emotional'],
    buildQueries: (stateTag, countryName) => [
      `${stateTag} sad heartbreak songs`,
      `${stateTag} emotional acoustic hits`,
      `${countryName} sad ballads top`,
    ],
    audiusQuery: 'sad emotional acoustic',
  })
  .register({
    id: 'genre-party',
    title: 'Party & Club',
    tag: 'CLUB',
    accent: '#A855F7',
    subtitle: 'High-energy dance floor & weekend anthems',
    keywords: ['party', 'dance', 'club', 'dj', 'bass', 'nach', 'bhangra', 'remix', 'beat'],
    buildQueries: (stateTag, countryName) => [
      `${stateTag} party dance hits`,
      `${stateTag} club dj top songs`,
      `${countryName} dance party top hits`,
    ],
    audiusQuery: 'party dance club',
  })
  .register({
    id: 'genre-workout',
    title: 'Workout Boost',
    tag: 'ENERGY',
    accent: '#00E59B',
    subtitle: 'Fast-tempo motivation & stamina builders',
    keywords: ['workout', 'gym', 'motivation', 'power', 'beast', 'run', 'pump', 'energetic'],
    buildQueries: (stateTag, countryName) => [
      `${stateTag} gym workout motivational hits`,
      `${stateTag} high energy pump songs`,
      `${countryName} workout top songs`,
    ],
    audiusQuery: 'workout gym energy',
  })
  .register({
    id: 'genre-chill',
    title: 'Chill & Lo-Fi',
    tag: 'LO-FI',
    accent: '#14B8A6',
    subtitle: 'Unplugged warmth, calm focus & mellow waves',
    keywords: ['chill', 'lofi', 'lo-fi', 'acoustic', 'unplugged', 'ambient', 'calm', 'soft'],
    buildQueries: (stateTag, countryName) => [
      `${stateTag} acoustic unplugged chill`,
      `${stateTag} soft relaxing songs`,
      `${countryName} chill indie acoustic`,
    ],
    audiusQuery: 'chill ambient lofi',
  })
  .register({
    id: 'genre-indie',
    title: 'Indie & Pop',
    tag: 'INDIE',
    accent: '#FFB800',
    subtitle: 'Fresh crossover artists & global indie charts',
    keywords: ['indie', 'pop', 'alt', 'electronic', 'synth', 'crossover'],
    buildQueries: (stateTag, countryName) => [
      `${stateTag} indie pop hits`,
      `${countryName} new indie pop trending`,
      `${stateTag} fresh trending hits`,
    ],
    audiusQuery: 'indie pop electronic',
  });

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
    // Keep empty memory cache on read error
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

function scoreTrackForGenre(track, spec) {
  const hay = `${track.title || ''} ${track.albumName || ''} ${track.genre || ''} ${track.mood || ''}`.toLowerCase();
  let score = Math.min(40, Math.round((track.popularityScore || 65) / 2.5));
  for (const kw of spec.keywords || []) {
    if (hay.includes(kw)) {
      score += 24;
    }
  }
  if (track.externalSource === 'SAAVN') score += 12;
  return score;
}

export const genrePlaylistsService = {
  getGenreDefinitions(location = DEFAULT_LOCATION) {
    const locKey = getLocationKey(location);
    const cachedBucket = memoryCache[locKey] || {};
    return genrePlaylistRegistry.getAll().map((spec) => {
      const saved = cachedBucket[spec.id];
      const tracks = Array.isArray(saved?.tracks) ? saved.tracks : [];
      return {
        ...spec,
        locationLabel: `${location?.state || ''}, ${getCountryDisplayName(location?.countryName || location?.countryCode)}`,
        trackCount: tracks.length || TARGET_GENRE_TRACKS,
        tracks,
        coverImageUrl: tracks[0]?.albumArtUrl || null,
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
    { forceRefresh = false, desiredCount = 80 } = {}
  ) {
    await loadDiskCache();
    const spec = genrePlaylistRegistry.getById(genreId);
    if (!spec) {
      throw new Error('Genre playlist not found.');
    }

    const cap = Math.min(MAX_GENRE_TRACKS, Math.max(MIN_GENRE_TRACKS, Number(desiredCount) || TARGET_GENRE_TRACKS));
    const locKey = getLocationKey(location);
    if (!memoryCache[locKey]) memoryCache[locKey] = {};
    const existing = memoryCache[locKey][spec.id];

    if (
      !forceRefresh &&
      existing &&
      Array.isArray(existing.tracks) &&
      existing.tracks.length >= MIN_GENRE_TRACKS &&
      Date.now() - (existing.updatedAtMs || 0) < CACHE_TTL_MS
    ) {
      openCatalogService.cacheTracks(existing.tracks);
      return {
        ...spec,
        tracks: existing.tracks.slice(0, cap),
        coverImageUrl: existing.tracks[0]?.albumArtUrl || null,
      };
    }

    await networkHealthService.refreshConnectivity().catch(() => {});
    const cc = (location?.countryCode || 'IN').toUpperCase();
    const countryName = getCountryDisplayName(location?.countryName || cc);
    const stateTag = location?.musicTag || `${location?.state || ''} hits`;

    const candidates = [];
    if (!networkHealthService.isOffline) {
      const queries = spec.buildQueries(stateTag, countryName);
      const rawBatch = await openCatalogService.fetchGenreCandidateTracks(queries, cc, {
        pagesPerQuery: 3,
        perPage: 40,
        audiusQuery: spec.audiusQuery,
      });
      candidates.push(...rawBatch);
    }

    // Pad with location top hits pool cleanly if online fetch returned < 60 after deduplication
    const regional =
      (await locationTop10Store.getForLocation(location).catch(() => [])) ||
      (await openCatalogService.getLocationTop10(location).catch(() => []));
    const regionalScored = [...regional].sort(
      (a, b) => scoreTrackForGenre(b, spec) - scoreTrackForGenre(a, spec)
    );
    candidates.push(...regionalScored);

    const unique = [];
    const seen = new Set();
    for (const item of candidates) {
      if (!item || unique.length >= cap) break;
      const safe = mediaSafety.sanitizeTrack(item, { filterRingtones: true });
      if (!safe) continue;
      if (mediaSafety.hasUnoriginalModifier(safe.title, '')) continue;
      const baseKey = `${getBaseSongKey(safe.title)}|${extractPrimaryArtist(safe.artistName).toLowerCase()}`;
      if (!baseKey || seen.has(baseKey)) continue;
      seen.add(baseKey);
      unique.push(safe);
    }

    if (unique.length > 0) {
      openCatalogService.cacheTracks(unique);
      memoryCache[locKey][spec.id] = {
        updatedAtMs: Date.now(),
        tracks: unique,
      };
      await saveDiskCache();
    } else if (existing?.tracks?.length) {
      return {
        ...spec,
        tracks: existing.tracks.slice(0, cap),
        coverImageUrl: existing.tracks[0]?.albumArtUrl || null,
      };
    }

    return {
      ...spec,
      tracks: unique,
      coverImageUrl: unique[0]?.albumArtUrl || null,
    };
  },
};
