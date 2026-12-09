import axios from 'axios';
import { mediaSafety } from '../utils/mediaSafety';
import { decryptSaavnMediaUrl } from '../utils/saavnCrypto';
import { DEFAULT_LOCATION, getCountryDisplayName } from './locationStore';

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

let localPlaylists = [
  {
    publicId: 'local-pl-1',
    name: 'Open Favorites',
    description: 'Full-length AirBeats tracks',
    coverImageUrl: null,
    publicVisible: false,
    trackCount: 2,
    tracks: [
      { position: 0, addedAt: new Date().toISOString(), track: STARTER_TRACKS[0] },
      { position: 1, addedAt: new Date().toISOString(), track: STARTER_TRACKS[2] },
    ],
  },
];

const trackCache = new Map(STARTER_TRACKS.map((t) => [t.id, t]));

const safeExternalHttp = axios.create({
  timeout: 6500,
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

  // Originality signals (official artist / label / official upload)
  if (cand.isVerifiedArtist) score += 75;
  else if (cand.isVerifiedChannel) score += 45;

  if (ownerLower.endsWith('- topic') || /(t-series|sony\s*music|saregama|zee\s*music|universal|warner|atlantic|republic|hybe|vevo)/i.test(ownerLower)) {
    score += 55;
  }

  if (/\b(official\s*audio|official\s*music\s*video)\b/i.test(titleLower)) score += 50;
  else if (/\b(official\s*video|official\s*lyric|full\s*song|lyrical)\b/i.test(titleLower)) score += 35;

  // Strongly penalize covers, remixes, slowed/sped-up edits, karaoke, 8D, live bootlegs unless requested
  if (mediaSafety.hasUnoriginalModifier(rawTitle, query)) {
    score -= 130;
  }

  // Standard full-song length check (1m50s to 6m20s)
  if (cand.durationMs >= 110000 && cand.durationMs <= 380000) {
    score += 25;
  }

  // Popularity weight (log scale on YouTube view count)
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
      { timeout: 5500 }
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

async function fetchSaavnFullTracks(query, countryCode = 'IN', limit = 15) {
  try {
    const { data } = await safeExternalHttp.get('https://www.jiosaavn.com/api.php', {
      params: {
        __call: 'search.getResults',
        _format: 'json',
        _marker: '0',
        cc: (countryCode || 'IN').toLowerCase(),
        includeMetaTags: '1',
        n: Math.min(Math.max(limit, 1), 25),
        q: query,
      },
      timeout: 6000,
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
      timeout: 5500,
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
      { timeout: 5500 }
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

  if (artistLower.includes(qLower)) score += 45;

  if (queryWords.length > 0) {
    const hits = queryWords.filter((w) => combined.includes(w)).length;
    score += Math.round((hits / queryWords.length) * 65);
  }

  // Match against top YouTube verified original results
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
      const ytBonus = (3 - i) * 45 + (yt.isVerifiedArtist ? 40 : 15);
      score += ytBonus;
      break;
    }
  }

  // Prefer official full-length high-bitrate CDN over fan uploads unless fan upload matches better
  if (track.externalSource === 'SAAVN') score += 45;

  // Strongly penalize covers, remixes, slowed/reverb, karaoke unless user asked for them
  if (mediaSafety.hasUnoriginalModifier(track.title, query)) {
    score -= 110;
  }

  // Regional language / culture flavor alignment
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

  async getLocationTop10(location = DEFAULT_LOCATION) {
    const cc = (location?.countryCode || 'IN').toUpperCase();
    const countryName = getCountryDisplayName(location?.countryName || cc);
    const stateTag = location?.musicTag || `${location?.state || ''} hits`;

    // Discover official Country chart titles + regional YouTube verified hits in parallel
    const [chartEntries, ytRegional, saavnStateHits, audiusPool] = await Promise.all([
      fetchCountryChartTitles(cc, 10),
      searchYouTubeVerified(`${location?.state || ''} ${countryName} ${stateTag} official song`, location, 6),
      fetchSaavnFullTracks(stateTag, cc, 10),
      fetchAudiusTracks(`${stateTag} ${countryName}`, 10),
    ]);

    // Merge target chart titles (regional YouTube verified + official country chart) to resolve as full songs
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
      const key = `${track.title.toLowerCase()}|${track.artistName.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      trackCache.set(track.id, track);
      picked.push(track);
    };

    // Interleave regional state full hits and resolved country Top 10 hits
    const maxLen = Math.max(saavnStateHits.length, resolvedFromCharts.length);
    for (let i = 0; i < maxLen && picked.length < 10; i += 1) {
      addUnique(saavnStateHits[i]);
      addUnique(resolvedFromCharts[i]?.[0]);
    }

    // Backfill remaining slots up to 10 from full-length Audius or Country hits
    for (const candidate of [...saavnStateHits, ...audiusPool]) {
      if (picked.length >= 10) break;
      addUnique(candidate);
    }

    return picked.length > 0 ? picked.slice(0, 10) : STARTER_TRACKS.slice(0, 10);
  },

  async searchOpenProviders(query, limit = 20, location = DEFAULT_LOCATION) {
    const cleanQuery = mediaSafety.sanitizeText(query, 100, '');
    if (!cleanQuery) return this.getLocationTop10(location);

    const cc = (location?.countryCode || 'IN').toUpperCase();

    // Step 1: Search YouTube FIRST and rank candidates by popularity + originality
    const ytVerified = await searchYouTubeVerified(cleanQuery, location, 8);
    const primaryYt = ytVerified[0];
    const secondaryYt = ytVerified[1];

    const searchQueries = [cleanQuery];
    if (primaryYt) {
      const canonicalQuery = `${primaryYt.canonicalTitle} ${primaryYt.canonicalArtist}`.trim();
      if (canonicalQuery && canonicalQuery.toLowerCase() !== cleanQuery.toLowerCase()) {
        searchQueries.push(canonicalQuery);
      }
    }
    if (secondaryYt) {
      const altQuery = `${secondaryYt.canonicalTitle} ${secondaryYt.canonicalArtist}`.trim();
      if (altQuery && !searchQueries.some((q) => q.toLowerCase() === altQuery.toLowerCase())) {
        searchQueries.push(altQuery);
      }
    }

    // Step 2: Resolve verified FULL-LENGTH audio streams (ZERO 30-second previews)
    const saavnBatches = await Promise.all(
      searchQueries.map((q) => fetchSaavnFullTracks(q, cc, 12))
    );
    const audiusTracks = await fetchAudiusTracks(searchQueries[searchQueries.length > 1 ? 1 : 0], 12);

    const merged = [];
    const seen = new Set();

    for (const track of [...saavnBatches.flat(), ...audiusTracks]) {
      const key = `${track.title.toLowerCase()}|${track.artistName.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      // Attach verified YouTube metadata signals if matched with primary YouTube original
      let enriched = track;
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
      return merged
        .sort(
          (a, b) =>
            scoreResolvedTrack(b, cleanQuery, ytVerified, location) -
            scoreResolvedTrack(a, cleanQuery, ytVerified, location)
        )
        .slice(0, limit);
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

  async verifyStreamUrl(rawUrl) {
    const safeInitial = mediaSafety.validateTrustedAudioUrl(rawUrl);
    if (!safeInitial) return null;

    if (!safeInitial.includes('api.audius.co/v1/tracks/')) {
      return safeInitial;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetch(safeInitial, {
        method: 'HEAD',
        signal: controller.signal,
      });
      if (!res.ok) return null;

      const resolvedUrl = mediaSafety.validateTrustedAudioUrl(res.url || safeInitial);
      if (!resolvedUrl) return null;

      const contentType = res.headers?.get('content-type');
      if (contentType && !mediaSafety.isValidAudioContentType(contentType)) {
        return null;
      }
      return resolvedUrl;
    } catch {
      return null;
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

  getPlaylists() {
    return localPlaylists.map((pl) => ({ ...pl, trackCount: pl.tracks.length }));
  },

  getPlaylist(publicId) {
    const pl = localPlaylists.find((p) => p.publicId === publicId);
    if (!pl) throw new Error('Playlist not found.');
    return { ...pl, trackCount: pl.tracks.length };
  },

  createPlaylist({ name, description }) {
    const created = {
      publicId: `local-pl-${Date.now()}`,
      name: mediaSafety.sanitizeText(name, 120, 'My Playlist'),
      description: mediaSafety.sanitizeText(description, 500, null),
      coverImageUrl: null,
      publicVisible: false,
      trackCount: 0,
      tracks: [],
    };
    localPlaylists = [created, ...localPlaylists];
    return created;
  },

  deletePlaylist(publicId) {
    localPlaylists = localPlaylists.filter((p) => p.publicId !== publicId);
  },

  addTrack(publicId, track) {
    const pl = localPlaylists.find((p) => p.publicId === publicId);
    const resolved = typeof track === 'object' ? mediaSafety.sanitizeTrack(track) : trackCache.get(track);
    if (!pl || !resolved) throw new Error('Playlist or track not found.');
    if (pl.tracks.some((item) => item.track.id === resolved.id)) {
      throw new Error('Track is already in this playlist.');
    }
    pl.tracks.push({
      position: pl.tracks.length,
      addedAt: new Date().toISOString(),
      track: resolved,
    });
    pl.trackCount = pl.tracks.length;
    return { ...pl };
  },

  removeTrack(publicId, trackId) {
    const pl = localPlaylists.find((p) => p.publicId === publicId);
    if (!pl) throw new Error('Playlist not found.');
    pl.tracks = pl.tracks
      .filter((item) => item.track.id !== trackId)
      .map((item, idx) => ({ ...item, position: idx }));
    pl.trackCount = pl.tracks.length;
    return { ...pl };
  },
};
