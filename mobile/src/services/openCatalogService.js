import axios from 'axios';
import {
  RecommendationStrategyRegistry,
  ScoringPipeline,
  SearchProviderRegistry,
} from '../core/catalogRegistry';
import {
  isGenericUntaggedGenre,
  resolveActiveGenreSpec,
} from '../core/genreRegistry';
import { mediaSafety } from '../utils/mediaSafety';
import { decryptSaavnMediaUrl } from '../utils/saavnCrypto';
import {
  areTitlesDuplicateOrVariant,
  detectTrackLanguage,
  evaluateGenrePurity,
  inferTrackMood,
  languagesStrictlyMatch,
  normalizeTitleForComparison,
  trackMatchesAllowedLanguages,
} from '../utils/trackIntelligence';
import {
  DEFAULT_LOCATION,
  getCountryDisplayName,
  getStateLanguageProfile,
} from './locationStore';
import { locationTop10Store } from './locationTop10Store';
import { networkHealthService } from './networkHealthService';
import { offlineDownloadManager } from './offlineDownloadManager';
import { playlistStore } from './playlistStore';

const searchResultCache = new Map();
const authorCatalogCache = new Map();
const resolvedStreamUrlCache = new Map();

const SEARCH_CACHE_TTL_MS = 120000;
const STREAM_CACHE_TTL_MS = 25 * 60 * 1000;

const STARTER_TRACKS = [
  {
    id: 1,
    externalSource: 'INTERNAL',
    externalTrackId: 'airbeats-001',
    title: 'Neon Skyline',
    artistName: 'Synthwave Collective',
    albumName: 'Midnight Drive',
    albumArtUrl: null,
    playbackUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
    durationMs: 372000,
    genre: 'Electronic',
    language: 'english',
    mood: 'Electronic',
    explicitContent: false,
    premiumOnly: false,
    streamable: true,
    audioQualityKbps: 320,
    adFree: true,
    popularityScore: 92,
  },
  {
    id: 2,
    externalSource: 'INTERNAL',
    externalTrackId: 'airbeats-002',
    title: 'Velvet Horizon',
    artistName: 'Luna & The Echoes',
    albumName: 'Starlight Sessions',
    albumArtUrl: null,
    playbackUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
    durationMs: 425000,
    genre: 'Indie Electronic',
    language: 'english',
    mood: 'Chill',
    explicitContent: false,
    premiumOnly: false,
    streamable: true,
    audioQualityKbps: 320,
    adFree: true,
    popularityScore: 88,
  },
  {
    id: 3,
    externalSource: 'INTERNAL',
    externalTrackId: 'airbeats-003',
    title: 'Quantum Pulse (Studio Master)',
    artistName: 'Kairo Beats',
    albumName: 'Hi-Fi Sessions',
    albumArtUrl: null,
    playbackUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
    durationMs: 344000,
    genre: 'Ambient Techno',
    language: 'english',
    mood: 'Electronic',
    explicitContent: false,
    premiumOnly: false,
    streamable: true,
    audioQualityKbps: 320,
    adFree: true,
    popularityScore: 96,
  },
  {
    id: 4,
    externalSource: 'INTERNAL',
    externalTrackId: 'airbeats-004',
    title: 'Golden Hour Acoustic',
    artistName: 'Maya Lin',
    albumName: 'Unplugged Vol. 2',
    albumArtUrl: null,
    playbackUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3',
    durationMs: 302000,
    genre: 'Acoustic',
    language: 'english',
    mood: 'Chill',
    explicitContent: false,
    premiumOnly: false,
    streamable: true,
    audioQualityKbps: 320,
    adFree: true,
    popularityScore: 84,
  },
  {
    id: 5,
    externalSource: 'INTERNAL',
    externalTrackId: 'airbeats-005',
    title: 'Obsidian Bassline (Full Mix)',
    artistName: 'Vortex Audio',
    albumName: 'Club Sessions',
    albumArtUrl: null,
    playbackUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3',
    durationMs: 353000,
    genre: 'Deep House',
    language: 'english',
    mood: 'Energetic',
    explicitContent: false,
    premiumOnly: false,
    streamable: true,
    audioQualityKbps: 320,
    adFree: true,
    popularityScore: 95,
  },
];

const trackCache = new Map(STARTER_TRACKS.map((t) => [t.id, t]));

const safeExternalHttp = axios.create({
  timeout: 6000,
  maxContentLength: 2500000,
  maxBodyLength: 2500000,
  maxRedirects: 0,
  headers: { Accept: 'application/json' },
});

async function runWithConcurrency(factories, maxWorkers = 2) {
  const results = new Array(factories.length);
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(maxWorkers, factories.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < factories.length) {
        const idx = cursor;
        cursor += 1;
        try {
          results[idx] = await factories[idx]();
        } catch {
          results[idx] = [];
        }
      }
    })
  );
  return results;
}

async function trackedHttpGet(url, config = {}, baseTimeout = 5500) {
  const startedAt = Date.now();
  try {
    const res = await safeExternalHttp.get(url, {
      ...config,
      timeout: networkHealthService.getHttpTimeoutMs(baseTimeout),
    });
    networkHealthService.recordRequestOutcome({ ok: true, latencyMs: Date.now() - startedAt });
    return res;
  } catch (err) {
    if (err?.code !== 'ERR_CANCELED' && err?.name !== 'CanceledError') {
      networkHealthService.recordRequestOutcome({ ok: false, networkError: true });
    }
    throw err;
  }
}

async function trackedHttpPost(url, body, config = {}, baseTimeout = 4800) {
  const startedAt = Date.now();
  try {
    const res = await safeExternalHttp.post(url, body, {
      ...config,
      timeout: networkHealthService.getHttpTimeoutMs(baseTimeout),
    });
    networkHealthService.recordRequestOutcome({ ok: true, latencyMs: Date.now() - startedAt });
    return res;
  } catch (err) {
    if (err?.code !== 'ERR_CANCELED' && err?.name !== 'CanceledError') {
      networkHealthService.recordRequestOutcome({ ok: false, networkError: true });
    }
    throw err;
  }
}

function hashStringToPositiveInt(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) + 100000;
}

function normalizeWords(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

export function getBaseSongKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+-\s+.*$/g, ' ')
    .replace(/\b(feat|ft)\.?\s+.*$/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractPrimaryArtist(artistName) {
  const first = String(artistName || '').split(/[,&]/)[0] || '';
  return first.trim();
}

function parseYouTubeDurationMs(lengthStr) {
  if (typeof lengthStr !== 'string') return 0;
  const parts = lengthStr.trim().split(':').map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 2) return (parts[0] * 60 + parts[1]) * 1000;
  if (parts.length === 3) return (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000;
  return 0;
}

function parseYouTubeViews(viewsText) {
  if (typeof viewsText !== 'string') return 0;
  const upper = viewsText.toUpperCase();
  const numericMatch = upper.match(/([\d,.]+)\s*([KMB])?/);
  if (!numericMatch) return 0;
  const base = Number(numericMatch[1].replace(/,/g, ''));
  if (Number.isNaN(base)) return 0;
  const unit = numericMatch[2];
  if (unit === 'B') return Math.round(base * 1_000_000_000);
  if (unit === 'M') return Math.round(base * 1_000_000);
  if (unit === 'K') return Math.round(base * 1_000);
  return Math.round(base);
}

function cleanYouTubeMusicTitle(rawTitle, ownerName) {
  let cleaned = String(rawTitle || '')
    .replace(/\[[^\]]*(official|audio|video|4k|hd|lyrics|mv|visualizer)[^\]]*\]/gi, ' ')
    .replace(/\([^)]*(official|audio|video|4k|hd|lyrics|mv|visualizer|full\s*song)[^)]*\)/gi, ' ')
    .replace(/\|.*$/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let artist = String(ownerName || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .trim();

  const dashIdx = cleaned.indexOf(' - ');
  if (dashIdx > 0 && dashIdx < 48) {
    const left = cleaned.slice(0, dashIdx).trim();
    const right = cleaned.slice(dashIdx + 3).trim();
    if (left && right) {
      artist = left;
      cleaned = right;
    }
  }

  return {
    canonicalTitle: mediaSafety.sanitizeText(cleaned, 140, rawTitle),
    canonicalArtist: mediaSafety.sanitizeText(artist, 120, ownerName),
  };
}

function scoreYouTubeCandidate(cand, query, location) {
  const qLower = String(query || '').toLowerCase().trim();
  const rawTitle = String(cand.rawTitle || '');
  const titleLower = rawTitle.toLowerCase();
  const ownerLower = String(cand.ownerName || '').toLowerCase();
  const cleanTitleLower = String(cand.canonicalTitle || '').toLowerCase();
  const queryWords = normalizeWords(qLower);

  let score = 0;
  if (cleanTitleLower === qLower) score += 140;
  else if (cleanTitleLower.startsWith(qLower) || titleLower.includes(qLower)) score += 90;

  if (queryWords.length > 0) {
    const combined = `${titleLower} ${ownerLower}`;
    const hits = queryWords.filter((w) => combined.includes(w)).length;
    score += Math.round((hits / queryWords.length) * 80);
  }

  if (cand.isVerifiedArtist) score += 75;
  else if (cand.isVerifiedChannel) score += 45;

  if (ownerLower.endsWith('- topic') || /(t-series|sony\s*music|saregama|zee\s*music|universal|warner|atlantic|republic|hybe|vevo)/i.test(ownerLower)) {
    score += 55;
  }

  if (/\b(official\s*audio|official\s*music\s*video)\b/i.test(titleLower)) score += 50;
  else if (/\b(official\s*video|official\s*lyric|full\s*song|lyrical)\b/i.test(titleLower)) score += 35;

  if (mediaSafety.hasUnoriginalModifier(rawTitle, query)) {
    score -= 130;
  }

  if (cand.durationMs >= 110000 && cand.durationMs <= 380000) {
    score += 25;
  }

  score += Math.min(68, Math.round(Math.log10(Math.max(10, cand.viewsCount || 10)) * 7));

  const countryName = getCountryDisplayName(location?.countryName || location?.countryCode).toLowerCase();
  if (countryName && `${titleLower} ${ownerLower}`.includes(countryName)) {
    score += 12;
  }

  return score;
}

async function searchYouTubeVerified(query, location = DEFAULT_LOCATION, limit = 8, signal = undefined) {
  if (signal?.aborted) return [];
  const gl = (location?.countryCode || 'IN').toUpperCase();
  try {
    const { data } = await trackedHttpPost(
      'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
      {
        context: {
          client: {
            clientName: 'WEB',
            clientVersion: '2.20241120.01.00',
            hl: 'en',
            gl,
          },
        },
        query,
      },
      { signal },
      4800
    );

    const sections =
      data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
    const candidates = [];

    for (const section of sections) {
      const items = section?.itemSectionRenderer?.contents || [];
      for (const item of items) {
        const v = item?.videoRenderer;
        if (!v || !v.videoId) continue;

        const rawTitle = mediaSafety.sanitizeText(v?.title?.runs?.[0]?.text || '', 180, '');
        const ownerName = mediaSafety.sanitizeText(v?.ownerText?.runs?.[0]?.text || '', 120, '');
        const durationMs = parseYouTubeDurationMs(v?.lengthText?.simpleText || '');
        if (!rawTitle || durationMs < 60000 || durationMs > 900000) continue;
        if (mediaSafety.isRingtoneOrJunkTrack({ title: rawTitle, durationMs })) continue;

        const badges = Array.isArray(v?.ownerBadges) ? v.ownerBadges : [];
        const badgeStyles = badges.map((b) => b?.metadataBadgeRenderer?.style || '');
        const isVerifiedArtist = badgeStyles.includes('BADGE_STYLE_TYPE_VERIFIED_ARTIST');
        const isVerifiedChannel = badgeStyles.includes('BADGE_STYLE_TYPE_VERIFIED');
        const viewsCount = parseYouTubeViews(v?.viewCountText?.simpleText || '');
        const { canonicalTitle, canonicalArtist } = cleanYouTubeMusicTitle(rawTitle, ownerName);

        const cand = {
          videoId: mediaSafety.sanitizeText(String(v.videoId), 32, ''),
          rawTitle,
          canonicalTitle,
          canonicalArtist,
          ownerName,
          durationMs,
          viewsCount,
          isVerifiedArtist,
          isVerifiedChannel,
          artworkUrl: `https://i.ytimg.com/vi/${encodeURIComponent(String(v.videoId))}/hqdefault.jpg`,
        };
        cand.ytScore = scoreYouTubeCandidate(cand, query, location);
        candidates.push(cand);
      }
    }

    return candidates.sort((a, b) => b.ytScore - a.ytScore).slice(0, limit);
  } catch {
    return [];
  }
}

async function fetchSaavnFullTracks(query, countryCode = 'IN', limit = 40, page = 1, signal = undefined) {
  if (signal?.aborted) return [];
  try {
    const { data } = await trackedHttpGet(
      'https://www.jiosaavn.com/api.php',
      {
        params: {
          __call: 'search.getResults',
          _format: 'json',
          _marker: '0',
          cc: (countryCode || 'IN').toLowerCase(),
          includeMetaTags: '1',
          p: Math.max(1, Number(page) || 1),
          n: Math.min(Math.max(limit, 1), 40),
          q: query,
        },
        signal,
      },
      5500
    );

    const items = Array.isArray(data?.results) ? data.results : [];
    const results = [];
    for (const item of items) {
      if (results.length >= limit) break;
      const durationSec = Number(item?.duration) || 0;
      if (durationSec < 60 || !item?.encrypted_media_url) continue;

      const has320 = item['320kbps'] === 'true' || item['320kbps'] === true;
      const fullStreamUrl = decryptSaavnMediaUrl(item.encrypted_media_url, has320);
      if (!fullStreamUrl) continue;

      const rawArt = typeof item.image === 'string'
        ? item.image.replace(/^http:\/\//i, 'https://').replace('150x150', '500x500')
        : null;

      const rawLang = typeof item.language === 'string' ? item.language.toLowerCase().trim() : '';
      const baseTrack = {
        id: hashStringToPositiveInt(`saavn-${item.id || item.song}-${item.primary_artists || ''}`),
        externalSource: 'SAAVN',
        externalTrackId: mediaSafety.sanitizeText(String(item.id || ''), 64, 'saavn'),
        title: item.song || item.title,
        artistName: item.primary_artists || item.singers || item.more_info?.music || 'Unknown Artist',
        albumName: item.album || 'Single',
        albumArtUrl: rawArt,
        playbackUrl: fullStreamUrl,
        durationMs: durationSec * 1000,
        language: rawLang || 'unknown',
        genre: rawLang ? `${rawLang[0].toUpperCase()}${rawLang.slice(1)} Music` : 'Official Audio',
        mood: '',
        explicitContent: item.explicit_content === 1 || item.explicit_content === '1',
        audioQualityKbps: has320 ? 320 : 160,
        popularityScore: Math.min(100, 72 + Math.round(Math.log10(Math.max(10, Number(item.play_count) || 1000)) * 4)),
      };
      baseTrack.mood = inferTrackMood(baseTrack);
      baseTrack.language = detectTrackLanguage(baseTrack);

      const track = mediaSafety.sanitizeTrack(baseTrack, { filterRingtones: true });
      if (track) {
        trackCache.set(track.id, track);
        results.push(track);
      }
    }
    return results;
  } catch {
    return [];
  }
}

async function fetchSaavnPages(query, countryCode = 'IN', { pages = 4, perPage = 40, signal = undefined } = {}) {
  const count = Math.min(Math.max(pages, 1), 7);
  const factories = [];
  for (let p = 1; p <= count; p += 1) {
    factories.push(() => fetchSaavnFullTracks(query, countryCode, perPage, p, signal));
  }
  const results = await runWithConcurrency(factories, networkHealthService.getCatalogConcurrency());
  return results.flat();
}

async function fetchAudiusTracks(query, limit = 12, signal = undefined) {
  if (signal?.aborted) return [];
  try {
    const { data } = await trackedHttpGet(
      'https://api.audius.co/v1/tracks/search',
      {
        params: { query, app_name: 'AirBeats', limit: Math.min(Math.max(limit, 1), 40) },
        signal,
      },
      4800
    );
    const items = Array.isArray(data?.data) ? data.data : [];
    const results = [];
    for (const item of items) {
      if (results.length >= limit) break;
      const durationSec = Number(item.duration) || 0;
      if (durationSec < 90 || item.is_streamable === false || !item.id) continue;

      const safeId = mediaSafety.sanitizeText(String(item.id), 64, '');
      if (!safeId) continue;

      const streamEndpoint = `https://api.audius.co/v1/tracks/${encodeURIComponent(safeId)}/stream?app_name=AirBeats`;
      const baseTrack = {
        id: hashStringToPositiveInt(`audius-${safeId}`),
        externalSource: 'AUDIUS',
        externalTrackId: safeId,
        title: item.title,
        artistName: item.user?.name,
        albumName: item.mood || 'Full Track',
        albumArtUrl: item.artwork?.['480x480'] || item.artwork?.['150x150'] || null,
        playbackUrl: streamEndpoint,
        durationMs: durationSec * 1000,
        genre: item.genre || 'Independent',
        mood: item.mood || '',
        language: 'unknown',
        explicitContent: false,
        audioQualityKbps: 320,
        popularityScore: Math.min(100, 60 + Math.round(Math.log10(Math.max(10, Number(item.play_count) || 10)) * 7)),
      };
      baseTrack.language = detectTrackLanguage(baseTrack);
      baseTrack.mood = inferTrackMood(baseTrack);

      const track = mediaSafety.sanitizeTrack(baseTrack, { filterRingtones: true });
      if (track) {
        trackCache.set(track.id, track);
        results.push(track);
      }
    }
    return results;
  } catch {
    return [];
  }
}

async function fetchCountryChartTitles(countryCode = 'IN', limit = 14) {
  try {
    const cc = (countryCode || 'IN').toLowerCase();
    const { data } = await trackedHttpGet(
      `https://itunes.apple.com/${cc}/rss/topsongs/limit=${Math.min(limit + 4, 25)}/json`,
      {},
      4500
    );
    const entries = Array.isArray(data?.feed?.entry) ? data.feed.entry : [];
    const list = [];
    for (const entry of entries) {
      const title = mediaSafety.sanitizeText(entry?.['im:name']?.label || '', 140, '');
      const artistName = mediaSafety.sanitizeText(entry?.['im:artist']?.label || '', 120, '');
      if (!title || mediaSafety.isRingtoneOrJunkTrack({ title, durationMs: 180000 })) continue;
      list.push({ title, artistName });
    }
    return list.slice(0, limit);
  } catch {
    return [];
  }
}

// =========================================================================
// Open-Closed Principle: Extensible Registries for Providers, Scoring & Auto-Next
// =========================================================================

export const searchProviderRegistry = new SearchProviderRegistry()
  .register({
    id: 'saavn',
    priority: 100,
    searchTracks: (q, ctx) => fetchSaavnFullTracks(q, ctx.countryCode, ctx.limit || 22, 1, ctx.signal),
  })
  .register({
    id: 'audius',
    priority: 60,
    searchTracks: (q, ctx) => fetchAudiusTracks(q, ctx.limit || 12, ctx.signal),
  });

export const trackScoringPipeline = new ScoringPipeline()
  .registerRule({
    id: 'title-match',
    score: (track, { qLower }) => {
      const t = (track.title || '').toLowerCase();
      if (t === qLower) return 130;
      if (t.startsWith(qLower)) return 90;
      if (t.includes(qLower)) return 65;
      return 0;
    },
  })
  .registerRule({
    id: 'author-match',
    score: (track, { qLower }) => {
      const a = (track.artistName || '').toLowerCase();
      if (a === qLower) return 120;
      if (a.includes(qLower)) return 85;
      return 0;
    },
  })
  .registerRule({
    id: 'word-overlap',
    score: (track, { queryWords }) => {
      if (!queryWords.length) return 0;
      const combined = `${(track.title || '').toLowerCase()} ${(track.artistName || '').toLowerCase()}`;
      const hits = queryWords.filter((w) => combined.includes(w)).length;
      return Math.round((hits / queryWords.length) * 65);
    },
  })
  .registerRule({
    id: 'youtube-originality-verification',
    score: (track, { ytCandidates }) => {
      const tLower = (track.title || '').toLowerCase();
      const aLower = (track.artistName || '').toLowerCase();
      for (let i = 0; i < Math.min(3, ytCandidates.length); i += 1) {
        const yt = ytCandidates[i];
        const ytTitleWords = normalizeWords(yt.canonicalTitle);
        const ytArtistWords = normalizeWords(yt.canonicalArtist);
        const titleMatched =
          ytTitleWords.length > 0 && ytTitleWords.slice(0, 3).every((w) => tLower.includes(w));
        const artistMatched =
          ytArtistWords.length === 0 ||
          ytArtistWords.some((w) => aLower.includes(w) || tLower.includes(w));
        if (titleMatched && artistMatched) {
          return (3 - i) * 45 + (yt.isVerifiedArtist ? 40 : 15);
        }
      }
      return 0;
    },
  })
  .registerRule({
    id: 'source-quality-and-originality',
    score: (track, { query }) => {
      let s = track.externalSource === 'SAAVN' ? 45 : 0;
      if (mediaSafety.hasUnoriginalModifier(track.title, query)) s -= 110;
      return s;
    },
  })
  .registerRule({
    id: 'region-and-popularity',
    score: (track, { location }) => {
      const combined = `${(track.title || '').toLowerCase()} ${(track.artistName || '').toLowerCase()}`;
      const tagWords = normalizeWords(location?.musicTag || '');
      let s = Math.min(30, Math.round((track.popularityScore || 60) / 3));
      if (tagWords.some((w) => combined.includes(w) || (track.genre || '').toLowerCase().includes(w))) {
        s += 18;
      }
      return s;
    },
  });

function isEligibleNextSong(candidate, finishedTrack, excludedTitlesOrKeys, options = {}) {
  if (!candidate || !finishedTrack) return false;
  if (String(candidate.id) === String(finishedTrack.id)) return false;
  if (finishedTrack.externalTrackId && candidate.externalTrackId === finishedTrack.externalTrackId) {
    return false;
  }

  // Avoid leaking generic built-in starter MP3s into live catalog Up Next queues
  if (
    options.excludeGenericStarter !== false &&
    candidate.externalSource === 'INTERNAL' &&
    finishedTrack.externalSource !== 'INTERNAL'
  ) {
    return false;
  }

  const excludedArr = excludedTitlesOrKeys instanceof Set
    ? Array.from(excludedTitlesOrKeys)
    : Array.isArray(excludedTitlesOrKeys)
      ? excludedTitlesOrKeys
      : [];

  const candBase = getBaseSongKey(candidate.title);
  const finBase = getBaseSongKey(finishedTrack.title);
  if (candBase && finBase && candBase === finBase) {
    return false;
  }
  const candNorm = normalizeTitleForComparison(candidate.title);
  const finNorm = normalizeTitleForComparison(finishedTrack.title);
  if (candNorm && finNorm && candNorm === finNorm) {
    return false;
  }
  if (areTitlesDuplicateOrVariant(candidate.title, finishedTrack.title, excludedArr)) {
    return false;
  }
  if (mediaSafety.hasUnoriginalModifier(candidate.title, '')) {
    return false;
  }
  // Enforce active state-language filter when specified
  if (
    Array.isArray(options.allowedLanguages) &&
    options.allowedLanguages.length > 0 &&
    !trackMatchesAllowedLanguages(candidate, options.allowedLanguages)
  ) {
    return false;
  }
  // Strictly enforce identical language for auto-next recommendations
  if (!languagesStrictlyMatch(finishedTrack, candidate)) {
    return false;
  }
  // Enforce active genre purity when playing inside or seeded by a specific genre
  if (options.activeGenreSpec) {
    const purity = evaluateGenrePurity(candidate, options.activeGenreSpec);
    if (!purity.allowed) return false;
  }
  return true;
}

function scoreRecommendation(candidate, finishedTrack, activeGenreSpec = null) {
  const finMood = inferTrackMood(finishedTrack).toLowerCase();
  const candMood = inferTrackMood(candidate).toLowerCase();
  const finGenre = String(finishedTrack.genre || '').toLowerCase();
  const candGenre = String(candidate.genre || '').toLowerCase();
  const finArtist = extractPrimaryArtist(finishedTrack.artistName).toLowerCase();
  const candArtist = String(candidate.artistName || '').toLowerCase();

  let score = Math.min(40, Math.round((candidate.popularityScore || 60) / 2));
  if (activeGenreSpec) {
    score += evaluateGenrePurity(candidate, activeGenreSpec).score;
  }
  if (finArtist && finArtist !== 'unknown artist' && candArtist.includes(finArtist)) {
    score += activeGenreSpec ? 75 : 120;
  }
  if (
    !isGenericUntaggedGenre(finGenre) &&
    !isGenericUntaggedGenre(candGenre) &&
    (candGenre.includes(finGenre) || finGenre.includes(candGenre))
  ) {
    score += 65;
  }
  if (finMood && candMood === finMood) {
    score += 55;
  }
  return score;
}

export const recommendationRegistry = new RecommendationStrategyRegistry()
  .registerStrategy({
    id: 'active-genre-strict-language',
    priority: 120,
    findNext: async ({ finishedTrack, excludedBaseKeys, location, genreContext }) => {
      const activeGenreSpec = resolveActiveGenreSpec(genreContext || finishedTrack);
      if (!activeGenreSpec) return null;

      const langProfile = getStateLanguageProfile(location);
      const stateAllowed = (genreContext?.languages || langProfile.languages || [])
        .map((l) => String(l || '').toLowerCase().trim())
        .filter((l) => l && l !== 'tamil');
      const trackLang = detectTrackLanguage(finishedTrack);
      const allowedLanguages =
        trackLang && trackLang !== 'unknown'
          ? stateAllowed.includes(trackLang)
            ? [trackLang, ...stateAllowed]
            : [trackLang]
          : stateAllowed;

      const cc = (location?.countryCode || 'IN').toUpperCase();
      const queries = activeGenreSpec.buildQueries(langProfile, location?.musicTag).slice(0, 3);
      const batches = await runWithConcurrency(
        queries.map((q) => () =>
          fetchSaavnFullTracks(q, cc, 24).then((rows) =>
            rows.map((t) => ({ ...t, _sourceQuery: q }))
          )
        ),
        networkHealthService.getCatalogConcurrency()
      );
      const audiusBatch = allowedLanguages.includes('english')
        ? await fetchAudiusTracks(activeGenreSpec.audiusQuery || activeGenreSpec.title, 16)
        : [];

      const pool = [...batches.flat(), ...audiusBatch, ...Array.from(trackCache.values())];
      const eligible = [];
      const seenIds = new Set();
      for (const item of pool) {
        if (!item || seenIds.has(String(item.id))) continue;
        seenIds.add(String(item.id));
        if (
          isEligibleNextSong(item, finishedTrack, excludedBaseKeys, {
            activeGenreSpec,
            allowedLanguages,
          })
        ) {
          eligible.push(item);
        }
      }
      if (eligible.length === 0) return null;
      const top = eligible.sort(
        (a, b) =>
          scoreRecommendation(b, finishedTrack, activeGenreSpec) -
          scoreRecommendation(a, finishedTrack, activeGenreSpec)
      )[0];
      return top
        ? {
            ...top,
            genre: activeGenreSpec.title,
            genreId: activeGenreSpec.id,
            mood: top.mood || activeGenreSpec.primaryMood,
          }
        : null;
    },
  })
  .registerStrategy({
    id: 'same-artist-strict-language',
    priority: 100,
    findNext: async ({ finishedTrack, excludedBaseKeys, location, service, genreContext }) => {
      const activeGenreSpec = resolveActiveGenreSpec(genreContext || finishedTrack);
      // Do not fall back outside active locked genre when no pure match exists
      if (activeGenreSpec) return null;

      const artist = extractPrimaryArtist(finishedTrack.artistName);
      const lang = detectTrackLanguage(finishedTrack);
      if (!artist || artist.toLowerCase() === 'unknown artist') return null;

      const cc = (location?.countryCode || 'IN').toUpperCase();
      const queries = lang !== 'unknown' ? [`${artist} ${lang}`, artist] : [artist];
      const batches = await Promise.all([
        fetchSaavnFullTracks(queries[0], cc, 24),
        lang === 'english' ? fetchAudiusTracks(artist, 12) : Promise.resolve([]),
        service.searchAuthorSongs(artist, '', location, 20),
      ]);

      const eligible = [];
      const seenIds = new Set();
      for (const track of batches.flat()) {
        if (!track || seenIds.has(String(track.id))) continue;
        seenIds.add(String(track.id));
        const candArtist = String(track.artistName || '').toLowerCase();
        const artistFirst = artist.toLowerCase();
        if (!candArtist.includes(artistFirst)) continue;
        if (isEligibleNextSong(track, finishedTrack, excludedBaseKeys)) {
          eligible.push(track);
        }
      }

      if (eligible.length === 0) return null;
      return eligible.sort(
        (a, b) => scoreRecommendation(b, finishedTrack) - scoreRecommendation(a, finishedTrack)
      )[0];
    },
  })
  .registerStrategy({
    id: 'genre-mood-strict-language',
    priority: 80,
    findNext: async ({ finishedTrack, excludedBaseKeys, location, genreContext }) => {
      const activeGenreSpec = resolveActiveGenreSpec(genreContext || finishedTrack);
      if (activeGenreSpec) return null;

      const lang = detectTrackLanguage(finishedTrack);
      if (lang === 'unknown') return null;

      const mood = inferTrackMood(finishedTrack);
      const rawGenre = mediaSafety.sanitizeText(finishedTrack.genre || '', 40, '');
      const cleanGenre =
        rawGenre && !isGenericUntaggedGenre(rawGenre)
          ? rawGenre
          : '';
      const moodTerm = mood !== 'Balanced' ? mood : '';

      const primaryQuery = [lang, moodTerm, cleanGenre, 'songs'].filter(Boolean).join(' ').trim();
      const fallbackQuery = [lang, moodTerm || 'melody', 'hits'].filter(Boolean).join(' ').trim();

      const cc = (location?.countryCode || 'IN').toUpperCase();
      const [saavnPrimary, saavnFallback, audiusEnglish] = await Promise.all([
        fetchSaavnFullTracks(primaryQuery, cc, 24),
        fallbackQuery !== primaryQuery ? fetchSaavnFullTracks(fallbackQuery, cc, 18) : Promise.resolve([]),
        lang === 'english' ? fetchAudiusTracks(`${moodTerm} ${cleanGenre}`.trim() || 'pop', 14) : Promise.resolve([]),
      ]);

      const eligible = [...saavnPrimary, ...saavnFallback, ...audiusEnglish].filter((t) =>
        isEligibleNextSong(t, finishedTrack, excludedBaseKeys)
      );
      if (eligible.length === 0) return null;

      return eligible.sort(
        (a, b) => scoreRecommendation(b, finishedTrack) - scoreRecommendation(a, finishedTrack)
      )[0];
    },
  })
  .registerStrategy({
    id: 'regional-same-language-genre-mood',
    priority: 40,
    findNext: async ({ finishedTrack, excludedBaseKeys, location, service, genreContext }) => {
      const activeGenreSpec = resolveActiveGenreSpec(genreContext || finishedTrack);
      if (activeGenreSpec) return null;

      const lang = detectTrackLanguage(finishedTrack);
      if (lang === 'unknown') return null;
      const regionalTop = await service.getLocationTop10(location);
      const finMood = inferTrackMood(finishedTrack).toLowerCase();
      const finGenre = String(finishedTrack.genre || '').toLowerCase();

      const eligible = regionalTop.filter((t) => {
        if (!isEligibleNextSong(t, finishedTrack, excludedBaseKeys)) return false;
        const sameMood = inferTrackMood(t).toLowerCase() === finMood;
        const candGenre = String(t.genre || '').toLowerCase();
        const sameGenre = Boolean(
          !isGenericUntaggedGenre(finGenre) &&
            !isGenericUntaggedGenre(candGenre) &&
            (candGenre.includes(finGenre) || finGenre.includes(candGenre))
        );
        return sameMood || sameGenre;
      });
      return (
        eligible.sort((a, b) => scoreRecommendation(b, finishedTrack) - scoreRecommendation(a, finishedTrack))[0] ||
        null
      );
    },
  });

export const openCatalogService = {
  getFeaturedTracks(limit = 10) {
    return STARTER_TRACKS.slice(0, limit);
  },

  async searchOfflineLibrary(query, limit = 25) {
    const cleanQ = mediaSafety.sanitizeText(query, 100, '').toLowerCase();
    await offlineDownloadManager.init().catch(() => {});
    const downloaded = offlineDownloadManager.getSnapshot().completed.map((rec) => rec.track).filter(Boolean);
    const pool = [...downloaded];
    const seen = new Set(pool.map((t) => String(t.id)));
    for (const cached of trackCache.values()) {
      if (cached?.id && !seen.has(String(cached.id)) && offlineDownloadManager.isDownloaded(cached)) {
        seen.add(String(cached.id));
        pool.push(cached);
      }
    }
    if (!cleanQ) return pool.slice(0, limit);
    return pool
      .filter(
        (t) =>
          (t.title || '').toLowerCase().includes(cleanQ) ||
          (t.artistName || '').toLowerCase().includes(cleanQ) ||
          (t.albumName || '').toLowerCase().includes(cleanQ) ||
          (t.genre || '').toLowerCase().includes(cleanQ)
      )
      .slice(0, limit);
  },

  /**
   * Loads up to 300 top hit songs for the selected location and refreshes ONLY once per
   * location change (persisted cleanly across app launches) unless forceRefresh is true.
   */
  async getLocationTopHits(location = DEFAULT_LOCATION, { forceRefresh = false, targetLimit = 300 } = {}) {
    const cap = Math.min(300, Math.max(10, Number(targetLimit) || 300));
    const persisted = await locationTop10Store.getForLocation(location);
    if (!forceRefresh && persisted && persisted.length > 0) {
      this.cacheTracks(persisted);
      return persisted.slice(0, cap);
    }

    await networkHealthService.refreshConnectivity().catch(() => {});
    if (networkHealthService.isOffline) {
      if (persisted && persisted.length > 0) {
        this.cacheTracks(persisted);
        return persisted.slice(0, cap);
      }
      const offlineTracks = await this.searchOfflineLibrary('', cap);
      return offlineTracks.length > 0 ? offlineTracks : STARTER_TRACKS.slice(0, cap);
    }

    const cc = (location?.countryCode || 'IN').toUpperCase();
    const countryName = getCountryDisplayName(location?.countryName || cc);
    const langProfile = getStateLanguageProfile(location);
    const stateTag = location?.musicTag || `${langProfile.displayLanguage} hits`;
    const allowedLanguages = langProfile.languages;
    const isSlow = networkHealthService.isSlowConnection;

    const batchResults = await runWithConcurrency(
      [
        () => fetchCountryChartTitles(cc, isSlow ? 10 : 20),
        () => searchYouTubeVerified(`${langProfile.displayLanguage} ${location?.state || ''} official top song`, location, isSlow ? 5 : 10),
        () => fetchSaavnPages(`${langProfile.displayLanguage} trending top songs`, cc, { pages: isSlow ? 2 : 4, perPage: isSlow ? 30 : 40 }),
        () => fetchSaavnPages(`${stateTag} latest hits`, cc, { pages: isSlow ? 2 : 3, perPage: isSlow ? 30 : 40 }),
        () => isSlow ? Promise.resolve([]) : fetchSaavnPages(`${langProfile.displayLanguage} evergreen melody hits`, cc, { pages: 2, perPage: 40 }),
        () => allowedLanguages.includes('english')
          ? fetchAudiusTracks(`${stateTag} ${countryName}`, isSlow ? 10 : 28)
          : Promise.resolve([]),
      ],
      isSlow ? 1 : 3
    );

    const [
      chartEntries,
      ytRegional,
      statePages,
      countryHitsPages,
      trendingPages,
      audiusPool,
    ] = batchResults;

    const chartQueries = [];
    for (let i = 0; i < Math.max(chartEntries.length, ytRegional.length); i += 1) {
      if (ytRegional[i]) {
        chartQueries.push(`${ytRegional[i].canonicalTitle} ${ytRegional[i].canonicalArtist}`.trim());
      }
      if (chartEntries[i]) {
        chartQueries.push(`${chartEntries[i].title} ${chartEntries[i].artistName}`.trim());
      }
    }

    const resolvedFromCharts = await runWithConcurrency(
      chartQueries.slice(0, isSlow ? 5 : 14).map((q) => () => fetchSaavnFullTracks(q, cc, 2, 1)),
      isSlow ? 1 : 3
    );

    const picked = [];
    const seen = new Set();

    const addUnique = (track) => {
      if (!track || picked.length >= cap) return;
      if (mediaSafety.hasUnoriginalModifier(track.title, '')) return;
      const baseKey = `${getBaseSongKey(track.title)}|${extractPrimaryArtist(track.artistName).toLowerCase()}`;
      if (seen.has(baseKey)) return;
      seen.add(baseKey);
      trackCache.set(track.id, track);
      picked.push(track);
    };

    const langMatchedChartHits = resolvedFromCharts
      .map((arr) => arr?.[0])
      .filter((t) => t && trackMatchesAllowedLanguages(t, allowedLanguages));

    // Strictly prioritize state-language hits first across Top Charts & state trending batches
    const primaryPool = [...statePages, ...langMatchedChartHits, ...countryHitsPages, ...trendingPages, ...audiusPool]
      .filter((t) => trackMatchesAllowedLanguages(t, allowedLanguages))
      .sort((a, b) => (b.popularityScore || 60) - (a.popularityScore || 60));

    for (const candidate of primaryPool) {
      if (picked.length >= cap) break;
      addUnique(candidate);
    }

    // Only if state-language catalog fell short of 50 tracks, blend remaining regional tracks
    // while strictly preventing Tamil tracks from leaking into non-Tamil regional charts
    if (picked.length < 50) {
      const allowTamilInRegion = allowedLanguages.includes('tamil');
      const overflow = [...resolvedFromCharts.map((arr) => arr?.[0]).filter(Boolean), ...countryHitsPages]
        .filter((t) => allowTamilInRegion || detectTrackLanguage(t) !== 'tamil')
        .sort((a, b) => (b.popularityScore || 60) - (a.popularityScore || 60));
      for (const candidate of overflow) {
        if (picked.length >= cap) break;
        addUnique(candidate);
      }
    }

    const finalList = picked.length > 0 ? picked.slice(0, cap) : STARTER_TRACKS.slice(0, cap);
    await locationTop10Store.saveForLocation(location, finalList);
    return finalList;
  },

  async getLocationTop10(location = DEFAULT_LOCATION, options = {}) {
    return this.getLocationTopHits(location, { ...options, targetLimit: options.targetLimit || 300 });
  },

  async searchOpenProviders(query, limit = 20, location = DEFAULT_LOCATION, { signal = undefined } = {}) {
    const cleanQuery = mediaSafety.sanitizeText(query, 100, '');
    if (!cleanQuery) return this.getLocationTop10(location);

    const cc = (location?.countryCode || 'IN').toUpperCase();
    const cacheKey = `${cc}|${cleanQuery.toLowerCase()}`;
    const cached = searchResultCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < SEARCH_CACHE_TTL_MS) {
      return cached.tracks.slice(0, limit);
    }

    if (networkHealthService.isOffline) {
      return this.searchOfflineLibrary(cleanQuery, limit);
    }

    const isSlow = networkHealthService.isSlowConnection;
    const providers = searchProviderRegistry.getAll();
    const [ytVerified, ...providerBatches] = await Promise.all([
      searchYouTubeVerified(cleanQuery, location, isSlow ? 4 : 8, signal),
      ...providers.map((p) =>
        p.searchTracks(cleanQuery, {
          countryCode: cc,
          limit: isSlow ? 14 : 20,
          location,
          signal,
        })
      ),
    ]);

    if (signal?.aborted) return [];

    const extraQueries = [];
    for (let i = 0; i < Math.min(isSlow ? 1 : 2, ytVerified.length); i += 1) {
      const cq = `${ytVerified[i].canonicalTitle} ${ytVerified[i].canonicalArtist}`.trim();
      if (
        cq &&
        cq.toLowerCase() !== cleanQuery.toLowerCase() &&
        !extraQueries.some((q) => q.toLowerCase() === cq.toLowerCase())
      ) {
        extraQueries.push(cq);
      }
    }

    if ((providerBatches[0]?.length || 0) < 4 && extraQueries.length === 0) {
      extraQueries.push(`${cleanQuery} top songs`);
    }

    const extraBatches =
      extraQueries.length > 0 && !signal?.aborted
        ? await runWithConcurrency(
            extraQueries.map((q) => () => fetchSaavnFullTracks(q, cc, 8, 1, signal)),
            networkHealthService.getCatalogConcurrency()
          )
        : [];

    if (signal?.aborted) return [];

    const merged = [];
    const seen = new Set();

    for (const track of [...providerBatches.flat(), ...extraBatches.flat()]) {
      const baseKey = `${getBaseSongKey(track.title)}|${extractPrimaryArtist(track.artistName).toLowerCase()}`;
      if (seen.has(baseKey)) continue;
      seen.add(baseKey);

      let enriched = track;
      const primaryYt = ytVerified[0];
      if (primaryYt) {
        const ytTitleWords = normalizeWords(primaryYt.canonicalTitle);
        const tLower = track.title.toLowerCase();
        if (ytTitleWords.length > 0 && ytTitleWords.slice(0, 2).every((w) => tLower.includes(w))) {
          enriched = {
            ...track,
            popularityScore: Math.max(
              track.popularityScore || 75,
              Math.min(100, 70 + Math.round(Math.log10(Math.max(10, primaryYt.viewsCount || 1000)) * 3))
            ),
          };
          trackCache.set(enriched.id, enriched);
        }
      }
      merged.push(enriched);
    }

    if (merged.length > 0) {
      const scoreCtx = {
        query: cleanQuery,
        qLower: cleanQuery.toLowerCase(),
        queryWords: normalizeWords(cleanQuery),
        ytCandidates: ytVerified,
        location,
      };
      const sorted = merged.sort(
        (a, b) => trackScoringPipeline.evaluate(b, scoreCtx) - trackScoringPipeline.evaluate(a, scoreCtx)
      );
      searchResultCache.set(cacheKey, { ts: Date.now(), tracks: sorted });
      return sorted.slice(0, limit);
    }

    const q = cleanQuery.toLowerCase();
    return STARTER_TRACKS.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artistName.toLowerCase().includes(q) ||
        (t.albumName && t.albumName.toLowerCase().includes(q)) ||
        (t.genre && t.genre.toLowerCase().includes(q))
    ).slice(0, limit);
  },

  async searchAuthorSongs(authorName, subquery = '', location = DEFAULT_LOCATION, limit = 220) {
    const cap = Math.min(250, Math.max(10, Number(limit) || 220));
    const cleanAuthor = mediaSafety.sanitizeText(authorName, 100, '');
    if (!cleanAuthor) return [];
    const cleanSub = mediaSafety.sanitizeText(subquery, 80, '');
    const cc = (location?.countryCode || 'IN').toUpperCase();
    const cacheKey = `${cc}|${cleanAuthor.toLowerCase()}`;

    let catalog = null;
    const cached = authorCatalogCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 300000) {
      catalog = cached.tracks;
    } else {
      const [
        saavnCorePages,
        saavnHitsPages,
        saavnBestPages,
        ytTracks,
        audiusTracks,
      ] = await Promise.all([
        fetchSaavnPages(cleanAuthor, cc, { pages: 5, perPage: 40 }),
        fetchSaavnPages(`${cleanAuthor} hits`, cc, { pages: 2, perPage: 40 }),
        fetchSaavnPages(`${cleanAuthor} melody songs`, cc, { pages: 2, perPage: 40 }),
        searchYouTubeVerified(`${cleanAuthor} official audio`, location, 10),
        fetchAudiusTracks(cleanAuthor, 28),
      ]);

      const authorWords = normalizeWords(cleanAuthor);
      const unique = [];
      const seen = new Set();

      const tryPush = (t) => {
        if (!t || unique.length >= 250) return;
        if (mediaSafety.hasUnoriginalModifier(t.title, '')) return;
        const baseKey = `${getBaseSongKey(t.title)}|${extractPrimaryArtist(t.artistName).toLowerCase()}`;
        if (seen.has(baseKey)) return;
        seen.add(baseKey);
        trackCache.set(t.id, t);
        unique.push(t);
      };

      const allSaavn = [...saavnCorePages, ...saavnHitsPages, ...saavnBestPages];

      // 1. Prioritize direct artist credit matches sorted by popularity
      const directAuthorMatches = allSaavn
        .filter((t) => {
          const aLower = (t.artistName || '').toLowerCase();
          return authorWords.length > 0 && authorWords.every((w) => aLower.includes(w));
        })
        .sort((a, b) => (b.popularityScore || 60) - (a.popularityScore || 60));
      directAuthorMatches.forEach(tryPush);

      // 2. Partial author matches and collaborations
      for (const t of allSaavn) {
        const aLower = (t.artistName || '').toLowerCase();
        if (authorWords.some((w) => aLower.includes(w))) {
          tryPush(t);
        }
      }

      // 3. Remaining matching pool + Audius + YouTube verified fills
      for (const t of [...allSaavn, ...audiusTracks]) {
        tryPush(t);
      }

      if (unique.length < 15 && ytTracks.length > 0) {
        const ytFollow = await Promise.all(
          ytTracks.slice(0, 6).map((yt) =>
            fetchSaavnFullTracks(`${yt.canonicalTitle} ${cleanAuthor}`, cc, 4, 1)
          )
        );
        ytFollow.flat().forEach(tryPush);
      }

      catalog = unique;
      authorCatalogCache.set(cacheKey, { ts: Date.now(), tracks: catalog });
    }

    if (!cleanSub) {
      return catalog.slice(0, cap);
    }

    const subLower = cleanSub.toLowerCase();
    const localFiltered = catalog.filter(
      (t) =>
        (t.title || '').toLowerCase().includes(subLower) ||
        (t.albumName || '').toLowerCase().includes(subLower) ||
        (t.genre || '').toLowerCase().includes(subLower) ||
        (t.artistName || '').toLowerCase().includes(subLower)
    );

    if (localFiltered.length >= 12) {
      return localFiltered.slice(0, cap);
    }

    const deeper = await fetchSaavnFullTracks(`${cleanAuthor} ${cleanSub}`, cc, 32, 1);
    const seenIds = new Set(localFiltered.map((t) => String(t.id)));
    const combined = [...localFiltered];
    for (const t of deeper) {
      if (!seenIds.has(String(t.id))) {
        seenIds.add(String(t.id));
        combined.push(t);
      }
    }
    return combined.slice(0, cap);
  },

  async findRelatedNextTrack(
    finishedTrack,
    excludedBaseKeys = new Set(),
    location = DEFAULT_LOCATION,
    options = {}
  ) {
    if (!finishedTrack) return null;
    return recommendationRegistry.resolveNext({
      finishedTrack,
      excludedBaseKeys,
      location,
      service: this,
      genreContext: options?.genreContext || null,
    });
  },

  /**
   * Builds an ordered Upcoming Song List for a searched/seed or genre track:
   * enforces active genre purity & state language strictly so untagged/wrong-genre
   * tracks never pollute the Up Next queue.
   */
  async buildUpcomingQueue(
    seedTrack,
    excludedBaseKeys = new Set(),
    location = DEFAULT_LOCATION,
    limit = 8,
    options = {}
  ) {
    if (!seedTrack) return [];
    const targetCount = Math.min(20, Math.max(1, Number(limit) || 8));
    const activeGenreSpec = resolveActiveGenreSpec(options?.genreContext || seedTrack);
    const langProfile = getStateLanguageProfile(location);
    const stateAllowed = (options?.genreContext?.languages || langProfile.languages || [])
      .map((l) => String(l || '').toLowerCase().trim())
      .filter((l) => l && l !== 'tamil');

    const lang = detectTrackLanguage(seedTrack);
    const allowedLanguages =
      activeGenreSpec
        ? lang && lang !== 'unknown'
          ? stateAllowed.includes(lang)
            ? [lang, ...stateAllowed]
            : [lang]
          : stateAllowed
        : lang && lang !== 'unknown'
          ? [lang]
          : stateAllowed;

    const artist = extractPrimaryArtist(seedTrack.artistName);
    const mood = inferTrackMood(seedTrack);
    const rawGenre = mediaSafety.sanitizeText(seedTrack.genre || '', 40, '');
    const cleanGenre = rawGenre && !isGenericUntaggedGenre(rawGenre) ? rawGenre : '';
    const cc = (location?.countryCode || 'IN').toUpperCase();

    const pool = [];
    if (activeGenreSpec) {
      const genreQueries = activeGenreSpec.buildQueries(langProfile, location?.musicTag).slice(0, 3);
      try {
        const batches = await runWithConcurrency(
          genreQueries.map((q) => () =>
            fetchSaavnFullTracks(q, cc, 24).then((rows) =>
              rows.map((t) => ({ ...t, _sourceQuery: q }))
            )
          ),
          networkHealthService.getCatalogConcurrency()
        );
        for (const b of batches) pool.push(...b);
        if (allowedLanguages.includes('english')) {
          const audiusRows = await fetchAudiusTracks(
            activeGenreSpec.audiusQuery || activeGenreSpec.title,
            16
          ).catch(() => []);
          pool.push(...audiusRows);
        }
      } catch {
        // Continue with cached genre matches
      }
    } else {
      const queries = [];
      if (artist && artist.toLowerCase() !== 'unknown artist') {
        queries.push(lang !== 'unknown' ? `${artist} ${lang}` : artist);
      }
      if (lang !== 'unknown') {
        queries.push([lang, mood !== 'Balanced' ? mood : '', cleanGenre, 'songs'].filter(Boolean).join(' ').trim());
      }

      try {
        const batches = await Promise.all([
          ...queries.slice(0, 2).map((q) => fetchSaavnFullTracks(q, cc, 24).catch(() => [])),
          lang === 'english' && artist
            ? fetchAudiusTracks(artist, 12).catch(() => [])
            : Promise.resolve([]),
          artist && artist.toLowerCase() !== 'unknown artist'
            ? this.searchAuthorSongs(artist, '', location, 20).catch(() => [])
            : Promise.resolve([]),
        ]);
        for (const batch of batches) {
          if (Array.isArray(batch)) pool.push(...batch);
        }
      } catch {
        // Continue with cached matches
      }
    }

    for (const cached of trackCache.values()) {
      pool.push(cached);
    }

    const chosen = [];
    const seenIds = new Set([String(seedTrack.id)]);
    const seenBaseKeys = new Set(excludedBaseKeys instanceof Set ? excludedBaseKeys : []);
    const seedBase = getBaseSongKey(seedTrack.title);
    if (seedBase) seenBaseKeys.add(seedBase);
    if (seedTrack.title) seenBaseKeys.add(seedTrack.title);

    const eligiblePool = [];
    for (const cand of pool) {
      if (!cand || seenIds.has(String(cand.id))) continue;
      if (
        !isEligibleNextSong(cand, seedTrack, seenBaseKeys, {
          activeGenreSpec,
          allowedLanguages,
        })
      ) {
        continue;
      }
      seenIds.add(String(cand.id));
      eligiblePool.push(cand);
    }

    eligiblePool.sort(
      (a, b) =>
        scoreRecommendation(b, seedTrack, activeGenreSpec) -
        scoreRecommendation(a, seedTrack, activeGenreSpec)
    );

    for (const cand of eligiblePool) {
      if (chosen.length >= targetCount) break;
      const candBase = getBaseSongKey(cand.title);
      if (candBase && seenBaseKeys.has(candBase)) continue;
      if (areTitlesDuplicateOrVariant(cand.title, seedTrack.title, Array.from(seenBaseKeys))) {
        continue;
      }
      if (candBase) seenBaseKeys.add(candBase);
      seenBaseKeys.add(cand.title);
      chosen.push(
        activeGenreSpec
          ? {
              ...cand,
              genre: activeGenreSpec.title,
              genreId: activeGenreSpec.id,
              mood: cand.mood || activeGenreSpec.primaryMood,
            }
          : cand
      );
    }

    return chosen;
  },

  async verifyStreamUrl(rawUrl) {
    const safeInitial = mediaSafety.validateTrustedAudioUrl(rawUrl);
    if (!safeInitial) return null;

    const cached = resolvedStreamUrlCache.get(safeInitial);
    if (cached && Date.now() - cached.ts < STREAM_CACHE_TTL_MS) {
      return cached.url;
    }

    if (!safeInitial.includes('api.audius.co/v1/tracks/')) {
      resolvedStreamUrlCache.set(safeInitial, { ts: Date.now(), url: safeInitial });
      return safeInitial;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), networkHealthService.getHttpTimeoutMs(4000));
    try {
      const res = await fetch(safeInitial, {
        method: 'HEAD',
        signal: controller.signal,
      });
      if (res.ok) {
        const resolvedUrl = mediaSafety.validateTrustedAudioUrl(res.url || safeInitial);
        const contentType = res.headers?.get('content-type');
        if (resolvedUrl && (!contentType || mediaSafety.isValidAudioContentType(contentType))) {
          resolvedStreamUrlCache.set(safeInitial, { ts: Date.now(), url: resolvedUrl });
          return resolvedUrl;
        }
      }
      resolvedStreamUrlCache.set(safeInitial, { ts: Date.now(), url: safeInitial });
      return safeInitial;
    } catch {
      resolvedStreamUrlCache.set(safeInitial, { ts: Date.now(), url: safeInitial });
      return safeInitial;
    } finally {
      clearTimeout(timer);
    }
  },

  getCachedTrack(trackId) {
    return trackCache.get(trackId) || null;
  },

  cacheTracks(list) {
    for (const track of list) {
      if (track?.id) trackCache.set(track.id, track);
    }
  },

  async fetchGenreCandidateTracks(queries = [], countryCode = 'IN', { pagesPerQuery = 3, perPage = 40, audiusQuery = '' } = {}) {
    const cc = (countryCode || 'IN').toUpperCase();
    const isSlow = networkHealthService.isSlowConnection;
    const factories = [];

    for (const q of queries.slice(0, isSlow ? 3 : 6)) {
      const clean = mediaSafety.sanitizeText(q, 80, '');
      if (!clean) continue;
      factories.push(async () => {
        const rows = await fetchSaavnPages(clean, cc, {
          pages: isSlow ? Math.min(2, pagesPerQuery) : pagesPerQuery,
          perPage: isSlow ? 30 : perPage,
        });
        return (Array.isArray(rows) ? rows : []).map((t) => ({ ...t, _sourceQuery: clean }));
      });
    }

    if (audiusQuery) {
      factories.push(async () => {
        const rows = await fetchAudiusTracks(audiusQuery, isSlow ? 14 : 30);
        return (Array.isArray(rows) ? rows : []).map((t) => ({ ...t, _sourceQuery: audiusQuery }));
      });
    }

    const batches = await runWithConcurrency(factories, networkHealthService.getCatalogConcurrency());
    return batches.flat().filter(Boolean);
  },

  async getPlaylists() {
    await playlistStore.load();
    return playlistStore.getAll();
  },

  async getPlaylist(publicId) {
    await playlistStore.load();
    return playlistStore.getOne(publicId);
  },

  createPlaylist({ name, description }) {
    return playlistStore.create({ name, description });
  },

  renamePlaylist(publicId, { name, description }) {
    return playlistStore.rename(publicId, { name, description });
  },

  deletePlaylist(publicId) {
    return playlistStore.remove(publicId);
  },

  addTrack(publicId, track) {
    return playlistStore.addTrack(publicId, track);
  },

  removeTrack(publicId, trackId) {
    return playlistStore.removeTrack(publicId, trackId);
  },
};
