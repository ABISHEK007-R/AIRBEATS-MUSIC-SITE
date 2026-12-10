import * as FileSystem from 'expo-file-system';
import { mediaSafety } from '../utils/mediaSafety';
import {
  detectTrackLanguage,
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

const GENRE_CACHE_FILE = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_genre_playlists_v2.json`
  : null;

const MIN_GENRE_TRACKS = 50;
const TARGET_GENRE_TRACKS = 75;
const MAX_GENRE_TRACKS = 100;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

/**
 * OCP Registry for State-Aware Language & Genre Playlists.
 * Builds playlists strictly aligned with the selected State's regional language(s)
 * rather than dumping country-wide tracks indiscriminately.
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
    accent: '#F45B7A',
    subtitle: 'Heartfelt melodies & romantic chart favorites',
    keywords: ['love', 'romantic', 'ishq', 'pyaar', 'kadhal', 'prema', 'heart', 'forever', 'melody'],
    buildQueries: (langProfile, stateTag) => [
      `${langProfile.displayLanguage} romantic love songs`,
      `${langProfile.displayLanguage} melody love hits`,
      `${langProfile.displayLanguage} top love songs`,
      `${stateTag} romantic`,
    ],
    audiusQuery: 'romantic love pop',
  })
  .register({
    id: 'genre-vibe',
    title: 'Vibe Songs',
    tag: 'GROOVE',
    accent: '#4E8EFF',
    subtitle: 'Smooth rhythms & viral trending momentum',
    keywords: ['vibe', 'groove', 'drive', 'night', 'trending', 'chill', 'feel', 'flow'],
    buildQueries: (langProfile, stateTag) => [
      `${langProfile.displayLanguage} vibe trending songs`,
      `${langProfile.displayLanguage} latest super hits`,
      `${langProfile.displayLanguage} feel good songs`,
      `${stateTag} trending`,
    ],
    audiusQuery: 'chill vibe groove',
  })
  .register({
    id: 'genre-sad',
    title: 'Sad Songs',
    tag: 'SOUL',
    accent: '#7C8CFF',
    subtitle: 'Acoustic ballads & emotional favorites',
    keywords: ['sad', 'broken', 'tears', 'dard', 'tanhai', 'miss', 'pain', 'alone', 'emotional'],
    buildQueries: (langProfile, stateTag) => [
      `${langProfile.displayLanguage} sad heartbreak songs`,
      `${langProfile.displayLanguage} emotional soulful hits`,
      `${langProfile.displayLanguage} breakup songs`,
      `${stateTag} sad songs`,
    ],
    audiusQuery: 'sad emotional acoustic',
  })
  .register({
    id: 'genre-party',
    title: 'Party & Club',
    tag: 'CLUB',
    accent: '#A855F7',
    subtitle: 'High-energy dance floor & weekend anthems',
    keywords: ['party', 'dance', 'club', 'dj', 'bass', 'kuthu', 'bhangra', 'remix', 'beat'],
    buildQueries: (langProfile, stateTag) => [
      `${langProfile.displayLanguage} party dance hits`,
      `${langProfile.displayLanguage} dj dance songs`,
      `${langProfile.displayLanguage} peppy mass hits`,
      `${stateTag} party dance`,
    ],
    audiusQuery: 'party dance club',
  })
  .register({
    id: 'genre-workout',
    title: 'Workout Boost',
    tag: 'ENERGY',
    accent: '#22C58B',
    subtitle: 'Fast-tempo motivation & stamina builders',
    keywords: ['workout', 'gym', 'motivation', 'power', 'beast', 'run', 'pump', 'energetic'],
    buildQueries: (langProfile, stateTag) => [
      `${langProfile.displayLanguage} workout gym songs`,
      `${langProfile.displayLanguage} energetic motivational hits`,
      `${langProfile.displayLanguage} high beat songs`,
      `${stateTag} power hits`,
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
    buildQueries: (langProfile, stateTag) => [
      `${langProfile.displayLanguage} acoustic unplugged songs`,
      `${langProfile.displayLanguage} soothing melody songs`,
      `${langProfile.displayLanguage} relaxing chill hits`,
      `${stateTag} melody`,
    ],
    audiusQuery: 'chill ambient lofi',
  })
  .register({
    id: 'genre-indie',
    title: 'Indie & Pop',
    tag: 'INDIE',
    accent: '#F59E0B',
    subtitle: 'Fresh crossover artists & regional indie charts',
    keywords: ['indie', 'pop', 'alt', 'electronic', 'synth', 'crossover'],
    buildQueries: (langProfile, stateTag) => [
      `${langProfile.displayLanguage} indie pop songs`,
      `${langProfile.displayLanguage} independent artists hits`,
      `${langProfile.displayLanguage} new pop hits`,
      `${stateTag} indie pop`,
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

export const genrePlaylistsService = {
  getGenreDefinitions(location = DEFAULT_LOCATION) {
    const locKey = getLocationKey(location);
    const langProfile = getStateLanguageProfile(location);
    const cachedBucket = memoryCache[locKey] || {};
    return genrePlaylistRegistry.getAll().map((spec) => {
      const saved = cachedBucket[spec.id];
      const tracks = Array.isArray(saved?.tracks) ? saved.tracks : [];
      return {
        ...spec,
        languageLabel: langProfile.displayLanguage,
        allowedLanguages: langProfile.languages,
        locationLabel: `${langProfile.state} (${langProfile.displayLanguage})`,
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
    { forceRefresh = false, desiredCount = 75 } = {}
  ) {
    await loadDiskCache();
    const spec = genrePlaylistRegistry.getById(genreId);
    if (!spec) {
      throw new Error('Genre playlist not found.');
    }

    const langProfile = getStateLanguageProfile(location);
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
        languageLabel: langProfile.displayLanguage,
        tracks: existing.tracks.slice(0, cap),
        coverImageUrl: existing.tracks[0]?.albumArtUrl || null,
      };
    }

    await networkHealthService.refreshConnectivity().catch(() => {});
    const cc = (langProfile.countryCode || 'IN').toUpperCase();
    const stateTag = location?.musicTag || `${langProfile.displayLanguage} hits`;
    const allowedLanguages = langProfile.languages;

    const candidates = [];
    if (!networkHealthService.isOffline) {
      const queries = spec.buildQueries(langProfile, stateTag);
      const rawBatch = await openCatalogService.fetchGenreCandidateTracks(queries, cc, {
        pagesPerQuery: 3,
        perPage: 40,
        audiusQuery: allowedLanguages.includes('english') ? spec.audiusQuery : '',
      });
      candidates.push(...rawBatch);

      // If strict state-language filter produces < 55 tracks, query broader popular songs in that exact state language
      const matchedSoFar = candidates.filter((t) => trackMatchesAllowedLanguages(t, allowedLanguages));
      if (matchedSoFar.length < 55) {
        const refillQueries = [
          `${langProfile.displayLanguage} top songs`,
          `${langProfile.displayLanguage} evergreen hits`,
          `${langProfile.displayLanguage} latest songs`,
        ];
        const refillBatch = await openCatalogService.fetchGenreCandidateTracks(refillQueries, cc, {
          pagesPerQuery: 3,
          perPage: 40,
          audiusQuery: '',
        });
        candidates.push(...refillBatch);
      }
    }

    const strictMatched = [];
    const seenStrict = new Set();

    for (const item of candidates) {
      if (!item || strictMatched.length >= cap) break;
      const safe = mediaSafety.sanitizeTrack(item, { filterRingtones: true });
      if (!safe) continue;
      if (mediaSafety.hasUnoriginalModifier(safe.title, '')) continue;
      if (!trackMatchesAllowedLanguages(safe, allowedLanguages)) continue;

      const baseKey = `${getBaseSongKey(safe.title)}|${extractPrimaryArtist(safe.artistName).toLowerCase()}`;
      if (!baseKey || seenStrict.has(baseKey)) continue;
      seenStrict.add(baseKey);
      strictMatched.push(safe);
    }

    // Only fill with strictly state-language items from cached hits if online wasn't enough (never dump random country languages)
    if (strictMatched.length < MIN_GENRE_TRACKS) {
      const regional = await openCatalogService.getLocationTop10(location).catch(() => []);
      for (const item of regional) {
        if (strictMatched.length >= cap) break;
        const safe = mediaSafety.sanitizeTrack(item, { filterRingtones: true });
        if (!safe) continue;
        if (!trackMatchesAllowedLanguages(safe, allowedLanguages)) continue;
        const baseKey = `${getBaseSongKey(safe.title)}|${extractPrimaryArtist(safe.artistName).toLowerCase()}`;
        if (!baseKey || seenStrict.has(baseKey)) continue;
        seenStrict.add(baseKey);
        strictMatched.push(safe);
      }
    }

    // Sort so primary state language appears first cleanly
    strictMatched.sort((a, b) => {
      const aPrimary = detectTrackLanguage(a) === langProfile.primaryLanguage ? 1 : 0;
      const bPrimary = detectTrackLanguage(b) === langProfile.primaryLanguage ? 1 : 0;
      if (aPrimary !== bPrimary) return bPrimary - aPrimary;
      return (b.popularityScore || 65) - (a.popularityScore || 65);
    });

    if (strictMatched.length > 0) {
      openCatalogService.cacheTracks(strictMatched);
      memoryCache[locKey][spec.id] = {
        updatedAtMs: Date.now(),
        tracks: strictMatched,
      };
      await saveDiskCache();
    } else if (existing?.tracks?.length) {
      return {
        ...spec,
        languageLabel: langProfile.displayLanguage,
        tracks: existing.tracks.slice(0, cap),
        coverImageUrl: existing.tracks[0]?.albumArtUrl || null,
      };
    }

    return {
      ...spec,
      languageLabel: langProfile.displayLanguage,
      tracks: strictMatched,
      coverImageUrl: strictMatched[0]?.albumArtUrl || null,
    };
  },
};
