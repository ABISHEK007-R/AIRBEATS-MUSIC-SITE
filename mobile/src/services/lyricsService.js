import axios from 'axios';
import * as FileSystem from 'expo-file-system';
import {
  areLyricsPredominantlyEnglish,
  detectLyricsLanguageIso,
  estimatePlainLyricIndex,
  findActiveLyricIndex,
  parseLrcSyncedLyrics,
  parsePlainLyricsLines,
  sanitizeLyricLineText,
} from '../utils/lyricsParser';
import { mediaSafety } from '../utils/mediaSafety';
import { networkHealthService } from './networkHealthService';

const LYRICS_CACHE_FILE = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_lyrics_cache_v1.json`
  : null;
const LYRICS_LANG_PREF_FILE = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_lyrics_lang_pref.json`
  : null;

const MAX_NON_PINNED_ENTRIES = 220;
let cachedPreferredLang = 'original';
let prefLoaded = false;

export {
  estimatePlainLyricIndex,
  findActiveLyricIndex,
  parseLrcSyncedLyrics,
  parsePlainLyricsLines,
  sanitizeLyricLineText,
};

const safeLyricsHttp = axios.create({
  timeout: 4500,
  maxContentLength: 350000,
  maxBodyLength: 350000,
  maxRedirects: 2,
  headers: {
    Accept: 'application/json',
    'User-Agent': 'AirBeats/1.8.0 (Mobile Lyrics Client)',
  },
});

function buildLyricsKey(track) {
  if (!track || typeof track !== 'object') return '';
  if (track.externalSource && track.externalTrackId) {
    return `${String(track.externalSource).toLowerCase()}:${String(track.externalTrackId)}`;
  }
  const title = mediaSafety.sanitizeText(track.title || '', 90, '').toLowerCase();
  const artist = mediaSafety.sanitizeText(track.artistName || '', 70, '').toLowerCase();
  return `${title}|${artist}`;
}

function cleanTrackSearchTitle(rawTitle) {
  return mediaSafety
    .sanitizeText(String(rawTitle || ''), 120, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+[-|:]\s+from\s+.*$/gi, '')
    .replace(/\b(feat|ft)\.?\s+.*$/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractPrimarySinger(rawArtist) {
  return mediaSafety
    .sanitizeText(String(rawArtist || ''), 90, '')
    .split(/[,&|/]/)[0]
    .trim();
}

/**
 * OCP Registry for Lyrics Providers (Synced LRC + Plain Text).
 */
class LyricsProviderRegistry {
  constructor() {
    this.providers = [];
  }

  register(provider) {
    if (!provider?.id || typeof provider.fetchLyrics !== 'function') return this;
    this.providers = [...this.providers.filter((p) => p.id !== provider.id), provider].sort(
      (a, b) => (b.priority || 0) - (a.priority || 0)
    );
    return this;
  }

  async resolve(track) {
    for (const provider of this.providers) {
      try {
        const res = await provider.fetchLyrics(track);
        if (res && Array.isArray(res.lines) && res.lines.length > 0) {
          return res;
        }
      } catch {
        // Continue cleanly to next registered provider
      }
    }
    return null;
  }
}

export const lyricsProviderRegistry = new LyricsProviderRegistry()
  .register({
    id: 'lrclib',
    priority: 100,
    async fetchLyrics(track) {
      const cleanTitle = cleanTrackSearchTitle(track?.title);
      const primaryArtist = extractPrimarySinger(track?.artistName);
      if (!cleanTitle) return null;

      const durationSec = track?.durationMs ? Math.round(Number(track.durationMs) / 1000) : undefined;
      const timeout = networkHealthService.getHttpTimeoutMs(4200);

      // 1. Direct exact metadata lookup
      try {
        const { data } = await safeLyricsHttp.get('https://lrclib.net/api/get', {
          params: {
            track_name: cleanTitle,
            artist_name: primaryArtist || track?.artistName || '',
            ...(track?.albumName ? { album_name: track.albumName } : {}),
            ...(durationSec ? { duration: durationSec } : {}),
          },
          timeout,
        });
        if (data?.syncedLyrics || data?.plainLyrics) {
          const synced = parseLrcSyncedLyrics(data.syncedLyrics);
          if (synced.length > 0) {
            return {
              isSynced: true,
              lines: synced,
              source: 'LRCLIB Synced',
            };
          }
          const plain = parsePlainLyricsLines(data.plainLyrics);
          if (plain.length > 0) {
            return {
              isSynced: false,
              lines: plain,
              source: 'LRCLIB',
            };
          }
        }
      } catch {
        // Fall through to LRCLIB fuzzy search
      }

      // 2. Fuzzy search across LRCLIB matching title/artist/duration
      const query = [cleanTitle, primaryArtist].filter(Boolean).join(' ').trim();
      const { data: candidates } = await safeLyricsHttp.get('https://lrclib.net/api/search', {
        params: { q: query },
        timeout,
      });
      if (!Array.isArray(candidates) || candidates.length === 0) return null;

      const titleLower = cleanTitle.toLowerCase();
      const artistLower = (primaryArtist || '').toLowerCase();

      const scored = candidates
        .filter((c) => c && (c.syncedLyrics || c.plainLyrics))
        .map((c) => {
          let score = 0;
          const cTitle = String(c.trackName || '').toLowerCase();
          const cArtist = String(c.artistName || '').toLowerCase();
          if (cTitle === titleLower) score += 60;
          else if (cTitle.includes(titleLower) || titleLower.includes(cTitle)) score += 30;
          if (artistLower && cArtist.includes(artistLower)) score += 45;
          if (durationSec && c.duration) {
            const diff = Math.abs(Number(c.duration) - durationSec);
            if (diff <= 6) score += 30;
            else if (diff > 35) score -= 35;
          }
          if (c.syncedLyrics) score += 20;
          return { item: c, score };
        })
        .filter((s) => s.score >= 30)
        .sort((a, b) => b.score - a.score);

      const best = scored[0]?.item;
      if (!best) return null;

      const synced = parseLrcSyncedLyrics(best.syncedLyrics);
      if (synced.length > 0) {
        return {
          isSynced: true,
          lines: synced,
          source: 'LRCLIB Synced',
        };
      }
      const plain = parsePlainLyricsLines(best.plainLyrics);
      if (plain.length > 0) {
        return {
          isSynced: false,
          lines: plain,
          source: 'LRCLIB',
        };
      }
      return null;
    },
  })
  .register({
    id: 'saavn',
    priority: 60,
    async fetchLyrics(track) {
      if (String(track?.externalSource || '').toUpperCase() !== 'SAAVN' || !track?.externalTrackId) {
        return null;
      }
      const { data } = await safeLyricsHttp.get('https://www.jiosaavn.com/api.php', {
        params: {
          __call: 'lyrics.getLyrics',
          _format: 'json',
          _marker: '0',
          lyrics_id: String(track.externalTrackId),
        },
        timeout: networkHealthService.getHttpTimeoutMs(3800),
      });
      if (typeof data?.lyrics !== 'string' || !data.lyrics.trim()) return null;
      const lines = parsePlainLyricsLines(data.lyrics);
      if (lines.length === 0) return null;
      return {
        isSynced: false,
        lines,
        source: 'Saavn Lyrics',
      };
    },
  })
  .register({
    id: 'embedded',
    priority: 10,
    async fetchLyrics(track) {
      if (!Array.isArray(track?.lyricsLines) || track.lyricsLines.length === 0) return null;
      const lines = track.lyricsLines
        .map((line) => {
          if (typeof line === 'string') {
            const clean = sanitizeLyricLineText(line);
            return clean ? { timeSec: null, text: clean, isInstrumental: false } : null;
          }
          if (line && typeof line === 'object' && line.text) {
            const clean = sanitizeLyricLineText(line.text);
            return clean
              ? {
                  timeSec: typeof line.timeSec === 'number' ? line.timeSec : null,
                  text: clean,
                  isInstrumental: false,
                }
              : null;
          }
          return null;
        })
        .filter(Boolean);
      if (lines.length === 0) return null;
      return {
        isSynced: lines.some((l) => typeof l.timeSec === 'number'),
        lines,
        source: 'Track Metadata',
      };
    },
  });

let cacheLoaded = false;
let cacheEntries = {};
const inflightRequests = new Map();

async function loadCache() {
  if (cacheLoaded) return cacheEntries;
  cacheLoaded = true;
  if (!LYRICS_CACHE_FILE) return cacheEntries;
  try {
    const info = await FileSystem.getInfoAsync(LYRICS_CACHE_FILE);
    if (!info.exists) return cacheEntries;
    const raw = await FileSystem.readAsStringAsync(LYRICS_CACHE_FILE);
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      cacheEntries = parsed;
    }
  } catch {
    cacheEntries = {};
  }
  return cacheEntries;
}

function pruneCacheIfNeeded() {
  const keys = Object.keys(cacheEntries);
  const nonPinned = keys
    .filter((k) => !cacheEntries[k]?.pinnedOffline)
    .sort((a, b) => (cacheEntries[a]?.updatedAtMs || 0) - (cacheEntries[b]?.updatedAtMs || 0));

  while (nonPinned.length > MAX_NON_PINNED_ENTRIES) {
    const oldest = nonPinned.shift();
    if (oldest) delete cacheEntries[oldest];
  }
}

async function saveCache() {
  if (!LYRICS_CACHE_FILE) return;
  try {
    pruneCacheIfNeeded();
    await FileSystem.writeAsStringAsync(LYRICS_CACHE_FILE, JSON.stringify(cacheEntries));
  } catch {
    // Keep in-memory lyrics cache cleanly
  }
}

const inflightTranslations = new Map();

async function translateLinesToEnglish(lines, track) {
  if (!Array.isArray(lines) || lines.length === 0) return null;
  if (areLyricsPredominantlyEnglish(lines, track)) {
    return lines;
  }

  const srcIso = detectLyricsLanguageIso(lines, track);
  if (!srcIso || srcIso === 'en') {
    return null;
  }

  const maxLines = Math.min(lines.length, 90);
  const batches = [];
  let idx = 0;
  while (idx < maxLines) {
    const chunk = [];
    let chars = 0;
    while (idx < maxLines && chars + (lines[idx]?.text?.length || 0) < 380 && chunk.length < 8) {
      chunk.push({ idx, text: lines[idx].text || '♪', isInstrumental: Boolean(lines[idx].isInstrumental) });
      chars += (lines[idx].text?.length || 0) + 3;
      idx += 1;
    }
    if (chunk.length === 0) {
      chunk.push({ idx, text: lines[idx].text || '♪', isInstrumental: Boolean(lines[idx].isInstrumental) });
      idx += 1;
    }
    batches.push(chunk);
  }

  const translatedMap = new Map();
  let successCount = 0;
  const timeout = networkHealthService.getHttpTimeoutMs(4500);

  // Translate in small concurrent batches (max 2 workers) preserving line index & timestamps
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(2, batches.length) }, async () => {
      while (cursor < batches.length) {
        const bIdx = cursor;
        cursor += 1;
        const batch = batches[bIdx];
        const queryLines = batch.map((row) => (row.isInstrumental ? '♪' : row.text)).join('\n');
        try {
          const { data } = await safeLyricsHttp.get('https://api.mymemory.translated.net/get', {
            params: {
              q: queryLines,
              langpair: `${srcIso}|en`,
            },
            timeout,
          });
          const rawTranslated = String(data?.responseData?.translatedText || '');
          if (!rawTranslated || rawTranslated.toUpperCase().includes('INVALID LANGUAGE PAIR')) {
            continue;
          }
          const parts = rawTranslated.split(/\r?\n/);
          for (let j = 0; j < batch.length; j += 1) {
            const origRow = batch[j];
            if (origRow.isInstrumental) {
              translatedMap.set(origRow.idx, '♪');
            } else {
              const cleanPart = sanitizeLyricLineText(parts[j] || origRow.text);
              if (cleanPart) {
                translatedMap.set(origRow.idx, cleanPart);
                if (cleanPart.toLowerCase() !== origRow.text.toLowerCase()) {
                  successCount += 1;
                }
              }
            }
          }
        } catch {
          // Skip failed chunk cleanly
        }
      }
    })
  );

  if (successCount === 0) return null;
  return lines.slice(0, maxLines).map((orig, i) => ({
    timeSec: orig.timeSec,
    isInstrumental: orig.isInstrumental,
    text: translatedMap.get(i) || orig.text,
  }));
}

export const lyricsService = {
  buildKey: buildLyricsKey,
  findActiveLyricIndex,
  estimatePlainLyricIndex,

  async getPreferredLanguage() {
    if (prefLoaded) return cachedPreferredLang;
    prefLoaded = true;
    if (!LYRICS_LANG_PREF_FILE) return cachedPreferredLang;
    try {
      const info = await FileSystem.getInfoAsync(LYRICS_LANG_PREF_FILE);
      if (!info.exists) return cachedPreferredLang;
      const raw = await FileSystem.readAsStringAsync(LYRICS_LANG_PREF_FILE);
      const parsed = JSON.parse(raw);
      if (parsed?.lang === 'english' || parsed?.lang === 'original') {
        cachedPreferredLang = parsed.lang;
      }
    } catch {
      // Keep default 'original'
    }
    return cachedPreferredLang;
  },

  async setPreferredLanguage(lang) {
    const next = lang === 'english' ? 'english' : 'original';
    cachedPreferredLang = next;
    prefLoaded = true;
    if (LYRICS_LANG_PREF_FILE) {
      FileSystem.writeAsStringAsync(LYRICS_LANG_PREF_FILE, JSON.stringify({ lang: next })).catch(
        () => {}
      );
    }
    return next;
  },

  async getCachedLyrics(track) {
    await loadCache();
    const key = buildLyricsKey(track);
    if (!key) return null;
    const hit = cacheEntries[key];
    if (hit && Array.isArray(hit.lines) && hit.lines.length > 0) {
      return {
        status: 'FOUND',
        isSynced: Boolean(hit.isSynced),
        lines: hit.lines,
        englishLines: Array.isArray(hit.englishLines) ? hit.englishLines : null,
        source: hit.source || 'Cached',
        cachedOffline: true,
      };
    }
    return null;
  },

  async _resolveBaseLyrics(track, { offlineOnly = false, forceRefresh = false, pinOffline = false } = {}) {
    await loadCache();
    const key = buildLyricsKey(track);
    const cached = key ? cacheEntries[key] : null;

    if (!forceRefresh && cached && Array.isArray(cached.lines) && cached.lines.length > 0) {
      if (pinOffline && !cached.pinnedOffline) {
        cacheEntries[key] = { ...cached, pinnedOffline: true, updatedAtMs: Date.now() };
        saveCache().catch(() => {});
      }
      return {
        status: 'FOUND',
        isSynced: Boolean(cached.isSynced),
        lines: cached.lines,
        englishLines: Array.isArray(cached.englishLines) ? cached.englishLines : null,
        source: cached.source || 'Cached',
        cachedOffline: true,
      };
    }

    await networkHealthService.refreshConnectivity().catch(() => {});
    if (offlineOnly || networkHealthService.isOffline) {
      return {
        status: 'UNAVAILABLE_OFFLINE',
        isSynced: false,
        lines: [],
        source: null,
        cachedOffline: false,
      };
    }

    if (inflightRequests.has(key)) {
      return inflightRequests.get(key);
    }

    const reqPromise = (async () => {
      try {
        const resolved = await lyricsProviderRegistry.resolve(track);
        if (resolved && Array.isArray(resolved.lines) && resolved.lines.length > 0) {
          const prevEng = cacheEntries[key]?.englishLines;
          if (key) {
            cacheEntries[key] = {
              isSynced: Boolean(resolved.isSynced),
              lines: resolved.lines.slice(0, 400),
              englishLines: !forceRefresh && Array.isArray(prevEng) ? prevEng : null,
              source: resolved.source || 'Verified Lyrics',
              pinnedOffline: Boolean(pinOffline),
              updatedAtMs: Date.now(),
            };
            await saveCache();
          }
          return {
            status: 'FOUND',
            isSynced: Boolean(resolved.isSynced),
            lines: resolved.lines,
            englishLines: !forceRefresh && Array.isArray(prevEng) ? prevEng : null,
            source: resolved.source || 'Verified Lyrics',
            cachedOffline: true,
          };
        }
        return {
          status: 'UNAVAILABLE',
          isSynced: false,
          lines: [],
          source: null,
          cachedOffline: false,
        };
      } finally {
        inflightRequests.delete(key);
      }
    })();

    inflightRequests.set(key, reqPromise);
    return reqPromise;
  },

  async getLyricsForTrack(
    track,
    {
      offlineOnly = false,
      forceRefresh = false,
      pinOffline = false,
      targetLanguage = null,
    } = {}
  ) {
    if (!track) {
      return {
        status: 'UNAVAILABLE',
        isSynced: false,
        lines: [],
        source: null,
        cachedOffline: false,
        activeLang: 'original',
        translationFallbackNotice: null,
      };
    }

    const desiredLang = targetLanguage || (await this.getPreferredLanguage());
    const base = await this._resolveBaseLyrics(track, { offlineOnly, forceRefresh, pinOffline });
    if (base.status !== 'FOUND' || !Array.isArray(base.lines) || base.lines.length === 0) {
      return {
        ...base,
        activeLang: desiredLang,
        translationFallbackNotice: null,
      };
    }

    if (desiredLang !== 'english') {
      return {
        ...base,
        activeLang: 'original',
        isTranslated: false,
        translationFallbackNotice: null,
      };
    }

    if (areLyricsPredominantlyEnglish(base.lines, track)) {
      return {
        ...base,
        activeLang: 'english',
        isTranslated: false,
        translationFallbackNotice: null,
      };
    }

    const key = buildLyricsKey(track);
    if (!forceRefresh && Array.isArray(base.englishLines) && base.englishLines.length > 0) {
      return {
        ...base,
        lines: base.englishLines,
        source: `${base.source || 'Lyrics'} • EN`,
        activeLang: 'english',
        isTranslated: true,
        translationFallbackNotice: null,
      };
    }

    await networkHealthService.refreshConnectivity().catch(() => {});
    if (offlineOnly || networkHealthService.isOffline) {
      return {
        ...base,
        activeLang: 'original',
        isTranslated: false,
        translationFallbackNotice: 'English translation unavailable offline — showing original lyrics.',
      };
    }

    const tKey = `${key}:en`;
    let translated = null;
    if (inflightTranslations.has(tKey)) {
      translated = await inflightTranslations.get(tKey);
    } else {
      const p = translateLinesToEnglish(base.lines, track).finally(() =>
        inflightTranslations.delete(tKey)
      );
      inflightTranslations.set(tKey, p);
      translated = await p;
    }

    if (Array.isArray(translated) && translated.length > 0) {
      if (key && cacheEntries[key]) {
        cacheEntries[key] = {
          ...cacheEntries[key],
          englishLines: translated,
          updatedAtMs: Date.now(),
        };
        await saveCache();
      }
      return {
        ...base,
        lines: translated,
        source: `${base.source || 'Lyrics'} • EN`,
        activeLang: 'english',
        isTranslated: true,
        translationFallbackNotice: null,
      };
    }

    return {
      ...base,
      activeLang: 'original',
      isTranslated: false,
      translationFallbackNotice: 'English translation unavailable for this track — showing original lyrics.',
    };
  },

  async prefetchForTrack(track, { pinOffline = true } = {}) {
    if (!track) return null;
    return this.getLyricsForTrack(track, { offlineOnly: false, forceRefresh: false, pinOffline }).catch(
      () => null
    );
  },
};
