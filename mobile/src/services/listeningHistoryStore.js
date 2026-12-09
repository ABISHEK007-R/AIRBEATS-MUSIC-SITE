import * as FileSystem from 'expo-file-system';
import { mediaSafety } from '../utils/mediaSafety';

const MAX_RECENT_SONGS = 10;
const HISTORY_FILE = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_recent_history.json`
  : null;

let memoryHistory = [];

export const listeningHistoryStore = {
  async load() {
    if (!HISTORY_FILE) return memoryHistory;
    try {
      const info = await FileSystem.getInfoAsync(HISTORY_FILE);
      if (!info.exists) return memoryHistory;
      const raw = await FileSystem.readAsStringAsync(HISTORY_FILE);
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      memoryHistory = parsed
        .map((t) => mediaSafety.sanitizeTrack(t))
        .filter(Boolean)
        .slice(0, MAX_RECENT_SONGS);
      return memoryHistory;
    } catch {
      return memoryHistory;
    }
  },

  async record(track) {
    const safeTrack = mediaSafety.sanitizeTrack(track);
    if (!safeTrack) return memoryHistory;

    const entry = {
      ...safeTrack,
      lastPlayedAt: new Date().toISOString(),
    };

    const deduped = memoryHistory.filter(
      (item) =>
        String(item.id) !== String(entry.id) &&
        !(item.externalTrackId && item.externalTrackId === entry.externalTrackId)
    );

    memoryHistory = [entry, ...deduped].slice(0, MAX_RECENT_SONGS);

    if (HISTORY_FILE) {
      try {
        await FileSystem.writeAsStringAsync(HISTORY_FILE, JSON.stringify(memoryHistory));
      } catch {
        // Keep in-memory history even if storage write fails.
      }
    }

    return memoryHistory;
  },

  getSnapshot() {
    return memoryHistory;
  },
};
