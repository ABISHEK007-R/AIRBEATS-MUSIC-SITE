import * as FileSystem from 'expo-file-system';
import { mediaSafety } from '../utils/mediaSafety';

const TOP10_FILE = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_location_top10.json`
  : null;

let memoryCache = {};
let loaded = false;

async function persist(mapObj) {
  if (!TOP10_FILE) return;
  try {
    await FileSystem.writeAsStringAsync(TOP10_FILE, JSON.stringify(mapObj));
  } catch {
    // Keep memory cache if disk write fails.
  }
}

export const locationTop10Store = {
  buildKey(location) {
    const cc = String(location?.countryCode || 'IN').toUpperCase();
    const state = String(location?.state || '').trim();
    return `v2|${cc}|${state}`;
  },

  async loadAll() {
    if (loaded) return memoryCache;
    loaded = true;
    if (!TOP10_FILE) return memoryCache;
    try {
      const info = await FileSystem.getInfoAsync(TOP10_FILE);
      if (!info.exists) return memoryCache;
      const raw = await FileSystem.readAsStringAsync(TOP10_FILE);
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        memoryCache = parsed;
      }
      return memoryCache;
    } catch {
      return memoryCache;
    }
  },

  async getForLocation(location) {
    await this.loadAll();
    const key = this.buildKey(location);
    const entry = memoryCache[key];
    if (!entry || !Array.isArray(entry.tracks) || entry.tracks.length === 0) {
      return null;
    }
    const clean = entry.tracks
      .map((t) => mediaSafety.sanitizeTrack(t, { filterRingtones: true }))
      .filter(Boolean);
    return clean.length > 0 ? clean : null;
  },

  async saveForLocation(location, tracks) {
    await this.loadAll();
    const key = this.buildKey(location);
    memoryCache = {
      ...memoryCache,
      [key]: {
        updatedAt: Date.now(),
        tracks,
      },
    };
    await persist(memoryCache);
  },
};
