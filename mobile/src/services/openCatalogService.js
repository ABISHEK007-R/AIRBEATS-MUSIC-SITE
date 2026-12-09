import axios from 'axios';
import { mediaSafety } from '../utils/mediaSafety';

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
  maxContentLength: 1024 * 1024,
  maxBodyLength: 1024 * 1024,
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

export const openCatalogService = {
  getFeaturedTracks(limit = 20) {
    return STARTER_TRACKS.slice(0, limit);
  },

  async searchOpenProviders(query, limit = 20) {
    const cleanQuery = mediaSafety.sanitizeText(query, 100, '');
    if (!cleanQuery) return STARTER_TRACKS.slice(0, limit);

    // 1. Primary: Audius Open API for full-length songs (no 30-second trial cutoff).
    try {
      const { data } = await safeExternalHttp.get('https://api.audius.co/v1/tracks/search', {
        params: {
          query: cleanQuery,
          app_name: 'AirBeats',
        },
      });

      const items = Array.isArray(data?.data) ? data.data : [];
      const fullTracks = [];
      for (const item of items) {
        if (fullTracks.length >= limit) break;
        const durationSec = Number(item.duration) || 0;
        if (durationSec <= 35 || item.is_streamable === false || !item.id) {
          continue;
        }
        const safeId = mediaSafety.sanitizeText(String(item.id), 64, '');
        if (!safeId) continue;

        const streamEndpoint = `https://api.audius.co/v1/tracks/${encodeURIComponent(safeId)}/stream?app_name=AirBeats`;
        const track = mediaSafety.sanitizeTrack({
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
          popularityScore: 90,
        });
        if (track) {
          trackCache.set(track.id, track);
          fullTracks.push(track);
        }
      }
      if (fullTracks.length > 0) {
        return fullTracks;
      }
    } catch {
      // Fall through cleanly to secondary open search.
    }

    // 2. Fallback: Apple iTunes Search API if Audius has zero matches.
    try {
      const { data } = await safeExternalHttp.get('https://itunes.apple.com/search', {
        params: {
          term: cleanQuery,
          media: 'music',
          entity: 'song',
          limit: Math.min(Math.max(limit, 1), 25),
        },
      });

      const items = Array.isArray(data?.results) ? data.results : [];
      const sanitized = [];
      for (const item of items) {
        const rawArt = typeof item.artworkUrl100 === 'string'
          ? item.artworkUrl100.replace('100x100bb', '500x500bb')
          : null;
        const track = mediaSafety.sanitizeTrack({
          id: Number(item.trackId) || Date.now() + sanitized.length,
          externalSource: 'ITUNES',
          externalTrackId: String(item.trackId || ''),
          title: item.trackName,
          artistName: item.artistName,
          albumName: item.collectionName,
          albumArtUrl: rawArt,
          playbackUrl: item.previewUrl,
          durationMs: Math.max(1000, Number(item.trackTimeMillis) || 30000),
          genre: item.primaryGenreName,
          explicitContent: item.trackExplicitness === 'explicit',
          popularityScore: 85,
        });
        if (track) {
          trackCache.set(track.id, track);
          sanitized.push(track);
        }
      }
      if (sanitized.length > 0) {
        return sanitized;
      }
    } catch {
      // Fall through to local full-length catalog.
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

  /**
   * Resolves Audius stream URLs with strict 8s timeout, HTTPS allowlist validation,
   * and Content-Type: audio/* verification.
   */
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
