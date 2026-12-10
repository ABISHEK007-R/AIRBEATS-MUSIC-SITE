/**
 * Track Cache Manager for synchronized local pre-caching.
 * Decoupled from file-system specifics via injected cacheBackend (Dependency Inversion).
 * Enforces HTTPS/extension validation via mediaSafety and drives READY_TO_SYNC barrier states.
 */

export const CACHE_STAGE_STATES = {
  IDLE: 'IDLE',
  DOWNLOADING: 'DOWNLOADING',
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
    this.errorMessage = '';
  }

  getSnapshot() {
    return {
      readyState: this.state,
      downloadPct: this.progressPct,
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

  async stageTrack(track, stageSeq, { onProgress, onPrepared, onError } = {}) {
    if (!track) throw new Error('Track is required for staging.');

    const safeUrl = this.mediaValidator?.validateTrustedAudioUrl
      ? this.mediaValidator.validateTrustedAudioUrl(track.playbackUrl)
      : track.playbackUrl;

    if (!safeUrl) {
      const err = new Error('Blocked untrusted track stream URL before cache staging.');
      this.state = CACHE_STAGE_STATES.ERROR;
      this.progressPct = 0;
      this.errorMessage = err.message;
      await onError?.(err.message);
      throw err;
    }

    this.activeStageSeq = stageSeq;
    this.state = CACHE_STAGE_STATES.DOWNLOADING;
    this.progressPct = 0;
    this.errorMessage = '';
    await onProgress?.(0, CACHE_STAGE_STATES.DOWNLOADING);

    try {
      const safeTrack = { ...track, playbackUrl: safeUrl };
      const { localUri } = await this.cacheBackend.ensureCached(safeTrack, {
        onProgress: (pct) => {
          if (this.activeStageSeq !== stageSeq) return;
          const clamped = Math.min(100, Math.max(0, Math.round(Number(pct) || 0)));
          const st =
            clamped >= 100
              ? CACHE_STAGE_STATES.READY_TO_SYNC
              : CACHE_STAGE_STATES.DOWNLOADING;
          this.progressPct = clamped;
          this.state = st;
          onProgress?.(clamped, st);
        },
      });

      if (this.activeStageSeq !== stageSeq) return null;

      this.cachedTrackUris.set(String(track.id), localUri);
      await onPrepared?.(localUri);

      this.progressPct = 100;
      this.state = CACHE_STAGE_STATES.READY_TO_SYNC;
      await onProgress?.(100, CACHE_STAGE_STATES.READY_TO_SYNC);
      return localUri;
    } catch (err) {
      if (this.activeStageSeq !== stageSeq) return null;
      const msg = err?.message || 'Track cache verification failed.';
      this.state = CACHE_STAGE_STATES.ERROR;
      this.progressPct = 0;
      this.errorMessage = msg;
      await onError?.(msg);
      throw err;
    }
  }

  markPlaying() {
    this.progressPct = 100;
    this.state = CACHE_STAGE_STATES.PLAYING;
  }

  clearAll() {
    this.activeStageSeq = 0;
    this.cachedTrackUris.clear();
    this.state = CACHE_STAGE_STATES.IDLE;
    this.progressPct = 0;
    this.errorMessage = '';
    if (typeof this.cacheBackend.clearSessionCache === 'function') {
      this.cacheBackend.clearSessionCache().catch(() => {});
    }
  }
}
