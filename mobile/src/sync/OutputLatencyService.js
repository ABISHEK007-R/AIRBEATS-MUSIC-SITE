import { SYNC_CONFIG } from '../config/syncConfig.js';

const STORAGE_KEY_MANUAL_OFFSET = 'airbeats_sync_manual_latency_ms';

/**
 * Tracks per-device audio pipeline output latency (hardware AudioTrack/Oboe or iOS AVAudioSession)
 * plus a persisted user-calibrated offset (e.g., for Bluetooth headsets/speakers).
 */
export class OutputLatencyService {
  constructor({ nativeBridge = null, storage = null, platform = 'android' } = {}) {
    this.nativeBridge = nativeBridge;
    this.storage = storage;
    this.platform = platform;
    this.route = 'SPEAKER';
    this.measuredOutputLatencyMs =
      platform === 'ios' ? 24 : SYNC_CONFIG.defaultSpeakerLatencyMs;
    this.manualCalibrationOffsetMs = 0;
    this.hardwareMeasured = false;
    this.listeners = new Set();
    this.hydrated = false;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  emit() {
    const snap = this.getSnapshot();
    for (const cb of this.listeners) {
      try {
        cb(snap);
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  async hydrate() {
    if (this.hydrated) return this.getSnapshot();
    this.hydrated = true;

    if (this.storage?.getItem) {
      try {
        const raw = await this.storage.getItem(STORAGE_KEY_MANUAL_OFFSET);
        if (raw !== null && raw !== undefined) {
          const parsed = Number(raw);
          if (Number.isFinite(parsed)) {
            const step = Math.max(1, SYNC_CONFIG.manualOffsetStepMs || 1);
            const stepped = Math.round(parsed / step) * step;
            this.manualCalibrationOffsetMs = Math.min(
              SYNC_CONFIG.manualOffsetMaxMs,
              Math.max(SYNC_CONFIG.manualOffsetMinMs, stepped)
            );
          }
        }
      } catch {
        // Ignore storage read errors
      }
    }

    await this.refreshHardwareEstimate().catch(() => {});
    this.emit();
    return this.getSnapshot();
  }

  async refreshHardwareEstimate() {
    if (this.nativeBridge?.getOutputLatencyEstimate) {
      try {
        const info = await this.nativeBridge.getOutputLatencyEstimate();
        if (info && Number.isFinite(Number(info.estimatedMs))) {
          this.route = String(info.route || 'SPEAKER');
          this.measuredOutputLatencyMs = Math.max(
            0,
            Math.round(Number(info.estimatedMs) * 10) / 10
          );
          this.hardwareMeasured = Boolean(info.hardwareMeasured);
          this.emit();
          return this.getSnapshot();
        }
      } catch {
        // Fallback below
      }
    }

    // iOS fallback using conservative AVAudioSession outputLatency + ioBufferDuration baseline
    if (this.platform === 'ios') {
      this.route = 'SPEAKER';
      this.measuredOutputLatencyMs = 24;
      this.hardwareMeasured = false;
    }
    this.emit();
    return this.getSnapshot();
  }

  updateLiveMeasuredLatency(latencyMs, hardwareMeasured = true) {
    const num = Number(latencyMs);
    if (!Number.isFinite(num) || num <= 0 || num > 400) return;
    const rounded = Math.round(num * 10) / 10;
    const changed =
      Math.abs(rounded - this.measuredOutputLatencyMs) >= 1.5 ||
      this.hardwareMeasured !== hardwareMeasured;
    this.measuredOutputLatencyMs = rounded;
    this.hardwareMeasured = Boolean(hardwareMeasured);
    if (changed) {
      this.emit();
    }
  }

  async setManualOffsetMs(offsetMs) {
    const step = Math.max(1, SYNC_CONFIG.manualOffsetStepMs || 1);
    const stepped = Math.round((Number(offsetMs) || 0) / step) * step;
    const clamped = Math.min(
      SYNC_CONFIG.manualOffsetMaxMs,
      Math.max(SYNC_CONFIG.manualOffsetMinMs, stepped)
    );
    this.manualCalibrationOffsetMs = clamped;
    this.emit();

    if (this.storage?.setItem) {
      try {
        await this.storage.setItem(STORAGE_KEY_MANUAL_OFFSET, String(clamped));
      } catch {
        // Ignore storage errors
      }
    }
    return this.getSnapshot();
  }

  getMeasuredOutputLatencyMs() {
    return this.measuredOutputLatencyMs;
  }

  getManualOffsetMs() {
    return this.manualCalibrationOffsetMs;
  }

  getTotalOutputLatencyMs() {
    return Math.max(0, this.measuredOutputLatencyMs + this.manualCalibrationOffsetMs);
  }

  getSnapshot() {
    return {
      route: this.route,
      measuredOutputLatencyMs: Math.round(this.measuredOutputLatencyMs * 10) / 10,
      manualCalibrationOffsetMs: this.manualCalibrationOffsetMs,
      totalOutputLatencyMs: Math.round(this.getTotalOutputLatencyMs() * 10) / 10,
      hardwareMeasured: this.hardwareMeasured,
    };
  }
}
