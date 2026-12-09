import axios from 'axios';
import { mediaSafety } from '../utils/mediaSafety';
import { decryptSaavnMediaUrl } from '../utils/saavnCrypto';
import { DEFAULT_LOCATION, getCountryDisplayName } from './locationStore';
import { playlistStore } from './playlistStore';

const locationTop10Cache = new Map();
const searchResultCache = new Map();
const authorCatalogCache = new Map();
const resolvedStreamUrlCache = new Map();

const LOCATION_CACHE_TTL_MS = 180000;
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
  timeout: 5500,
  maxContentLength: 2500000,
  maxBodyLength: 2500000,
  maxRedirects: 0,
  headers: { Accept: 'application/json' },
});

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

/**
 * Strips version/movie/remix parentheticals so alternate versions of the same song
 * are detected cleanly and never auto-played back-to-back.
 */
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

async function searchYouTubeVerified(query, location = DEFAULT_LOCATION, limit = 8) {
  const gl = (location?.countryCode || 'IN').toUpperCase();
  try {
    const { data } = await safeExternalHttp.post(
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
      { timeout: 4500 }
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

async function fetchSaavnFullTracks(query, countryCode = 'IN', limit = 20) {
  try {
    const { data } = await safeExternalHttp.get('https://www.jiosaavn.com/api.php', {
      params: {
        __call: 'search.getResults',
        _format: 'json',
        _marker: '0',
        cc: (countryCode || 'IN').toLowerCase(),
        includeMetaTags: '1',
        n: Math.min(Math.max(limit, 1), 30),
        q: query,
      },
      timeout: 5000,
    });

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

      const track = mediaSafety.sanitizeTrack(
        {
          id: hashStringToPositiveInt(`saavn-${item.id || item.song}-${item.primary_artists || ''}`),
          externalSource: 'SAAVN',
          externalTrackId: mediaSafety.sanitizeText(String(item.id || ''), 64, 'saavn'),
          title: item.song || item.title,
          artistName: item.primary_artists || item.singers || item.more_info?.music || 'Unknown Artist',
          albumName: item.album || 'Single',
          albumArtUrl: rawArt,
          playbackUrl: fullStreamUrl,
          durationMs: durationSec * 1000,
          genre: item.language ? item.language[0].toUpperCase() + item.language.slice(1) : 'Official Audio',
          explicitContent: item.explicit_content === 1 || item.explicit_content === '1',
          audioQualityKbps: has320 ? 320 : 160,
          popularityScore: Math.min(100, 72 + Math.round(Math.log10(Math.max(10, Number(item.play_count) || 1000)) * 4)),
        },
        { filterRingtones: true }
      );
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

async function fetchAudiusTracks(query, limit = 12) {
  try {
    const { data } = await safeExternalHttp.get('https://api.audius.co/v1/tracks/search', {
      params: { query, app_name: 'AirBeats' },
      timeout: 4500,
    });
    const items = Array.isArray(data?.data) ? data.data : [];
    const results = [];
    for (const item of items) {
      if (results.length >= limit) break;
      const durationSec = Number(item.duration) || 0;
      if (durationSec < 90 || item.is_streamable === false || !item.id) continue;

      const safeId = mediaSafety.sanitizeText(String(item.id), 64, '');
      if (!safeId) continue;

      const streamEndpoint = `https://api.audius.co/v1/tracks/${encodeURIComponent(safeId)}/stream?app_name=AirBeats`;
      const track = mediaSafety.sanitizeTrack(
        {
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
          explicitContent: false,
          audioQualityKbps: 320,
          popularityScore: Math.min(100, 60 + Math.round(Math.log10(Math.max(10, Number(item.play_count) || 10)) * 7)),
        },
        { filterRingtones: true }
      );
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
    const { data } = await safeExternalHttp.get(
      `https://itunes.apple.com/${cc}/rss/topsongs/limit=${Math.min(limit + 4, 25)}/json`,
      { timeout: 4500 }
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

function scoreResolvedTrack(track, query, ytCandidates = [], location = DEFAULT_LOCATION) {
  const qLower = String(query || '').toLowerCase().trim();
  const titleLower = (track.title || '').toLowerCase();
  const artistLower = (track.artistName || '').toLowerCase();
  const combined = `${titleLower} ${artistLower}`;
  const queryWords = normalizeWords(qLower);

  let score = 0;
  if (titleLower === qLower) score += 130;
  else if (titleLower.startsWith(qLower)) score += 90;
  else if (titleLower.includes(qLower)) score += 65;

  // Give strong author/artist match priority when searching an author name
  if (artistLower === qLower) score += 120;
  else if (artistLower.includes(qLower)) score += 85;

  if (queryWords.length > 0) {
    const hits = queryWords.filter((w) => combined.includes(w)).length;
    score += Math.round((hits / queryWords.length) * 65);
  }

  for (let i = 0; i < Math.min(3, ytCandidates.length); i += 1) {
    const yt = ytCandidates[i];
    const ytTitleWords = normalizeWords(yt.canonicalTitle);
    const ytArtistWords = normalizeWords(yt.canonicalArtist);
    const titleMatched =
      ytTitleWords.length > 0 &&
      ytTitleWords.slice(0, 3).every((w) => titleLower.includes(w));
    const artistMatched =
      ytArtistWords.length === 0 ||
      ytArtistWords.some((w) => artistLower.includes(w) || titleLower.includes(w));

    if (titleMatched && artistMatched) {
      score += (3 - i) * 45 + (yt.isVerifiedArtist ? 40 : 15);
      break;
    }
  }

  if (track.externalSource === 'SAAVN') score += 45;
  if (mediaSafety.hasUnoriginalModifier(track.title, query)) {
    score -= 110;
  }

  const tagWords = normalizeWords(location?.musicTag || '');
  if (tagWords.some((w) => combined.includes(w) || (track.genre || '').toLowerCase().includes(w))) {
    score += 18;
  }

  score += Math.min(30, Math.round((track.popularityScore || 60) / 3));
  return score;
}

export const openCatalogService = {
  getFeaturedTracks(limit = 10) {
    return STARTER_TRACKS.slice(0, limit);
  },

  async getLocationTop10(location = DEFAULT_LOCATION, { forceRefresh = false } = {}) {
    const cc = (location?.countryCode || 'IN').toUpperCase();
    const countryName = getCountryDisplayName(location?.countryName || cc);
    const stateTag = location?.musicTag || `${location?.state || ''} hits`;
    const cacheKey = `${cc}|${location?.state || ''}`;

    if (!forceRefresh) {
      const hit = locationTop10Cache.get(cacheKey);
      if (hit && Date.now() - hit.ts < LOCATION_CACHE_TTL_MS) {
        return hit.tracks;
      }
    }

    const [chartEntries, ytRegional, saavnStateHits, audiusPool] = await Promise.all([
      fetchCountryChartTitles(cc, 10),
      searchYouTubeVerified(`${location?.state || ''} ${countryName} ${stateTag} official song`, location, 6),
      fetchSaavnFullTracks(stateTag, cc, 12),
      fetchAudiusTracks(`${stateTag} ${countryName}`, 10),
    ]);

    const chartQueries = [];
    for (let i = 0; i < Math.max(chartEntries.length, ytRegional.length); i += 1) {
      if (ytRegional[i]) {
        chartQueries.push(`${ytRegional[i].canonicalTitle} ${ytRegional[i].canonicalArtist}`.trim());
      }
      if (chartEntries[i]) {
        chartQueries.push(`${chartEntries[i].title} ${chartEntries[i].artistName}`.trim());
      }
    }

    const resolvedFromCharts = await Promise.all(
      chartQueries.slice(0, 10).map((q) => fetchSaavnFullTracks(q, cc, 2))
    );

    const picked = [];
    const seen = new Set();

    const addUnique = (track) => {
      if (!track || picked.length >= 10) return;
      if (mediaSafety.hasUnoriginalModifier(track.title, '')) return;
      const baseKey = `${getBaseSongKey(track.title)}|${extractPrimaryArtist(track.artistName).toLowerCase()}`;
      if (seen.has(baseKey)) return;
      seen.add(baseKey);
      trackCache.set(track.id, track);
      picked.push(track);
    };

    const maxLen = Math.max(saavnStateHits.length, resolvedFromCharts.length);
    for (let i = 0; i < maxLen && picked.length < 10; i += 1) {
      addUnique(saavnStateHits[i]);
      addUnique(resolvedFromCharts[i]?.[0]);
    }

    for (const candidate of [...saavnStateHits, ...audiusPool]) {
      if (picked.length >= 10) break;
      addUnique(candidate);
    }

    const finalList = picked.length > 0 ? picked.slice(0, 10) : STARTER_TRACKS.slice(0, 10);
    locationTop10Cache.set(cacheKey, { ts: Date.now(), tracks: finalList });
    return finalList;
  },

  async searchOpenProviders(query, limit = 20, location = DEFAULT_LOCATION) {
    const cleanQuery = mediaSafety.sanitizeText(query, 100, '');
    if (!cleanQuery) return this.getLocationTop10(location);

    const cc = (location?.countryCode || 'IN').toUpperCase();
    const cacheKey = `${cc}|${cleanQuery.toLowerCase()}`;
    const cached = searchResultCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < SEARCH_CACHE_TTL_MS) {
      return cached.tracks.slice(0, limit);
    }

    // Launch YouTube, JioSaavn, and Audius concurrently for fast search & author top songs
    const [ytVerified, saavnDirect, audiusDirect] = await Promise.all([
      searchYouTubeVerified(cleanQuery, location, 8),
      fetchSaavnFullTracks(cleanQuery, cc, 22),
      fetchAudiusTracks(cleanQuery, 12),
    ]);

    const extraQueries = [];
    for (let i = 0; i < Math.min(2, ytVerified.length); i += 1) {
      const cq = `${ytVerified[i].canonicalTitle} ${ytVerified[i].canonicalArtist}`.trim();
      if (
        cq &&
        cq.toLowerCase() !== cleanQuery.toLowerCase() &&
        !extraQueries.some((q) => q.toLowerCase() === cq.toLowerCase())
      ) {
        extraQueries.push(cq);
      }
    }

    // If initial query returned few results (e.g., author spelling variant), add top-songs query
    if (saavnDirect.length < 4 && extraQueries.length === 0) {
      extraQueries.push(`${cleanQuery} top songs`);
    }

    const extraBatches =
      extraQueries.length > 0
        ? await Promise.all(extraQueries.map((q) => fetchSaavnFullTracks(q, cc, 8)))
        : [];

    const merged = [];
    const seen = new Set();

    for (const track of [...saavnDirect, ...extraBatches.flat(), ...audiusDirect]) {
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
      const sorted = merged.sort(
        (a, b) =>
          scoreResolvedTrack(b, cleanQuery, ytVerified, location) -
          scoreResolvedTrack(a, cleanQuery, ytVerified, location)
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

  async searchAuthorSongs(authorName, subquery = '', location = DEFAULT_LOCATION, limit = 24) {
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
      const [saavnTracks, ytTracks, audiusTracks] = await Promise.all([
        fetchSaavnFullTracks(cleanAuthor, cc, 28),
        searchYouTubeVerified(`${cleanAuthor} official audio`, location, 6),
        fetchAudiusTracks(cleanAuthor, 8),
      ]);

      const authorWords = normalizeWords(cleanAuthor);
      const unique = [];
      const seen = new Set();

      const tryPush = (t) => {
        if (!t) return;
        const baseKey = `${getBaseSongKey(t.title)}|${extractPrimaryArtist(t.artistName).toLowerCase()}`;
        if (seen.has(baseKey)) return;
        seen.add(baseKey);
        unique.push(t);
      };

      // Prioritize tracks actually by or featuring this author
      for (const t of saavnTracks) {
        const aLower = (t.artistName || '').toLowerCase();
        if (authorWords.some((w) => aLower.includes(w))) {
          tryPush(t);
        }
      }
      for (const t of [...saavnTracks, ...audiusTracks]) {
        tryPush(t);
      }

      if (unique.length < 5 && ytTracks.length > 0) {
        const ytFollow = await Promise.all(
          ytTracks.slice(0, 3).map((yt) =>
            fetchSaavnFullTracks(`${yt.canonicalTitle} ${cleanAuthor}`, cc, 2)
          )
        );
        ytFollow.flat().forEach(tryPush);
      }

      catalog = unique;
      authorCatalogCache.set(cacheKey, { ts: Date.now(), tracks: catalog });
    }

    if (!cleanSub) {
      return catalog.slice(0, limit);
    }

    const subLower = cleanSub.toLowerCase();
    const localFiltered = catalog.filter(
      (t) =>
        (t.title || '').toLowerCase().includes(subLower) ||
        (t.albumName || '').toLowerCase().includes(subLower) ||
        (t.genre || '').toLowerCase().includes(subLower)
    );

    if (localFiltered.length >= 3) {
      return localFiltered.slice(0, limit);
    }

    // Fetch deeper author + song query when local top catalog doesn't cover the user's filter
    const deeper = await fetchSaavnFullTracks(`${cleanAuthor} ${cleanSub}`, cc, 12);
    const seenIds = new Set(localFiltered.map((t) => String(t.id)));
    const combined = [...localFiltered];
    for (const t of deeper) {
      if (!seenIds.has(String(t.id))) {
        seenIds.add(String(t.id));
        combined.push(t);
      }
    }
    return combined.slice(0, limit);
  },

  async findRelatedNextTrack(finishedTrack, excludedBaseKeys = new Set(), location = DEFAULT_LOCATION) {
    if (!finishedTrack) return null;
    const finishedBase = getBaseSongKey(finishedTrack.title);
    const artist = extractPrimaryArtist(finishedTrack.artistName);

    const isEligible = (cand) => {
      if (!cand) return false;
      if (String(cand.id) === String(finishedTrack.id)) return false;
      if (finishedTrack.externalTrackId && cand.externalTrackId === finishedTrack.externalTrackId) {
        return false;
      }
      const base = getBaseSongKey(cand.title);
      if (base && (base === finishedBase || excludedBaseKeys.has(base))) {
        return false;
      }
      if (mediaSafety.hasUnoriginalModifier(cand.title, '')) {
        return false;
      }
      return true;
    };

    // 1. Prioritize another different song by the same author
    if (artist && artist.toLowerCase() !== 'unknown artist') {
      const artistSongs = await this.searchAuthorSongs(artist, '', location, 16);
      const match = artistSongs.find(isEligible);
      if (match) return match;
    }

    // 2. Fallback to same genre or current location Top 10 different song
    if (finishedTrack.genre) {
      const genreSongs = await this.searchOpenProviders(finishedTrack.genre, 10, location);
      const match = genreSongs.find(isEligible);
      if (match) return match;
    }

    const regionalTop = await this.getLocationTop10(location);
    return regionalTop.find(isEligible) || null;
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
    const timer = setTimeout(() => controller.abort(), 4000);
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
