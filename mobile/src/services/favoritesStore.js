import * as FileSystem from 'expo-file-system';
import { mediaSafety } from '../utils/mediaSafety';

const FAVORITES_FILE = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_favorites.json`
  : null;

let memoryFavorites = [];
let loaded = false;

async function persist(list) {
  if (!FAVORITES_FILE) return;
  try {
    await FileSystem.writeAsStringAsync(FAVORITES_FILE, JSON.stringify(list));
  } catch {
    // Preserve in-memory state if disk write fails.
  }
}

export const favoritesStore = {
  async load() {
    if (loaded) return memoryFavorites;
    loaded = true;
    if (!FAVORITES_FILE) return memoryFavorites;
    try {
      const info = await FileSystem.getInfoAsync(FAVORITES_FILE);
      if (!info.exists) return memoryFavorites;
      const raw = await FileSystem.readAsStringAsync(FAVORITES_FILE);
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      memoryFavorites = parsed
        .map((t) => mediaSafety.sanitizeTrack(t, { filterRingtones: false }))
        .filter(Boolean);
      return memoryFavorites;
    } catch {
      return memoryFavorites;
    }
  },

  getSnapshot() {
    return memoryFavorites;
  },

  isFavorite(trackId) {
    return memoryFavorites.some((item) => String(item.id) === String(trackId));
  },

  async toggle(track) {
    const exists = memoryFavorites.some(
      (item) =>
        String(item.id) === String(track?.id) ||
        (track?.externalTrackId && item.externalTrackId === track.externalTrackId)
    );

    if (exists) {
      memoryFavorites = memoryFavorites.filter(
        (item) =>
          String(item.id) !== String(track?.id) &&
          !(track?.externalTrackId && item.externalTrackId === track.externalTrackId)
      );
    } else {
      const safe = mediaSafety.sanitizeTrack(track, { filterRingtones: true });
      if (!safe) return { favorites: memoryFavorites, added: false };
      memoryFavorites = [{ ...safe, favoritedAt: new Date().toISOString() }, ...memoryFavorites];
    }

    await persist(memoryFavorites);
    return { favorites: memoryFavorites, added: !exists };
  },
};
