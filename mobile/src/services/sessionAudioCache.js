import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import { mediaSafety } from '../utils/mediaSafety';

const { AirBeatsNative } = NativeModules;

const SYNC_CACHE_DIR = FileSystem.cacheDirectory
  ? `${FileSystem.cacheDirectory}airbeats_sync_cache/`
  : null;

const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB per cached song
const MAX_CACHED_FILES = 6;
const MAX_TOTAL_CACHE_BYTES = 80 * 1024 * 1024; // 80 MB total LRU cap
const DOWNLOAD_TIMEOUT_MS = 28000;
const VALID_EXTS = new Set(['.mp4', '.mp3', '.m4a', '.aac', '.ogg', '.wav', '.flac']);

function getSafeCacheKey(track) {
  const source = String(track?.externalSource || 'open')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  const rawId = String(track?.externalTrackId || track?.id || 'track')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48);
  return `${source}_${rawId || 'track'}`;
}

function getSafeExtension(url) {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    for (const ext of VALID_EXTS) {
      if (pathname.endsWith(ext)) return ext;
    }
  } catch {
    // Fallback below
  }
  return '.m4a';
}

class SessionAudioCacheManager {
  constructor() {
    this.inFlight = new Map();
    this.localPathCache = new Map();
    this.progressListeners = new Map();
    this.playUriCache = new Map();
    this.dirReady = false;
    this.nativeSubAttached = false;
  }

  ensureNativeProgressSubscription() {
    if (this.nativeSubAttached || Platform.OS !== 'android' || !AirBeatsNative) return;
    this.nativeSubAttached = true;
    try {
      const emitter = new NativeEventEmitter(AirBeatsNative);
      emitter.addListener('AirBeatsSyncEvent', (evt) => {
        if (evt?.type !== 'download_progress' || !evt?.payload) return;
        try {
          const parsed = JSON.parse(evt.payload);
          const key = parsed?.key;
          if (!key) return;
          const pct = Math.min(100, Math.max(0, Math.round(Number(parsed.pct) || 0)));
          const completed = Boolean(parsed.completed);
          if (completed && parsed.localFileUri) {
            this.playUriCache.set(key, parsed.localFileUri);
          }
          const cb = this.progressListeners.get(key);
          cb?.(pct, completed, parsed.localFileUri || null, {
            cacheKey: key,
            bytesWritten: Number(parsed.bytesWritten) || 0,
            expectedBytes: Number(parsed.expectedBytes) || -1,
            chunkSource: String(parsed.chunkSource || 'OWN_INTERNET'),
            peerChunksReceived: Number(parsed.peerChunksReceived) || 0,
          });
          if (completed) {
            this.progressListeners.delete(key);
          }
        } catch {
          // Ignore malformed native progress frame
        }
      });
    } catch {
      // Ignore emitter unavailable
    }
  }

  /**
   * Resolves as soon as `thresholdPct` (default 30%) is locally buffered via the
   * loopback HTTP proxy + chunked Range downloader, then keeps emitting `onBackgroundProgress`
   * until the remaining 70% reaches 100% without ever stalling at 99%.
   */
  async ensureProgressiveThreshold(
    track,
    { thresholdPct = 30, onProgress, onBackgroundProgress } = {}
  ) {
    const safeUrl = mediaSafety.validateTrustedAudioUrl(track?.playbackUrl);
    if (!safeUrl) {
      throw new Error('Blocked untrusted stream URL.');
    }

    const cached = await this.getCachedFileUri(track);
    if (cached) {
      const key = getSafeCacheKey(track);
      const meta = {
        cacheKey: key,
        bytesWritten: Number(cached.sizeBytes) || 0,
        expectedBytes: Number(cached.sizeBytes) || 0,
        chunkSource: 'CACHE_HIT',
        peerChunksReceived: 0,
      };
      onProgress?.(100, meta);
      onBackgroundProgress?.(100, true, cached.localUri, meta);
      return {
        localUri: cached.localUri,
        playUri: cached.localUri,
        initialPct: 100,
        isCompleted: true,
        sizeBytes: cached.sizeBytes,
        cacheHit: true,
        ...meta,
      };
    }

    if (
      Platform.OS === 'android' &&
      AirBeatsNative?.startProgressiveCacheDownload
    ) {
      await this.ensureCacheDir().catch(() => {});
      this.ensureNativeProgressSubscription();
      const cacheKey = getSafeCacheKey(track);
      const ext = getSafeExtension(safeUrl);

      this.progressListeners.set(cacheKey, (pct, completed, localFileUri, meta) => {
        if (completed && localFileUri) {
          this.localPathCache.set(String(track?.id), localFileUri);
        }
        onProgress?.(pct, meta);
        onBackgroundProgress?.(pct, completed, localFileUri, meta);
      });

      try {
        const res = await AirBeatsNative.startProgressiveCacheDownload(
          cacheKey,
          safeUrl,
          ext,
          thresholdPct
        );
        const initialPct = Math.min(100, Math.max(thresholdPct, Math.round(Number(res?.initialPct) || thresholdPct)));
        const isCompleted = Boolean(res?.isCompleted);
        const playUri = res?.playUri || res?.localFileUri;
        const expectedBytes = Number(res?.expectedBytes) || -1;
        const estWritten = expectedBytes > 0 ? Math.round((expectedBytes * initialPct) / 100) : 0;
        const meta = {
          cacheKey: res?.key || cacheKey,
          bytesWritten: isCompleted && expectedBytes > 0 ? expectedBytes : estWritten,
          expectedBytes,
          chunkSource: String(res?.chunkSource || 'OWN_INTERNET'),
          peerChunksReceived: Number(res?.peerChunksReceived) || 0,
        };
        if (isCompleted && res?.localFileUri) {
          this.localPathCache.set(String(track?.id), res.localFileUri);
        } else if (playUri) {
          this.playUriCache.set(String(track?.id), playUri);
        }
        onProgress?.(initialPct, meta);
        if (isCompleted) {
          onBackgroundProgress?.(100, true, res?.localFileUri || playUri, meta);
        }
        return {
          localUri: playUri,
          playUri,
          localFileUri: res?.localFileUri || playUri,
          initialPct,
          isCompleted,
          sizeBytes: expectedBytes > 0 ? expectedBytes : 0,
          cacheHit: false,
          ...meta,
        };
      } catch (err) {
        this.progressListeners.delete(cacheKey);
        // Fallback safely to Expo resumable full cache if native progressive fails
      }
    }

    const fallback = await this.ensureCached(track, { onProgress });
    onBackgroundProgress?.(100, true, fallback.localUri);
    return {
      localUri: fallback.localUri,
      playUri: fallback.localUri,
      initialPct: 100,
      isCompleted: true,
      sizeBytes: fallback.sizeBytes || 0,
      cacheHit: Boolean(fallback.cacheHit),
    };
  }

  async ensureCacheDir() {
    if (!SYNC_CACHE_DIR) return false;
    if (this.dirReady) return true;
    const info = await FileSystem.getInfoAsync(SYNC_CACHE_DIR).catch(() => null);
    if (!info?.exists) {
      await FileSystem.makeDirectoryAsync(SYNC_CACHE_DIR, { intermediates: true });
    }
    this.dirReady = true;
    return true;
  }

  buildLocalUri(track, safeUrl) {
    if (!SYNC_CACHE_DIR) return null;
    const key = getSafeCacheKey(track);
    const ext = getSafeExtension(safeUrl);
    return `${SYNC_CACHE_DIR}${key}${ext}`;
  }

  async getCachedFileUri(track) {
    const safeUrl = mediaSafety.validateTrustedAudioUrl(track?.playbackUrl);
    if (!safeUrl || !SYNC_CACHE_DIR) return null;

    const candidateUri =
      this.localPathCache.get(String(track?.id)) || this.buildLocalUri(track, safeUrl);
    if (!candidateUri) return null;

    try {
      const info = await FileSystem.getInfoAsync(candidateUri);
      if (info.exists && !info.isDirectory && (info.size || 0) > 4096) {
        this.localPathCache.set(String(track?.id), candidateUri);
        return { localUri: candidateUri, sizeBytes: info.size, cacheHit: true };
      }
    } catch {
      // Cache miss
    }
    return null;
  }

  async enforceLruLimit(keepUri = null) {
    if (!SYNC_CACHE_DIR) return;
    try {
      const names = await FileSystem.readDirectoryAsync(SYNC_CACHE_DIR);
      const entries = [];
      let totalBytes = 0;

      for (const name of names) {
        const uri = `${SYNC_CACHE_DIR}${name}`;
        const info = await FileSystem.getInfoAsync(uri).catch(() => null);
        if (!info?.exists || info.isDirectory) continue;
        const size = Number(info.size || 0);
        totalBytes += size;
        entries.push({
          uri,
          size,
          mtime: Number(info.modificationTime || 0),
        });
      }

      if (entries.length <= MAX_CACHED_FILES && totalBytes <= MAX_TOTAL_CACHE_BYTES) {
        return;
      }

      // Evict oldest files first while protecting current active track
      entries.sort((a, b) => a.mtime - b.mtime);
      let count = entries.length;

      for (const entry of entries) {
        if (count <= MAX_CACHED_FILES && totalBytes <= MAX_TOTAL_CACHE_BYTES) break;
        if (keepUri && entry.uri === keepUri) continue;
        await FileSystem.deleteAsync(entry.uri, { idempotent: true }).catch(() => {});
        count -= 1;
        totalBytes -= entry.size;
        for (const [k, v] of this.localPathCache.entries()) {
          if (v === entry.uri) this.localPathCache.delete(k);
        }
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  /**
   * Temporarily downloads and validates an HTTPS audio track into cacheDirectory
   * before synced multi-device playback begins, emitting 0..100 progress updates.
   */
  async ensureCached(track, { onProgress } = {}) {
    const safeUrl = mediaSafety.validateTrustedAudioUrl(track?.playbackUrl);
    if (!safeUrl) {
      throw new Error('Blocked untrusted stream URL.');
    }

    const cached = await this.getCachedFileUri(track);
    if (cached) {
      onProgress?.(100);
      return cached;
    }

    if (!SYNC_CACHE_DIR) {
      // Fallback if FileSystem cacheDirectory unavailable on runtime
      onProgress?.(100);
      return { localUri: safeUrl, sizeBytes: 0, cacheHit: false };
    }

    const cacheKey = getSafeCacheKey(track);
    if (this.inFlight.has(cacheKey)) {
      const result = await this.inFlight.get(cacheKey);
      onProgress?.(100);
      return result;
    }

    const work = (async () => {
      await this.ensureCacheDir();
      const targetUri = this.buildLocalUri(track, safeUrl);
      const tempUri = `${targetUri}.part`;
      await FileSystem.deleteAsync(tempUri, { idempotent: true }).catch(() => {});
      await this.enforceLruLimit(targetUri);

      onProgress?.(1);
      let lastPct = 1;
      let lastReportTs = 0;
      let abortedByLimit = false;
      let timedOut = false;

      const downloadResumable = FileSystem.createDownloadResumable(
        safeUrl,
        tempUri,
        {
          headers: {
            'User-Agent': 'AirBeats/1.0.8 (Android)',
          },
        },
        (prog) => {
          const written = Number(prog?.totalBytesWritten || 0);
          const expected = Number(prog?.totalBytesExpectedToWrite || 0);
          if (written > MAX_FILE_BYTES || expected > MAX_FILE_BYTES) {
            abortedByLimit = true;
            downloadResumable.pauseAsync().catch(() => {});
            return;
          }
          let pct = lastPct;
          if (expected > 0) {
            pct = Math.min(99, Math.max(1, Math.round((written / expected) * 100)));
          } else if (written > 0) {
            pct = Math.min(90, Math.max(5, Math.round((written / (4.5 * 1024 * 1024)) * 100)));
          }
          const now = Date.now();
          if (pct > lastPct && (pct - lastPct >= 8 || now - lastReportTs >= 300)) {
            lastPct = pct;
            lastReportTs = now;
            onProgress?.(pct);
          }
        }
      );

      const timer = setTimeout(() => {
        timedOut = true;
        downloadResumable.pauseAsync().catch(() => {});
      }, DOWNLOAD_TIMEOUT_MS);

      try {
        const res = await downloadResumable.downloadAsync();
        if (abortedByLimit) {
          throw new Error('Track exceeds maximum cache file size limit.');
        }
        if (timedOut || !res?.uri) {
          throw new Error('Track cache download timed out.');
        }

        const ct = res.headers?.['Content-Type'] || res.headers?.['content-type'];
        if (ct && !mediaSafety.isValidAudioContentType(ct)) {
          throw new Error('Blocked invalid remote audio content type.');
        }

        const fileInfo = await FileSystem.getInfoAsync(res.uri);
        const sizeBytes = Number(fileInfo?.size || 0);
        if (!fileInfo.exists || sizeBytes < 4096 || sizeBytes > MAX_FILE_BYTES) {
          throw new Error('Downloaded audio cache failed integrity size verification.');
        }

        await FileSystem.deleteAsync(targetUri, { idempotent: true }).catch(() => {});
        await FileSystem.moveAsync({ from: res.uri, to: targetUri });
        this.localPathCache.set(String(track?.id), targetUri);
        onProgress?.(100);
        await this.enforceLruLimit(targetUri);

        return { localUri: targetUri, sizeBytes, cacheHit: false };
      } catch (err) {
        await FileSystem.deleteAsync(tempUri, { idempotent: true }).catch(() => {});
        throw err;
      } finally {
        clearTimeout(timer);
      }
    })();

    this.inFlight.set(cacheKey, work);
    try {
      return await work;
    } finally {
      this.inFlight.delete(cacheKey);
    }
  }

  async computeSha256(fileUri) {
    const uri = String(fileUri || '');
    if (!uri.startsWith('file://')) return '';
    if (Platform.OS === 'android' && AirBeatsNative?.computeFileSha256) {
      return AirBeatsNative.computeFileSha256(uri).catch(() => '');
    }
    return '';
  }

  async clearSessionCache() {
    this.localPathCache.clear();
    if (!SYNC_CACHE_DIR) return;
    await FileSystem.deleteAsync(SYNC_CACHE_DIR, { idempotent: true }).catch(() => {});
    this.dirReady = false;
  }
}

export const sessionAudioCache = new SessionAudioCacheManager();
