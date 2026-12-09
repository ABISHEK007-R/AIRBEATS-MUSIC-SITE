import * as FileSystem from 'expo-file-system';
import { mediaSafety } from '../utils/mediaSafety';

const PLAYLISTS_FILE = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_playlists.json`
  : null;

const STARTER_SEED_TRACKS = [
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
];

const DEFAULT_PLAYLISTS = [
  {
    publicId: 'local-pl-chill',
    name: 'Chill Essentials',
    description: 'Clean full-length picks for relaxed listening',
    coverImageUrl: null,
    publicVisible: false,
    tracks: [
      { position: 0, addedAt: '2026-12-01T00:00:00.000Z', track: STARTER_SEED_TRACKS[0] },
      { position: 1, addedAt: '2026-12-01T00:00:00.000Z', track: STARTER_SEED_TRACKS[2] },
    ],
  },
  {
    publicId: 'local-pl-focus',
    name: 'Focus Sessions',
    description: 'Deep instrumental & electronic flow',
    coverImageUrl: null,
    publicVisible: false,
    tracks: [
      { position: 0, addedAt: '2026-12-01T00:00:00.000Z', track: STARTER_SEED_TRACKS[1] },
    ],
  },
];

let memoryPlaylists = DEFAULT_PLAYLISTS.map((pl) => ({
  ...pl,
  trackCount: pl.tracks.length,
}));
let loaded = false;

function normalizePlaylist(pl) {
  const safeTracks = (Array.isArray(pl?.tracks) ? pl.tracks : [])
    .map((entry, idx) => {
      const safeTrack = mediaSafety.sanitizeTrack(entry?.track || entry, { filterRingtones: false });
      if (!safeTrack) return null;
      return {
        position: idx,
        addedAt: entry?.addedAt || new Date().toISOString(),
        track: safeTrack,
      };
    })
    .filter(Boolean);

  return {
    publicId: String(pl?.publicId || `local-pl-${Date.now()}`),
    name: mediaSafety.sanitizeText(pl?.name, 120, 'Untitled Playlist'),
    description: mediaSafety.sanitizeText(pl?.description, 500, null),
    coverImageUrl: pl?.coverImageUrl || safeTracks[0]?.track?.albumArtUrl || null,
    publicVisible: Boolean(pl?.publicVisible),
    trackCount: safeTracks.length,
    tracks: safeTracks,
  };
}

async function persist(list) {
  if (!PLAYLISTS_FILE) return;
  try {
    await FileSystem.writeAsStringAsync(PLAYLISTS_FILE, JSON.stringify(list));
  } catch {
    // Keep memory state if filesystem write fails.
  }
}

export const playlistStore = {
  async load() {
    if (loaded) return memoryPlaylists;
    loaded = true;
    if (!PLAYLISTS_FILE) return memoryPlaylists;
    try {
      const info = await FileSystem.getInfoAsync(PLAYLISTS_FILE);
      if (!info.exists) {
        await persist(memoryPlaylists);
        return memoryPlaylists;
      }
      const raw = await FileSystem.readAsStringAsync(PLAYLISTS_FILE);
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryPlaylists = parsed.map(normalizePlaylist);
      }
      return memoryPlaylists;
    } catch {
      return memoryPlaylists;
    }
  },

  getAll() {
    return memoryPlaylists.map((pl) => ({ ...pl, trackCount: pl.tracks.length }));
  },

  getOne(publicId) {
    const found = memoryPlaylists.find((pl) => pl.publicId === publicId);
    if (!found) throw new Error('Playlist not found.');
    return { ...found, trackCount: found.tracks.length };
  },

  async create({ name, description }) {
    await this.load();
    const cleanName = mediaSafety.sanitizeText(name, 120, '');
    if (!cleanName) {
      throw new Error('Please enter a playlist name.');
    }
    const normalizedKey = cleanName.trim().toLowerCase();
    const duplicate = memoryPlaylists.some(
      (pl) => pl.name.trim().toLowerCase() === normalizedKey
    );
    if (duplicate) {
      throw new Error('A playlist with this name already exists. Please choose a unique name.');
    }

    const created = normalizePlaylist({
      publicId: `local-pl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: cleanName,
      description: description ? mediaSafety.sanitizeText(description, 500, null) : null,
      tracks: [],
    });
    memoryPlaylists = [created, ...memoryPlaylists];
    await persist(memoryPlaylists);
    return created;
  },

  async rename(publicId, { name, description }) {
    await this.load();
    const target = memoryPlaylists.find((pl) => pl.publicId === publicId);
    if (!target) throw new Error('Playlist not found.');

    const cleanName = mediaSafety.sanitizeText(name, 120, target.name);
    if (!cleanName) {
      throw new Error('Please enter a playlist name.');
    }
    const normalizedKey = cleanName.trim().toLowerCase();
    const duplicate = memoryPlaylists.some(
      (pl) => pl.publicId !== publicId && pl.name.trim().toLowerCase() === normalizedKey
    );
    if (duplicate) {
      throw new Error('A playlist with this name already exists. Please choose a unique name.');
    }

    const updated = {
      ...target,
      name: cleanName,
      description:
        description === undefined
          ? target.description
          : mediaSafety.sanitizeText(description, 500, null),
    };
    memoryPlaylists = memoryPlaylists.map((pl) => (pl.publicId === publicId ? updated : pl));
    await persist(memoryPlaylists);
    return updated;
  },

  async remove(publicId) {
    await this.load();
    memoryPlaylists = memoryPlaylists.filter((pl) => pl.publicId !== publicId);
    await persist(memoryPlaylists);
  },

  async addTrack(publicId, track) {
    await this.load();
    const pl = memoryPlaylists.find((p) => p.publicId === publicId);
    const resolved = mediaSafety.sanitizeTrack(track, { filterRingtones: true });
    if (!pl || !resolved) throw new Error('Playlist or track not found.');

    const duplicate = pl.tracks.some(
      (item) =>
        String(item.track.id) === String(resolved.id) ||
        (resolved.externalTrackId && item.track.externalTrackId === resolved.externalTrackId)
    );
    if (duplicate) {
      throw new Error('Track is already in this playlist.');
    }

    const nextTracks = [
      ...pl.tracks,
      {
        position: pl.tracks.length,
        addedAt: new Date().toISOString(),
        track: resolved,
      },
    ];
    const updated = {
      ...pl,
      coverImageUrl: pl.coverImageUrl || resolved.albumArtUrl || null,
      tracks: nextTracks,
      trackCount: nextTracks.length,
    };
    memoryPlaylists = memoryPlaylists.map((p) => (p.publicId === publicId ? updated : p));
    await persist(memoryPlaylists);
    return updated;
  },

  async removeTrack(publicId, trackId) {
    await this.load();
    const pl = memoryPlaylists.find((p) => p.publicId === publicId);
    if (!pl) throw new Error('Playlist not found.');

    const nextTracks = pl.tracks
      .filter((item) => String(item.track.id) !== String(trackId))
      .map((item, idx) => ({ ...item, position: idx }));
    const updated = {
      ...pl,
      coverImageUrl: nextTracks[0]?.track?.albumArtUrl || null,
      tracks: nextTracks,
      trackCount: nextTracks.length,
    };
    memoryPlaylists = memoryPlaylists.map((p) => (p.publicId === publicId ? updated : p));
    await persist(memoryPlaylists);
    return updated;
  },
};
