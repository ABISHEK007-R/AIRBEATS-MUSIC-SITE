import * as FileSystem from 'expo-file-system';
import { mediaSafety } from '../utils/mediaSafety';

const HISTORY_FILE = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_search_history.json`
  : null;
const MAX_HISTORY_ITEMS = 12;

let memoryItems = [];
let loaded = false;
let lastRecordedTs = 0;

async function persist(items) {
  if (!HISTORY_FILE) return;
  try {
    await FileSystem.writeAsStringAsync(HISTORY_FILE, JSON.stringify(items));
  } catch {
    // Keep memory state if storage write fails
  }
}

export const searchHistoryStore = {
  async load() {
    if (loaded) return memoryItems;
    loaded = true;
    if (!HISTORY_FILE) return memoryItems;
    try {
      const info = await FileSystem.getInfoAsync(HISTORY_FILE);
      if (!info.exists) return memoryItems;
      const raw = await FileSystem.readAsStringAsync(HISTORY_FILE);
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryItems = parsed
          .map((q) => mediaSafety.sanitizeText(q, 80, ''))
          .filter(Boolean)
          .slice(0, MAX_HISTORY_ITEMS);
      }
      return memoryItems;
    } catch {
      return memoryItems;
    }
  },

  getSnapshot() {
    return memoryItems;
  },

  async recordQuery(rawQuery) {
    await this.load();
    const clean = mediaSafety.sanitizeText(rawQuery, 80, '');
    if (clean.length < 2) return memoryItems;

    const cleanLower = clean.toLowerCase();
    const now = Date.now();
    const newest = memoryItems[0] || '';
    const newestLower = newest.toLowerCase();

    let next = [...memoryItems];
    // Collapse partial prefix typing within 12s (e.g. "ari" -> "arijit singh")
    if (
      newest &&
      now - lastRecordedTs < 12000 &&
      (cleanLower.startsWith(newestLower) || newestLower.startsWith(cleanLower))
    ) {
      next = next.slice(1);
    }

    next = [clean, ...next.filter((item) => item.toLowerCase() !== cleanLower)].slice(
      0,
      MAX_HISTORY_ITEMS
    );
    memoryItems = next;
    lastRecordedTs = now;
    await persist(memoryItems);
    return memoryItems;
  },

  async removeQuery(rawQuery) {
    await this.load();
    const targetLower = String(rawQuery || '').trim().toLowerCase();
    memoryItems = memoryItems.filter((item) => item.toLowerCase() !== targetLower);
    await persist(memoryItems);
    return memoryItems;
  },

  async clearAll() {
    loaded = true;
    memoryItems = [];
    await persist(memoryItems);
    return memoryItems;
  },
};
