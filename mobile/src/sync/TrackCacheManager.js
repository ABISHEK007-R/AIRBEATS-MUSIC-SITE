/**
 * Track Cache Manager for synchronized local pre-caching.
 * Decoupled from file-system specifics via injected cacheBackend (Dependency Inversion).
 * Enforces HTTPS/extension validation via mediaSafety and drives READY_TO_SYNC barrier states.
 */

import { SYNC_CONFIG } from '../config/syncConfig.js';

export const CACHE_STAGE_STATES = {
  IDLE: 'IDLE',
  DOWNLOADING: 'DOWNLOADING',
  DECODING: 'DECODING',
  READY_TO_SYNC: 'READY',
  PLAYING: 'PLAYING',
  ERROR: 'ERROR',
};

export class TrackCacheManager {
  constructor({ cacheBackend, mediaValidator }) {
    if (!cacheBackend) {
      throw new Error('TrackCacheManager requires a cacheBackend implementation.');
    }
    this.cacheBackend = cacheBackend;
    this.mediaValidator = mediaValidator;
    this.cachedTrackUris = new Map();
    this.activeStageSeq = 0;
    this.state = CACHE_STAGE_STATES.IDLE;
    this.progressPct = 0;
    this.thresholdReached = false;
    this.isCompleted = false;
    this.cacheKey = '';
    this.bytesWritten = 0;
    this.expectedBytes = -1;
    this.sha256 = '';
    this.chunkSource = 'OWN_INTERNET';
    this.peerChunksReceived = 0;
    this.errorMessage = '';
  }

  getSnapshot() {
    return {
      readyState: this.state,
      downloadPct: this.progressPct,
      thresholdReached: this.thresholdReached,
      isCompleted: this.isCompleted,
      cacheKey: this.cacheKey,
      bytesWritten: this.bytesWritten,
      expectedBytes: this.expectedBytes,
      sha256: this.sha256,
      chunkSource: this.chunkSource,
      peerChunksReceived: this.peerChunksReceived,
      errorMessage: this.errorMessage,
      isReadyToSync:
        this.state === CACHE_STAGE_STATES.READY_TO_SYNC ||
        this.state === CACHE_STAGE_STATES.PLAYING,
    };
  }

  async getCachedUri(track) {
    if (!track) return null;
    const memHit = this.cachedTrackUris.get(String(track.id));
    if (memHit) return memHit;
    const diskHit = await this.cacheBackend.getCachedFileUri(track).catch(() => null);
    if (diskHit?.localUri) {
      this.cachedTrackUris.set(String(track.id), diskHit.localUri);
      return diskHit.localUri;
    }
    return null;
  }

  async prefetchTrack(track) {
    if (!track?.playbackUrl) return null;
    const safeUrl = this.mediaValidator?.validateTrustedAudioUrl
      ? this.mediaValidator.validateTrustedAudioUrl(track.playbackUrl)
      : track.playbackUrl;
    if (!safeUrl) return null;
    try {
      const res = await this.cacheBackend.ensureCached({ ...track, playbackUrl: safeUrl });
      if (res?.localUri) {
        this.cachedTrackUris.set(String(track.id), res.localUri);
      }
      return res?.localUri || null;
    } catch {
      return null;
    }
  }

  async stageTrack(
    track,
    stageSeq,
    { expectedSha256 = null, onProgress, onBackgroundProgress, onPrepared, onError } = {}
  ) {
    if (!track) throw new Error('Track is required for staging.');

    const safeUrl = this.mediaValidator?.validateTrustedAudioUrl
      ? this.mediaValidator.validateTrustedAudioUrl(track.playbackUrl)
      : track.playbackUrl;

    if (!safeUrl) {
      const err = new Error('Blocked untrusted track stream URL before cache staging.');
      this.state = CACHE_STAGE_STATES.ERROR;
      this.progressPct = 0;
      this.thresholdReached = false;
      this.isCompleted = false;
      this.errorMessage = err.message;
      await onError?.(err.message);
      throw err;
    }

    this.activeStageSeq = stageSeq;
    this.state = CACHE_STAGE_STATES.DOWNLOADING;
    this.progressPct = 0;
    this.thresholdReached = false;
    this.isCompleted = false;
    this.sha256 = '';
    this.errorMessage = '';
    await onProgress?.(0, CACHE_STAGE_STATES.DOWNLOADING);

    try {
      const safeTrack = { ...track, playbackUrl: safeUrl };
      const thresholdPct = SYNC_CONFIG.syncStartThresholdPct || 30;
      const supportsProgressive =
        SYNC_CONFIG.progressiveDownloadEnabled &&
        typeof this.cacheBackend.ensureProgressiveThreshold === 'function';

      const result = supportsProgressive
        ? await this.cacheBackend.ensureProgressiveThreshold(safeTrack, {
            thresholdPct,
            onProgress: (pct, meta) => {
              if (this.activeStageSeq !== stageSeq || this.thresholdReached) return;
              const clamped = Math.min(99, Math.max(0, Math.round(Number(pct) || 0)));
              this.progressPct = clamped;
              this.state = CACHE_STAGE_STATES.DOWNLOADING;
              if (meta) {
                this.cacheKey = meta.cacheKey || this.cacheKey;
                this.bytesWritten = Number(meta.bytesWritten) || this.bytesWritten;
                if (Number(meta.expectedBytes) > 0) this.expectedBytes = Number(meta.expectedBytes);
                if (meta.chunkSource) this.chunkSource = meta.chunkSource;
                if (Number.isFinite(meta.peerChunksReceived)) this.peerChunksReceived = meta.peerChunksReceived;
              }
              onProgress?.(clamped, CACHE_STAGE_STATES.DOWNLOADING, meta);
            },
            onBackgroundProgress: (pct, completed, finalLocalUri, meta) => {
              if (this.activeStageSeq !== stageSeq) return;
              const clamped = Math.min(100, Math.max(this.progressPct, Math.round(Number(pct) || 0)));
              this.progressPct = clamped;
              if (meta) {
                this.cacheKey = meta.cacheKey || this.cacheKey;
                this.bytesWritten = Number(meta.bytesWritten) || this.bytesWritten;
                if (Number(meta.expectedBytes) > 0) this.expectedBytes = Number(meta.expectedBytes);
                if (meta.chunkSource) this.chunkSource = meta.chunkSource;
                if (Number.isFinite(meta.peerChunksReceived)) this.peerChunksReceived = meta.peerChunksReceived;
              }
              if (completed) {
                this.isCompleted = true;
                if (finalLocalUri) {
                  this.cachedTrackUris.set(String(track.id), finalLocalUri);
                }
              }
              onBackgroundProgress?.(clamped, completed, finalLocalUri, meta);
            },
          })
        : await this.cacheBackend.ensureCached(safeTrack, {
            onProgress: (pct) => {
              if (this.activeStageSeq !== stageSeq) return;
              const clamped = Math.min(99, Math.max(0, Math.round(Number(pct) || 0)));
              this.progressPct = clamped;
              this.state = CACHE_STAGE_STATES.DOWNLOADING;
              onProgress?.(clamped, CACHE_STAGE_STATES.DOWNLOADING);
            },
          });

      if (this.activeStageSeq !== stageSeq) return null;

      const resolvedUri = result?.playUri || result?.localUri;
      const initialPct = Math.min(
        100,
        Math.max(
          supportsProgressive ? thresholdPct : 100,
          Math.round(Number(result?.initialPct ?? 100) || 100)
        )
      );
      if (result?.cacheKey) this.cacheKey = result.cacheKey;
      if (Number(result?.bytesWritten) > 0) this.bytesWritten = Number(result.bytesWritten);
      if (Number(result?.expectedBytes) > 0) this.expectedBytes = Number(result.expectedBytes);
      if (result?.chunkSource) this.chunkSource = result.chunkSource;
      if (Number.isFinite(result?.peerChunksReceived)) {
        this.peerChunksReceived = result.peerChunksReceived;
      }

      if (
        (result?.isCompleted || initialPct >= 100) &&
        typeof this.cacheBackend.computeSha256 === 'function'
      ) {
        const computedHash = await this.cacheBackend.computeSha256(
          result?.localFileUri || resolvedUri
        );
        if (computedHash) {
          this.sha256 = String(computedHash).toLowerCase();
          if (
            SYNC_CONFIG.requireSha256Verification &&
            expectedSha256 &&
            String(expectedSha256).toLowerCase() !== this.sha256
          ) {
            throw new Error('Downloaded track failed SHA-256 integrity verification.');
          }
        }
      }

      this.state = CACHE_STAGE_STATES.DECODING;
      this.progressPct = initialPct;
      await onProgress?.(initialPct, CACHE_STAGE_STATES.DECODING);

      this.cachedTrackUris.set(String(track.id), resolvedUri);
      await onPrepared?.(resolvedUri, result);

      this.progressPct = initialPct;
      this.thresholdReached = true;
      this.isCompleted = Boolean(result?.isCompleted ?? initialPct >= 100);
      this.state = CACHE_STAGE_STATES.READY_TO_SYNC;
      await onProgress?.(initialPct, CACHE_STAGE_STATES.READY_TO_SYNC);
      return resolvedUri;
    } catch (err) {
      if (this.activeStageSeq !== stageSeq) return null;
      const msg = err?.message || 'Track cache verification failed.';
      this.state = CACHE_STAGE_STATES.ERROR;
      this.progressPct = 0;
      this.thresholdReached = false;
      this.isCompleted = false;
      this.errorMessage = msg;
      await onError?.(msg);
      throw err;
    }
  }

  markPlaying() {
    this.state = CACHE_STAGE_STATES.PLAYING;
    if (this.isCompleted) {
      this.progressPct = 100;
    }
  }

  clearAll() {
    this.activeStageSeq = 0;
    this.cachedTrackUris.clear();
    this.state = CACHE_STAGE_STATES.IDLE;
    this.progressPct = 0;
    this.thresholdReached = false;
    this.isCompleted = false;
    this.sha256 = '';
    this.errorMessage = '';
    if (typeof this.cacheBackend.clearSessionCache === 'function') {
      this.cacheBackend.clearSessionCache().catch(() => {});
    }
  }
}
