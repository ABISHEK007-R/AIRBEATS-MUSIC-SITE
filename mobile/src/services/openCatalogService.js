import axios from 'axios';
import { mediaSafety } from '../utils/mediaSafety';
import { DEFAULT_LOCATION } from './locationStore';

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
  timeout: 7000,
  maxContentLength: 1500000,
  maxBodyLength: 1500000,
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

function scoreTrackRelevance(track, query, location) {
  const qLower = (query || '').toLowerCase().trim();
  const titleLower = (track.title || '').toLowerCase();
  const artistLower = (track.artistName || '').toLowerCase();
  const combined = `${titleLower} ${artistLower}`;
  const queryWords = normalizeWords(qLower);

  let score = 0;
  if (titleLower === qLower) score += 140;
  else if (titleLower.startsWith(qLower)) score += 90;
  else if (titleLower.includes(qLower)) score += 60;

  if (artistLower.includes(qLower)) score += 45;

  if (queryWords.length > 0) {
    const matchedWords = queryWords.filter((w) => combined.includes(w)).length;
    score += Math.round((matchedWords / queryWords.length) * 55);
  }

  // Prefer full-length streams over 30s preview clips when relevance is similar.
  if (track.externalSource === 'AUDIUS' || track.externalSource === 'INTERNAL') {
    score += 35;
  }

  // Penalize unofficial covers / karaoke / tributes.
  if (/\b(cover|tribute|karaoke|instrumental|8d|slowed|reverb|sped up)\b/i.test(titleLower)) {
    score -= 35;
  }

  // Location / state cultural flavor bonus
  const tagWords = normalizeWords(location?.musicTag || '');
  if (tagWords.some((w) => combined.includes(w) || (track.genre || '').toLowerCase().includes(w))) {
    score += 20;
  }

  score += Math.min(20, Math.round((track.popularityScore || 50) / 5));
  return score;
}

function findFullLengthAudiusMatch(title, artistName, audiusTracks) {
  const titleWords = normalizeWords(title);
  const artistWords = normalizeWords(artistName);
  if (titleWords.length === 0) return null;

  for (const aud of audiusTracks) {
    const audTitle = (aud.title || '').toLowerCase();
    const audArtist = (aud.artistName || '').toLowerCase();
    const titleHit = titleWords.slice(0, 2).every((w) => audTitle.includes(w));
    const artistHit = artistWords.length === 0 || artistWords.some((w) => audArtist.includes(w) || audTitle.includes(w));
    if (titleHit && artistHit) {
      return aud;
    }
  }
  return null;
}

async function fetchAudiusTracks(query, limit = 20) {
  try {
    const { data } = await safeExternalHttp.get('https://api.audius.co/v1/tracks/search', {
      params: { query, app_name: 'AirBeats' },
    });
    const items = Array.isArray(data?.data) ? data.data : [];
    const results = [];
    for (const item of items) {
      if (results.length >= limit) break;
      const durationSec = Number(item.duration) || 0;
      if (durationSec < 90 || item.is_streamable === false || !item.id) {
        continue;
      }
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
          genre: item.genre,
          explicitContent: false,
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

async function fetchItunesSearch(query, countryCode = 'IN', limit = 20) {
  try {
    const { data } = await safeExternalHttp.get('https://itunes.apple.com/search', {
      params: {
        term: query,
        country: (countryCode || 'IN').toLowerCase(),
        media: 'music',
        entity: 'song',
        limit: Math.min(Math.max(limit, 1), 25),
      },
    });
    const items = Array.isArray(data?.results) ? data.results : [];
    const results = [];
    for (const item of items) {
      const rawArt = typeof item.artworkUrl100 === 'string'
        ? item.artworkUrl100.replace('100x100bb', '500x500bb')
        : null;
      const track = mediaSafety.sanitizeTrack(
        {
          id: Number(item.trackId) || Date.now() + results.length,
          externalSource: 'ITUNES',
          externalTrackId: String(item.trackId || ''),
          title: item.trackName,
          artistName: item.artistName,
          albumName: item.collectionName,
          albumArtUrl: rawArt,
          playbackUrl: item.previewUrl,
          durationMs: Math.max(1000, Number(item.trackTimeMillis) || 0),
          genre: item.primaryGenreName,
          explicitContent: item.trackExplicitness === 'explicit',
          popularityScore: 85,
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

async function fetchItunesCountryTopChart(countryCode = 'IN', limit = 12) {
  try {
    const cc = (countryCode || 'IN').toLowerCase();
    const { data } = await safeExternalHttp.get(
      `https://itunes.apple.com/${cc}/rss/topsongs/limit=${Math.min(limit + 5, 25)}/json`
    );
    const entries = Array.isArray(data?.feed?.entry) ? data.feed.entry : [];
    const results = [];
    for (const entry of entries) {
      if (results.length >= limit) break;
      const links = Array.isArray(entry.link) ? entry.link : [];
      const audioLink = links.find((l) => l?.attributes?.type?.includes('audio'))?.attributes?.href;
      const images = Array.isArray(entry['im:image']) ? entry['im:image'] : [];
      const art = images[images.length - 1]?.label || null;
      const idStr = entry.id?.attributes?.['im:id'] || String(results.length + 1);
      const durationMs = Number(links.find((l) => l?.['im:duration'])?.['im:duration']?.label) || 180000;

      const track = mediaSafety.sanitizeTrack(
        {
          id: Number(idStr) || hashStringToPositiveInt(`rss-${cc}-${idStr}`),
          externalSource: 'ITUNES',
          externalTrackId: String(idStr),
          title: entry['im:name']?.label,
          artistName: entry['im:artist']?.label,
          albumName: entry['im:collection']?.['im:name']?.label || 'Top Chart',
          albumArtUrl: art,
          playbackUrl: audioLink,
          durationMs,
          genre: entry.category?.attributes?.label || 'Top Hits',
          explicitContent: false,
          popularityScore: 98 - results.length,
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

export const openCatalogService = {
  getFeaturedTracks(limit = 10) {
    return STARTER_TRACKS.slice(0, limit);
  },

  async getLocationTop10(location = DEFAULT_LOCATION) {
    const cc = (location?.countryCode || 'IN').toUpperCase();
    const stateQuery = location?.musicTag || `${location?.state || ''} hits`;

    const [countryChart, stateHits, audiusPool] = await Promise.all([
      fetchItunesCountryTopChart(cc, 10),
      fetchItunesSearch(stateQuery, cc, 10),
      fetchAudiusTracks(stateQuery, 12),
    ]);

    // Interleave state regional hits + country Top 10 chart and upgrade with full-length Audius streams when matched.
    const combined = [];
    const seenKeys = new Set();
    const maxLen = Math.max(stateHits.length, countryChart.length);

    for (let i = 0; i < maxLen && combined.length < 10; i += 1) {
      for (const candidate of [stateHits[i], countryChart[i]]) {
        if (!candidate || combined.length >= 10) continue;
        const key = `${candidate.title.toLowerCase()}|${candidate.artistName.toLowerCase()}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        const fullMatch = findFullLengthAudiusMatch(candidate.title, candidate.artistName, audiusPool);
        if (fullMatch) {
          const upgraded = {
            ...candidate,
            externalSource: 'AUDIUS',
            playbackUrl: fullMatch.playbackUrl,
            durationMs: fullMatch.durationMs,
          };
          trackCache.set(upgraded.id, upgraded);
          combined.push(upgraded);
        } else {
          combined.push(candidate);
        }
      }
    }

    if (combined.length > 0) {
      return combined.slice(0, 10);
    }
    if (audiusPool.length > 0) {
      return audiusPool.slice(0, 10);
    }
    return STARTER_TRACKS.slice(0, 10);
  },

  async searchOpenProviders(query, limit = 20, location = DEFAULT_LOCATION) {
    const cleanQuery = mediaSafety.sanitizeText(query, 100, '');
    if (!cleanQuery) return this.getLocationTop10(location);

    const cc = (location?.countryCode || 'IN').toUpperCase();

    const [audiusTracks, itunesTracks] = await Promise.all([
      fetchAudiusTracks(cleanQuery, 20),
      fetchItunesSearch(cleanQuery, cc, 20),
    ]);

    // Merge official iTunes matches (upgraded with full-length Audius streams when matched) + Audius full-length matches.
    const merged = [];
    const seen = new Set();

    for (const itTrack of itunesTracks) {
      const key = `${itTrack.title.toLowerCase()}|${itTrack.artistName.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const fullMatch = findFullLengthAudiusMatch(itTrack.title, itTrack.artistName, audiusTracks);
      if (fullMatch) {
        const upgraded = {
          ...itTrack,
          externalSource: 'AUDIUS',
          playbackUrl: fullMatch.playbackUrl,
          durationMs: fullMatch.durationMs,
        };
        trackCache.set(upgraded.id, upgraded);
        merged.push(upgraded);
      } else {
        merged.push(itTrack);
      }
    }

    for (const audTrack of audiusTracks) {
      const key = `${audTrack.title.toLowerCase()}|${audTrack.artistName.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(audTrack);
    }

    if (merged.length > 0) {
      return merged
        .sort((a, b) => scoreTrackRelevance(b, cleanQuery, location) - scoreTrackRelevance(a, cleanQuery, location))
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
    const timer = setTimeout(() => controller.abort(), 8000);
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
