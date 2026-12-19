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
import {
  ROMAN_SCRIPT_MODES,
  getRomanLabelForIso,
  getRomanMetaForIso,
  hasNonLatinIndicScript,
  normalizeLyricsScriptMode,
  transliterateLinesToRoman,
} from '../utils/romanizer';
import { mediaSafety } from '../utils/mediaSafety';
import { networkHealthService } from './networkHealthService';

const LYRICS_CACHE_FILE = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_lyrics_cache_v2.json`
  : null;
const LYRICS_LANG_PREF_FILE = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_lyrics_lang_pref.json`
  : null;

const MAX_NON_PINNED_ENTRIES = 220;
let cachedPreferredLang = 'original';
let prefLoaded = false;

export {
  ROMAN_SCRIPT_MODES,
  detectLyricsLanguageIso,
  estimatePlainLyricIndex,
  findActiveLyricIndex,
  getRomanLabelForIso,
  normalizeLyricsScriptMode,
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

export const lyricsService = {
  buildKey: buildLyricsKey,
  findActiveLyricIndex,
  estimatePlainLyricIndex,
  getRomanLabelForIso,
  normalizeLyricsScriptMode,

  async getPreferredLanguage() {
    if (prefLoaded) return cachedPreferredLang;
    prefLoaded = true;
    if (!LYRICS_LANG_PREF_FILE) return cachedPreferredLang;
    try {
      const info = await FileSystem.getInfoAsync(LYRICS_LANG_PREF_FILE);
      if (!info.exists) return cachedPreferredLang;
      const raw = await FileSystem.readAsStringAsync(LYRICS_LANG_PREF_FILE);
      const parsed = JSON.parse(raw);
      if (parsed?.lang) {
        cachedPreferredLang = normalizeLyricsScriptMode(parsed.lang);
      }
    } catch {
      // Keep default 'original'
    }
    return cachedPreferredLang;
  },

  async setPreferredLanguage(lang) {
    const next = normalizeLyricsScriptMode(lang);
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
        romanizedLines: hit.romanizedLines && typeof hit.romanizedLines === 'object' ? hit.romanizedLines : {},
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
        romanizedLines: cached.romanizedLines && typeof cached.romanizedLines === 'object' ? cached.romanizedLines : {},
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
        romanizedLines: {},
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
          if (key) {
            cacheEntries[key] = {
              isSynced: Boolean(resolved.isSynced),
              lines: resolved.lines.slice(0, 400),
              romanizedLines: {},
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
            romanizedLines: {},
            source: resolved.source || 'Verified Lyrics',
            cachedOffline: true,
          };
        }
        return {
          status: 'UNAVAILABLE',
          isSynced: false,
          lines: [],
          romanizedLines: {},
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
        detectedIso: null,
        romanLabel: 'Romanized',
        scriptNotice: null,
      };
    }

    const desiredMode = normalizeLyricsScriptMode(
      targetLanguage || (await this.getPreferredLanguage())
    );
    const base = await this._resolveBaseLyrics(track, { offlineOnly, forceRefresh, pinOffline });
    if (base.status !== 'FOUND' || !Array.isArray(base.lines) || base.lines.length === 0) {
      return {
        ...base,
        activeLang: desiredMode,
        detectedIso: detectLyricsLanguageIso([], track),
        romanLabel: getRomanLabelForIso(detectLyricsLanguageIso([], track)),
        scriptNotice: null,
      };
    }

    const detectedIso = detectLyricsLanguageIso(base.lines, track);
    const romanMeta = getRomanMetaForIso(detectedIso);
    const sampleCombined = base.lines.slice(0, 18).map((l) => l?.text || '').join(' ');
    const containsIndic = hasNonLatinIndicScript(sampleCombined);

    if (desiredMode === 'original') {
      return {
        ...base,
        activeLang: 'original',
        detectedIso,
        romanLabel: romanMeta.label,
        isTransliterated: false,
        scriptNotice: null,
      };
    }

    // Never translate into English — perform offline Unicode transliteration into Romanized -lish script
    const cacheBucketKey = desiredMode === 'roman' ? romanMeta.mode : desiredMode;
    const requestedMeta = ROMAN_SCRIPT_MODES.find((m) => m.id === cacheBucketKey) || romanMeta;
    const key = buildLyricsKey(track);

    if (
      !forceRefresh &&
      base.romanizedLines &&
      Array.isArray(base.romanizedLines[cacheBucketKey]) &&
      base.romanizedLines[cacheBucketKey].length > 0
    ) {
      return {
        ...base,
        lines: base.romanizedLines[cacheBucketKey],
        source: `${base.source || 'Lyrics'} • ${requestedMeta.label}`,
        activeLang: cacheBucketKey,
        detectedIso,
        romanLabel: romanMeta.label,
        isTransliterated: true,
        scriptNotice: null,
      };
    }

    if (!containsIndic) {
      return {
        ...base,
        activeLang: desiredMode,
        detectedIso,
        romanLabel: romanMeta.label,
        isTransliterated: false,
        scriptNotice: areLyricsPredominantlyEnglish(base.lines, track)
          ? 'Already in Latin script — showing original lyrics.'
          : 'Transliteration unavailable for this script — showing original lyrics.',
      };
    }

    const converted = transliterateLinesToRoman(base.lines, cacheBucketKey);
    if (converted.transliteratedCount > 0 && converted.lines.length > 0) {
      if (key && cacheEntries[key]) {
        cacheEntries[key] = {
          ...cacheEntries[key],
          romanizedLines: {
            ...(cacheEntries[key].romanizedLines || {}),
            [cacheBucketKey]: converted.lines,
          },
          updatedAtMs: Date.now(),
        };
        saveCache().catch(() => {});
      }
      return {
        ...base,
        lines: converted.lines,
        source: `${base.source || 'Lyrics'} • ${converted.label || requestedMeta.label}`,
        activeLang: cacheBucketKey,
        detectedIso: converted.detectedIso || detectedIso,
        romanLabel: converted.label || romanMeta.label,
        isTransliterated: true,
        scriptNotice: null,
      };
    }

    return {
      ...base,
      activeLang: 'original',
      detectedIso,
      romanLabel: romanMeta.label,
      isTransliterated: false,
      scriptNotice: `${requestedMeta.label} script unavailable for this track — showing original lyrics.`,
    };
  },

  async prefetchForTrack(track, { pinOffline = true } = {}) {
    if (!track) return null;
    return this.getLyricsForTrack(track, { offlineOnly: false, forceRefresh: false, pinOffline }).catch(
      () => null
    );
  },
};
