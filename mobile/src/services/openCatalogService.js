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
    durationMs: 245000,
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
    durationMs: 218000,
    genre: 'Indie Pop',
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
    durationMs: 274000,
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
    durationMs: 196000,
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
    title: 'Obsidian Bassline (Lossless Cut)',
    artistName: 'Vortex Audio',
    albumName: 'Club Sessions',
    albumArtUrl: null,
    playbackUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3',
    durationMs: 262000,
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
    description: 'Your instant AirBeats mix',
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
  maxContentLength: 1024 * 1024,
  maxBodyLength: 1024 * 1024,
  maxRedirects: 0,
  headers: { Accept: 'application/json' },
});

export const openCatalogService = {
  getFeaturedTracks(limit = 20) {
    return STARTER_TRACKS.slice(0, limit);
  },

  async searchOpenProviders(query, limit = 20) {
    const cleanQuery = mediaSafety.sanitizeText(query, 100, '');
    if (!cleanQuery) return STARTER_TRACKS.slice(0, limit);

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
      // Fall back to local curated catalog safely without exposing errors.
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
