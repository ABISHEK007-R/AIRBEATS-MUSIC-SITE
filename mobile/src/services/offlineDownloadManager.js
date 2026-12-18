import * as FileSystem from 'expo-file-system';
import { mediaSafety } from '../utils/mediaSafety';
import { lyricsService } from './lyricsService';
import { networkHealthService } from './networkHealthService';
import { sessionAudioCache } from './sessionAudioCache';

const DOWNLOADS_DIR = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_downloads/`
  : null;
const DOWNLOADS_INDEX_FILE = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_downloads_index.json`
  : null;

const MIN_VALID_AUDIO_BYTES = 4096;
const MAX_DOWNLOAD_BYTES = 35 * 1024 * 1024;
const MAX_RETRIES = 2;
const STALL_WATCHDOG_MS = 28000;
const VALID_EXTS = ['.mp4', '.mp3', '.m4a', '.aac', '.ogg', '.wav', '.flac'];

export function normalizeBaseTrackIdentity(track) {
  const title = String(track?.title || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const artist = String(track?.artistName || '')
    .split(/[,&]/)[0]
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!title) return '';
  return `${title}|${artist || 'artist'}`;
}

export function getCanonicalDownloadKey(track) {
  if (!track || typeof track !== 'object') return '';
  const source = String(track.externalSource || 'open')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  const extId = String(track.externalTrackId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 56);
  if (extId) return `${source}_${extId}`;
  if (track.id !== undefined && track.id !== null) {
    const cleanId = String(track.id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 56);
    if (cleanId) return `${source}_id_${cleanId}`;
  }
  const titleArtist = normalizeBaseTrackIdentity(track).replace(/[^a-z0-9_-]/g, '_').slice(0, 56);
  return titleArtist ? `${source}_${titleArtist}` : '';
}

function getSafeAudioExtension(url) {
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

function normalizeUrlIdentity(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return `${u.hostname.toLowerCase()}${u.pathname}`;
  } catch {
    return String(rawUrl || '').trim();
  }
}

/**
 * OCP-compliant Offline Download Manager.
 * - Deduplicates queued, active, and completed tracks by canonical key, numeric ID, and title/artist identity.
 * - Marks downloaded items strictly as non-redownloadable until explicitly removed.
 * - Uses adaptive concurrency and progress throttling for smooth performance on slow (kbps) networks.
 */
class OfflineDownloadManager {
  constructor() {
    this.loaded = false;
    this.loadingPromise = null;
    this.records = new Map(); // key -> completed record
    this.tasks = new Map(); // key -> { key, track, status: 'QUEUED'|'DOWNLOADING'|'FAILED', progressPct, bytesWritten, expectedBytes, error, resumable }
    this.queueOrder = [];
    this.activeCount = 0;
    this.aliasToKey = new Map();
    this.listeners = new Set();
    this.dirReady = false;
  }

  async ensureDir() {
    if (!DOWNLOADS_DIR) throw new Error('Device document storage unavailable.');
    if (this.dirReady) return;
    const info = await FileSystem.getInfoAsync(DOWNLOADS_DIR);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(DOWNLOADS_DIR, { intermediates: true });
    }
    this.dirReady = true;
  }

  async init() {
    if (this.loaded) return this.getSnapshot();
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      await this.ensureDir().catch(() => {});
      if (DOWNLOADS_INDEX_FILE) {
        try {
          const info = await FileSystem.getInfoAsync(DOWNLOADS_INDEX_FILE);
          if (info.exists) {
            const raw = await FileSystem.readAsStringAsync(DOWNLOADS_INDEX_FILE);
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              const verified = [];
              for (const entry of parsed) {
                if (!entry?.key || !entry?.localUri || !entry?.track) continue;
                const fileInfo = await FileSystem.getInfoAsync(entry.localUri).catch(() => null);
                if (fileInfo?.exists && Number(fileInfo.size || 0) >= MIN_VALID_AUDIO_BYTES) {
                  const rec = {
                    ...entry,
                    sizeBytes: Number(fileInfo.size) || Number(entry.sizeBytes) || 0,
                  };
                  this.records.set(rec.key, rec);
                  this.indexAliases(rec.key, rec.track);
                  verified.push(rec);
                }
              }
              if (verified.length !== parsed.length) {
                await this.persistIndex().catch(() => {});
              }
            }
          }
        } catch {
          // Preserve empty state cleanly if index unreadable
        }
      }
      this.loaded = true;
      this.notify();
      return this.getSnapshot();
    })();

    return this.loadingPromise;
  }

  indexAliases(key, track) {
    if (!key || !track) return;
    if (track.id !== undefined && track.id !== null) {
      this.aliasToKey.set(`id:${String(track.id)}`, key);
    }
    if (track.externalTrackId) {
      this.aliasToKey.set(`ext:${String(track.externalSource || '').toLowerCase()}:${track.externalTrackId}`, key);
    }
    const ta = normalizeBaseTrackIdentity(track);
    if (ta) this.aliasToKey.set(`ta:${ta}`, key);
    const urlId = normalizeUrlIdentity(track.playbackUrl);
    if (urlId) this.aliasToKey.set(`url:${urlId}`, key);
  }

  removeAliasesForKey(key) {
    for (const [alias, mapped] of this.aliasToKey.entries()) {
      if (mapped === key) this.aliasToKey.delete(alias);
    }
  }

  resolveExistingKey(trackOrKey) {
    if (!trackOrKey) return '';
    if (typeof trackOrKey === 'string') {
      return this.records.has(trackOrKey) || this.tasks.has(trackOrKey)
        ? trackOrKey
        : '';
    }

    const direct = getCanonicalDownloadKey(trackOrKey);
    if (direct && (this.records.has(direct) || this.tasks.has(direct))) {
      return direct;
    }

    const candidateAliases = [];
    if (trackOrKey.id !== undefined && trackOrKey.id !== null) {
      candidateAliases.push(`id:${String(trackOrKey.id)}`);
    }
    if (trackOrKey.externalTrackId) {
      candidateAliases.push(
        `ext:${String(trackOrKey.externalSource || '').toLowerCase()}:${trackOrKey.externalTrackId}`
      );
    }
    const ta = normalizeBaseTrackIdentity(trackOrKey);
    if (ta) candidateAliases.push(`ta:${ta}`);
    const urlId = normalizeUrlIdentity(trackOrKey.playbackUrl);
    if (urlId) candidateAliases.push(`url:${urlId}`);

    for (const alias of candidateAliases) {
      const hit = this.aliasToKey.get(alias);
      if (hit && (this.records.has(hit) || this.tasks.has(hit))) {
        return hit;
      }
    }
    return direct;
  }

  async persistIndex() {
    if (!DOWNLOADS_INDEX_FILE) return;
    const list = Array.from(this.records.values()).sort(
      (a, b) => (b.downloadedAtMs || 0) - (a.downloadedAtMs || 0)
    );
    await FileSystem.writeAsStringAsync(DOWNLOADS_INDEX_FILE, JSON.stringify(list));
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  notify() {
    const snap = this.getSnapshot();
    for (const cb of this.listeners) {
      try {
        cb(snap);
      } catch {
        // Ignore UI subscriber error
      }
    }
  }

  getSnapshot() {
    const completed = Array.from(this.records.values()).sort(
      (a, b) => (b.downloadedAtMs || 0) - (a.downloadedAtMs || 0)
    );
    const active = Array.from(this.tasks.values()).map((t) => ({
      key: t.key,
      track: t.track,
      status: t.status,
      progressPct: t.progressPct,
      bytesWritten: t.bytesWritten,
      expectedBytes: t.expectedBytes,
      error: t.error || null,
    }));
    const totalBytes = completed.reduce((sum, item) => sum + (Number(item.sizeBytes) || 0), 0);
    return {
      completed,
      active,
      stats: {
        completedCount: completed.length,
        activeCount: active.filter((a) => a.status === 'QUEUED' || a.status === 'DOWNLOADING').length,
        totalBytes,
      },
    };
  }

  isDownloaded(track) {
    const key = this.resolveExistingKey(track);
    return Boolean(key && this.records.has(key));
  }

  isDownloadingOrQueued(track) {
    const key = this.resolveExistingKey(track);
    const t = key ? this.tasks.get(key) : null;
    return Boolean(t && (t.status === 'QUEUED' || t.status === 'DOWNLOADING'));
  }

  getTrackState(track) {
    const key = this.resolveExistingKey(track);
    if (!key) {
      return { key: '', status: 'IDLE', progressPct: 0, localUri: null, record: null, error: null };
    }
    const rec = this.records.get(key);
    if (rec) {
      return {
        key,
        status: 'DOWNLOADED',
        progressPct: 100,
        localUri: rec.localUri,
        record: rec,
        error: null,
      };
    }
    const task = this.tasks.get(key);
    if (task) {
      return {
        key,
        status: task.status,
        progressPct: task.progressPct,
        localUri: null,
        record: null,
        error: task.error || null,
      };
    }
    return { key, status: 'IDLE', progressPct: 0, localUri: null, record: null, error: null };
  }

  getLocalUriSync(track) {
    const key = this.resolveExistingKey(track);
    return key ? this.records.get(key)?.localUri || null : null;
  }

  async getVerifiedLocalUri(track) {
    await this.init();
    const key = this.resolveExistingKey(track);
    const rec = key ? this.records.get(key) : null;
    if (!rec?.localUri) return null;
    try {
      const info = await FileSystem.getInfoAsync(rec.localUri);
      if (info.exists && Number(info.size || 0) >= MIN_VALID_AUDIO_BYTES) {
        return rec.localUri;
      }
      // File missing on disk — clean stale entry cleanly
      this.records.delete(key);
      this.removeAliasesForKey(key);
      await this.persistIndex().catch(() => {});
      this.notify();
    } catch {
      // Ignore probe error
    }
    return null;
  }

  async downloadTrack(rawTrack) {
    await this.init();
    const safeTrack = mediaSafety.sanitizeTrack(rawTrack, { filterRingtones: false });
    if (!safeTrack) {
      throw new Error('This track cannot be downloaded safely.');
    }

    const existingKey = this.resolveExistingKey(safeTrack);
    const existingRecord = existingKey ? this.records.get(existingKey) : null;
    if (existingRecord) {
      const valid = await this.getVerifiedLocalUri(safeTrack);
      if (valid) {
        return { status: 'ALREADY_DOWNLOADED', record: existingRecord };
      }
    }

    const activeTask = existingKey ? this.tasks.get(existingKey) : null;
    if (activeTask && (activeTask.status === 'QUEUED' || activeTask.status === 'DOWNLOADING')) {
      return { status: 'ALREADY_IN_PROGRESS', task: activeTask };
    }

    const key = existingKey || getCanonicalDownloadKey(safeTrack);
    if (!key) {
      throw new Error('Unable to compute unique track key for download.');
    }

    const task = {
      key,
      track: safeTrack,
      status: 'QUEUED',
      progressPct: 0,
      bytesWritten: 0,
      expectedBytes: 0,
      error: null,
      cancelled: false,
      resumable: null,
    };

    this.tasks.set(key, task);
    this.indexAliases(key, safeTrack);
    this.queueOrder.push(key);
    this.notify();

    this.pumpQueue();
    return { status: 'QUEUED', task };
  }

  getMissingTracks(rawTracks = []) {
    const missingTracks = [];
    let alreadyDownloadedCount = 0;
    let alreadyActiveCount = 0;
    const seenBatchKeys = new Set();

    for (const item of rawTracks) {
      const track = item?.track || item;
      if (!track) continue;
      const key = this.resolveExistingKey(track) || getCanonicalDownloadKey(track);
      if (!key || seenBatchKeys.has(key)) continue;
      seenBatchKeys.add(key);

      if (this.records.has(key)) {
        alreadyDownloadedCount += 1;
        continue;
      }
      const existingTask = this.tasks.get(key);
      if (existingTask && (existingTask.status === 'QUEUED' || existingTask.status === 'DOWNLOADING')) {
        alreadyActiveCount += 1;
        continue;
      }
      missingTracks.push(track);
    }

    return { missingTracks, alreadyDownloadedCount, alreadyActiveCount };
  }

  async downloadMissingFromPlaylist(playlist) {
    await this.init();
    const rawTracks = (playlist?.tracks || []).map((entry) => entry?.track || entry).filter(Boolean);
    const { missingTracks, alreadyDownloadedCount, alreadyActiveCount } = this.getMissingTracks(rawTracks);

    let queuedCount = 0;
    for (const t of missingTracks) {
      try {
        const res = await this.downloadTrack(t);
        if (res.status === 'QUEUED') queuedCount += 1;
      } catch {
        // Skip invalid entry gracefully
      }
    }

    return {
      totalTracks: rawTracks.length,
      queuedCount,
      skippedDownloadedCount: alreadyDownloadedCount,
      skippedActiveCount: alreadyActiveCount,
    };
  }

  pumpQueue() {
    const maxConc = networkHealthService.getDownloadConcurrency();
    while (this.activeCount < maxConc && this.queueOrder.length > 0) {
      const nextKey = this.queueOrder.shift();
      const task = this.tasks.get(nextKey);
      if (!task || task.cancelled || task.status !== 'QUEUED' || this.records.has(nextKey)) {
        continue;
      }
      this.activeCount += 1;
      this.executeTask(task)
        .catch(() => {})
        .finally(() => {
          this.activeCount = Math.max(0, this.activeCount - 1);
          this.pumpQueue();
        });
    }
  }

  async executeTask(task) {
    task.status = 'DOWNLOADING';
    task.error = null;
    this.notify();

    const safeUrl = mediaSafety.validateTrustedAudioUrl(task.track.playbackUrl);
    if (!safeUrl) {
      task.status = 'FAILED';
      task.error = 'Untrusted download URL.';
      this.notify();
      return;
    }

    await this.ensureDir();
    const ext = getSafeAudioExtension(safeUrl);
    const finalUri = `${DOWNLOADS_DIR}${task.key}${ext}`;
    const partUri = `${DOWNLOADS_DIR}${task.key}${ext}.part`;

    // Fast path: if sync audio cache already completed this track, promote locally with zero bandwidth
    try {
      const syncCached = await sessionAudioCache.getCachedFileUri(task.track);
      if (syncCached?.localUri && Number(syncCached.sizeBytes || 0) >= MIN_VALID_AUDIO_BYTES) {
        await FileSystem.copyAsync({ from: syncCached.localUri, to: finalUri });
        await this.completeTask(task, finalUri, Number(syncCached.sizeBytes));
        return;
      }
    } catch {
      // Fall back to HTTPS download
    }

    let lastErr = null;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      if (task.cancelled) return;
      try {
        const sizeBytes = await this.runSingleAttempt(task, safeUrl, partUri);
        if (task.cancelled) return;

        await FileSystem.deleteAsync(finalUri, { idempotent: true }).catch(() => {});
        await FileSystem.moveAsync({ from: partUri, to: finalUri });
        await this.completeTask(task, finalUri, sizeBytes);
        return;
      } catch (err) {
        lastErr = err;
        await FileSystem.deleteAsync(partUri, { idempotent: true }).catch(() => {});
        if (task.cancelled) return;
        if (attempt < MAX_RETRIES) {
          const backoffMs = 1200 * (attempt + 1);
          await new Promise((r) => setTimeout(r, backoffMs));
        }
      }
    }

    task.status = 'FAILED';
    task.error = lastErr?.message || 'Download failed on current network.';
    this.notify();
  }

  async runSingleAttempt(task, safeUrl, partUri) {
    let lastEmitPct = -5;
    let lastEmitMs = 0;
    let lastByteTime = Date.now();
    let lastObservedBytes = 0;
    const attemptStartMs = Date.now();

    await FileSystem.deleteAsync(partUri, { idempotent: true }).catch(() => {});

    const resumable = FileSystem.createDownloadResumable(
      safeUrl,
      partUri,
      {
        headers: {
          Accept: 'audio/*,*/*',
          'User-Agent': 'AirBeats-Mobile/1.4',
        },
      },
      (dp) => {
        const written = Number(dp?.totalBytesWritten) || 0;
        const expected = Number(dp?.totalBytesExpectedToWrite) || 0;
        if (written > lastObservedBytes) {
          lastObservedBytes = written;
          lastByteTime = Date.now();
        }
        task.bytesWritten = written;
        task.expectedBytes = expected;
        const pct = expected > 0
          ? Math.min(99, Math.max(1, Math.round((written / expected) * 100)))
          : Math.min(95, Math.max(1, Math.round((written / (4 * 1024 * 1024)) * 100)));

        const now = Date.now();
        if (pct - lastEmitPct >= 3 || now - lastEmitMs >= 320) {
          lastEmitPct = pct;
          lastEmitMs = now;
          task.progressPct = pct;
          this.notify();
        }
      }
    );

    task.resumable = resumable;

    // Watchdog cancels only true zero-progress stalls, never interrupting slow steady kbps downloads
    const watchdog = setInterval(() => {
      if (Date.now() - lastByteTime > STALL_WATCHDOG_MS) {
        resumable.pauseAsync().catch(() => {});
      }
    }, 5000);

    try {
      const result = await resumable.downloadAsync();
      if (!result?.uri) {
        throw new Error('Incomplete audio download.');
      }
      const info = await FileSystem.getInfoAsync(partUri);
      const sizeBytes = Number(info?.size || 0);
      if (!info?.exists || sizeBytes < MIN_VALID_AUDIO_BYTES || sizeBytes > MAX_DOWNLOAD_BYTES) {
        throw new Error('Downloaded audio failed safety/size verification.');
      }
      networkHealthService.recordTransferSpeed(sizeBytes, Date.now() - attemptStartMs);
      networkHealthService.recordRequestOutcome({ ok: true, latencyMs: 300 });
      return sizeBytes;
    } catch (err) {
      networkHealthService.recordRequestOutcome({ ok: false, networkError: true });
      throw err;
    } finally {
      clearInterval(watchdog);
      task.resumable = null;
    }
  }

  async completeTask(task, localUri, sizeBytes) {
    const record = {
      key: task.key,
      track: task.track,
      localUri,
      sizeBytes,
      downloadedAtMs: Date.now(),
    };
    this.tasks.delete(task.key);
    this.records.set(task.key, record);
    this.indexAliases(task.key, task.track);
    await this.persistIndex().catch(() => {});
    this.notify();
    if (task.track) {
      lyricsService.prefetchForTrack(task.track, { pinOffline: true }).catch(() => {});
    }
  }

  async removeDownload(trackOrKey) {
    await this.init();
    const key = typeof trackOrKey === 'string' && (this.records.has(trackOrKey) || this.tasks.has(trackOrKey))
      ? trackOrKey
      : this.resolveExistingKey(trackOrKey);
    if (!key) return;

    const task = this.tasks.get(key);
    if (task) {
      task.cancelled = true;
      await task.resumable?.pauseAsync().catch(() => {});
      this.tasks.delete(key);
    }

    const rec = this.records.get(key);
    if (rec?.localUri) {
      await FileSystem.deleteAsync(rec.localUri, { idempotent: true }).catch(() => {});
    }
    this.records.delete(key);
    this.removeAliasesForKey(key);
    await this.persistIndex().catch(() => {});
    this.notify();
    if (task.track) {
      lyricsService.prefetchForTrack(task.track, { pinOffline: true }).catch(() => {});
    }
  }

  async clearAllDownloads() {
    await this.init();
    for (const task of this.tasks.values()) {
      task.cancelled = true;
      await task.resumable?.pauseAsync().catch(() => {});
    }
    this.tasks.clear();
    this.queueOrder = [];
    for (const rec of this.records.values()) {
      if (rec?.localUri) {
        await FileSystem.deleteAsync(rec.localUri, { idempotent: true }).catch(() => {});
      }
    }
    this.records.clear();
    this.aliasToKey.clear();
    await this.persistIndex().catch(() => {});
    this.notify();
    if (task.track) {
      lyricsService.prefetchForTrack(task.track, { pinOffline: true }).catch(() => {});
    }
  }
}

export const offlineDownloadManager = new OfflineDownloadManager();
