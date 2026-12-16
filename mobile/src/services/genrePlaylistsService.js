import * as FileSystem from 'expo-file-system';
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
    icon: 'heart',
    subtitle: 'Pure romantic melodies & love duets',
    primaryMood: 'Romantic',
    preferredMoods: ['Romantic'],
    forbiddenMoods: ['Melancholy', 'Energetic'],
    keywords: ['love', 'romantic', 'ishq', 'pyaar', 'prema', 'heart', 'forever', 'melody'],
    positiveRe: /\b(love|romantic|romance|ishq|pyaar|pyar|mohabbat|prema|prem|pranayam|valentine|heart|dil|duet|melody|soulmate)\b/i,
    excludeRe: /\b(sad|broken|heartbreak|tears|dard|bewafa|tanhai|pain|breakup|alone|cry|miss\s*you|party|club|dj|remix|mashup|item|bhangra|gym|workout|beast|power|motivational|vibe|phonk|trap|edm|lofi|lo-fi|tamil|kollywood)\b/i,
    queryTerms: ['love', 'romantic', 'melody', 'valentine', 'duet'],
    buildQueries: (langProfile) => [
      `${langProfile.displayLanguage} romantic love songs`,
      `${langProfile.displayLanguage} pure melody love duets`,
      `${langProfile.displayLanguage} evergreen romantic hits`,
      `${langProfile.displayLanguage} valentine love melodies`,
      `${langProfile.displayLanguage} soft romantic hits`,
      `${langProfile.displayLanguage} couple love songs`,
    ],
    audiusQuery: 'romantic love duet',
  })
  .register({
    id: 'genre-vibe',
    title: 'Vibe Songs',
    tag: 'GROOVE',
    accent: '#4E8EFF',
    icon: 'sparkles',
    subtitle: 'Smooth rhythms & effortless feel-good flow',
    primaryMood: 'Chill',
    preferredMoods: ['Chill', 'Balanced'],
    forbiddenMoods: ['Melancholy'],
    keywords: ['vibe', 'groove', 'drive', 'night', 'feel', 'flow'],
    positiveRe: /\b(vibe|groove|drive|midnight|night|cruise|feel|flow|smooth|breeze|wave)\b/i,
    excludeRe: /\b(sad|broken|heartbreak|tears|dard|bewafa|tanhai|pain|breakup|gym|workout|beast|item\s*song|lullaby|devotional|bhajan|tamil|kollywood)\b/i,
    queryTerms: ['vibe', 'groove', 'drive', 'feel good', 'night'],
    buildQueries: (langProfile) => [
      `${langProfile.displayLanguage} vibe songs`,
      `${langProfile.displayLanguage} feel good groove hits`,
      `${langProfile.displayLanguage} night drive songs`,
      `${langProfile.displayLanguage} chill vibe playlist`,
      `${langProfile.displayLanguage} aesthetic mood songs`,
      `${langProfile.displayLanguage} smooth rhythm hits`,
    ],
    audiusQuery: 'chill vibe groove',
  })
  .register({
    id: 'genre-sad',
    title: 'Sad Songs',
    tag: 'SOUL',
    accent: '#7C8CFF',
    icon: 'rainy',
    subtitle: 'Heartbreak ballads & emotional soul',
    primaryMood: 'Melancholy',
    preferredMoods: ['Melancholy'],
    forbiddenMoods: ['Energetic'],
    keywords: ['sad', 'broken', 'tears', 'dard', 'tanhai', 'miss', 'pain', 'alone', 'emotional'],
    positiveRe: /\b(sad|broken|heartbreak|tears|dard|bewafa|tanhai|miss|pain|alone|emotional|breakup|cry|sorrow|farewell)\b/i,
    excludeRe: /\b(party|dance|club|dj|item|bhangra|gym|workout|beast|happy|celebration|wedding|sangeet|vibe\s*mix|edm|tamil|kollywood)\b/i,
    queryTerms: ['sad', 'heartbreak', 'breakup', 'emotional', 'dard', 'pain'],
    buildQueries: (langProfile) => [
      `${langProfile.displayLanguage} sad heartbreak songs`,
      `${langProfile.displayLanguage} emotional breakup hits`,
      `${langProfile.displayLanguage} soulful sad melodies`,
      `${langProfile.displayLanguage} crying heartbreak songs`,
      `${langProfile.displayLanguage} loneliness emotional songs`,
      `${langProfile.displayLanguage} painful love failure songs`,
    ],
    audiusQuery: 'sad emotional acoustic',
  })
  .register({
    id: 'genre-party',
    title: 'Party & Club',
    tag: 'CLUB',
    accent: '#A855F7',
    icon: 'flame',
    subtitle: 'High-energy dance floor & club anthems',
    primaryMood: 'Energetic',
    preferredMoods: ['Energetic'],
    forbiddenMoods: ['Melancholy'],
    keywords: ['party', 'dance', 'club', 'dj', 'bass', 'bhangra', 'beat'],
    positiveRe: /\b(party|dance|club|dj|bass|bhangra|beat|disco|floor|mass|nach|peppy)\b/i,
    excludeRe: /\b(sad|heartbreak|tears|dard|bewafa|breakup|pain|lofi|lo-fi|unplugged|acoustic|sleep|devotional|bhajan|slowed|meditation|romantic\s*slow|tamil|kollywood)\b/i,
    queryTerms: ['party', 'dance', 'club', 'dj', 'peppy', 'mass'],
    buildQueries: (langProfile) => [
      `${langProfile.displayLanguage} party dance hits`,
      `${langProfile.displayLanguage} dj club songs`,
      `${langProfile.displayLanguage} peppy mass dance hits`,
      `${langProfile.displayLanguage} new year dance party songs`,
      `${langProfile.displayLanguage} floor banger dance songs`,
      `${langProfile.displayLanguage} celebration dj hits`,
    ],
    audiusQuery: 'party dance club',
  })
  .register({
    id: 'genre-workout',
    title: 'Workout Boost',
    tag: 'ENERGY',
    accent: '#22C58B',
    icon: 'flash',
    subtitle: 'Fast-tempo motivation & stamina builders',
    primaryMood: 'Energetic',
    preferredMoods: ['Energetic'],
    forbiddenMoods: ['Melancholy'],
    keywords: ['workout', 'gym', 'motivation', 'power', 'beast', 'run', 'pump', 'energetic'],
    positiveRe: /\b(workout|gym|motivation|motivational|power|beast|run|pump|energetic|training|rise|warrior|anthem|boss)\b/i,
    excludeRe: /\b(sad|heartbreak|tears|dard|bewafa|breakup|pain|lofi|lo-fi|slowed|unplugged|lullaby|sleep|acoustic\s*chill|tamil|kollywood)\b/i,
    queryTerms: ['workout', 'gym', 'motivational', 'power', 'high beat', 'energetic'],
    buildQueries: (langProfile) => [
      `${langProfile.displayLanguage} workout gym songs`,
      `${langProfile.displayLanguage} energetic motivational hits`,
      `${langProfile.displayLanguage} high beat running songs`,
      `${langProfile.displayLanguage} power anthem gym hits`,
      `${langProfile.displayLanguage} fitness motivation songs`,
      `${langProfile.displayLanguage} adrenaline pump songs`,
    ],
    audiusQuery: 'workout gym energy',
  })
  .register({
    id: 'genre-chill',
    title: 'Chill & Lo-Fi',
    tag: 'LO-FI',
    accent: '#14B8A6',
    icon: 'moon',
    subtitle: 'Unplugged warmth, calm focus & mellow waves',
    primaryMood: 'Chill',
    preferredMoods: ['Chill'],
    forbiddenMoods: ['Energetic', 'Melancholy'],
    keywords: ['chill', 'lofi', 'lo-fi', 'acoustic', 'unplugged', 'ambient', 'calm', 'soft'],
    positiveRe: /\b(chill|lofi|lo-fi|acoustic|unplugged|ambient|calm|soft|soothing|relax|breeze|mellow)\b/i,
    excludeRe: /\b(dj|club|party|item|bhangra|gym|workout|beast|heavy|breakup|heartbreak|crying|dard|bewafa|sad\s*breakup|tamil|kollywood)\b/i,
    queryTerms: ['unplugged', 'lofi', 'chill', 'soothing', 'acoustic', 'relaxing'],
    buildQueries: (langProfile) => [
      `${langProfile.displayLanguage} acoustic unplugged songs`,
      `${langProfile.displayLanguage} relaxing chill lofi hits`,
      `${langProfile.displayLanguage} soothing soft melodies`,
      `${langProfile.displayLanguage} mellow calm night songs`,
      `${langProfile.displayLanguage} peaceful acoustic hits`,
      `${langProfile.displayLanguage} coffee chill music`,
    ],
    audiusQuery: 'chill ambient lofi',
  })
  .register({
    id: 'genre-indie',
    title: 'Indie & Pop',
    tag: 'INDIE',
    accent: '#F59E0B',
    icon: 'disc',
    subtitle: 'Fresh crossover artists & regional indie charts',
    primaryMood: 'Balanced',
    preferredMoods: ['Balanced', 'Chill'],
    forbiddenMoods: ['Melancholy'],
    keywords: ['indie', 'pop', 'alt', 'electronic', 'synth', 'crossover'],
    positiveRe: /\b(indie|pop|independent|alt|synth|electro|crossover|singer-songwriter|album)\b/i,
    excludeRe: /\b(item\s*song|gym|workout|sad\s*breakup|heartbreak|dard|bewafa|devotional|bhajan|tamil|kollywood)\b/i,
    queryTerms: ['indie', 'independent', 'pop', 'synth', 'alt'],
    buildQueries: (langProfile) => [
      `${langProfile.displayLanguage} indie pop songs`,
      `${langProfile.displayLanguage} independent artists hits`,
      `${langProfile.displayLanguage} new pop singles`,
      `${langProfile.displayLanguage} indie band songs`,
      `${langProfile.displayLanguage} modern pop crossover hits`,
      `${langProfile.displayLanguage} fresh indie gems`,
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
