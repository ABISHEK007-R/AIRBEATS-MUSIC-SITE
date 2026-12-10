/**
 * Closed-Loop Drift Controller.
 * Compares actual audio position against expected Host timeline position:
 *   driftMs = actualPositionMs - expectedTimelinePositionMs
 * Applies tiered compensation:
 *   - Deadband (|driftMs| <= 30ms): keep/restore 1.0x
 *   - Gentle playback-rate trim (30ms < |driftMs| <= 180ms): 0.985x..1.015x proportional trim
 *   - Hard seek resync (|driftMs| > 180ms or post-buffering/pause recovery): seek & reset to 1.0x
 */

export const DEFAULT_DRIFT_POLICY = {
  deadbandMs: 30,
  softTrimMaxMs: 180,
  minTrimRate: 0.985,
  maxTrimRate: 1.015,
  seekCooldownMs: 1100,
};

export class DriftController {
  constructor({ clockSync, policy = {}, nowProvider = () => Date.now() } = {}) {
    if (!clockSync) {
      throw new Error('DriftController requires a ClockSyncService.');
    }
    this.clockSync = clockSync;
    this.policy = { ...DEFAULT_DRIFT_POLICY, ...policy };
    this.nowProvider = nowProvider;
    this.reset();
  }

  evaluate({
    anchorPositionMs,
    hostEpochMs,
    actualPositionMs,
    isBuffering = false,
    forceHardResync = false,
    nowLocalMs = this.nowProvider(),
  }) {
    if (isBuffering) {
      this.lastAction = 'BUFFERING_HOLD';
      return {
        action: 'BUFFERING_HOLD',
        shouldSeek: false,
        rateNudge: 1.0,
        targetPositionSec: Math.max(0, actualPositionMs / 1000),
        driftMs: this.lastDriftMs,
        expectedPosMs: Math.max(0, actualPositionMs),
      };
    }

    const elapsedSinceAnchor = Math.max(0, this.clockSync.getHostNowMs(nowLocalMs) - hostEpochMs);
    const expectedPosMs = Math.max(0, anchorPositionMs + elapsedSinceAnchor);
    const driftMs = Math.round(actualPositionMs - expectedPosMs);
    const absDrift = Math.abs(driftMs);

    this.lastDriftMs = driftMs;
    if (absDrift > this.peakAbsDriftMs) {
      this.peakAbsDriftMs = absDrift;
    }

    if (absDrift <= this.policy.deadbandMs && !forceHardResync) {
      this.lastAction = 'DEADBAND';
      return {
        action: 'DEADBAND',
        shouldSeek: false,
        rateNudge: 1.0,
        targetPositionSec: expectedPosMs / 1000,
        driftMs,
        expectedPosMs,
      };
    }

    const cooldownOk = nowLocalMs - this.lastSeekTs >= this.policy.seekCooldownMs;
    if ((absDrift > this.policy.softTrimMaxMs || forceHardResync) && cooldownOk) {
      this.lastSeekTs = nowLocalMs;
      this.seekResyncCount += 1;
      this.lastAction = 'SEEK_RESYNC';
      const seekSettleMs = Math.min(35, Math.round((this.clockSync.getRttMs() || 16) / 2));
      return {
        action: 'SEEK_RESYNC',
        shouldSeek: true,
        rateNudge: 1.0,
        targetPositionSec: Math.max(0, (expectedPosMs + seekSettleMs) / 1000),
        driftMs,
        expectedPosMs,
      };
    }

    // Proportional gentle trim in [0.985x..1.015x]: ahead (drift > 0) -> slow (<1.0); behind (<0) -> speed up (>1.0)
    const span = Math.max(1, this.policy.softTrimMaxMs - this.policy.deadbandMs);
    const norm = Math.min(1, Math.max(0, (absDrift - this.policy.deadbandMs) / span));
    const maxOffset = Math.max(this.policy.maxTrimRate - 1.0, 1.0 - this.policy.minTrimRate);
    const minOffset = maxOffset * 0.55;
    const offsetMag = minOffset + norm * (maxOffset - minOffset);
    const rawRate = driftMs > 0 ? 1.0 - offsetMag : 1.0 + offsetMag;
    const clampedRate = Number(
      Math.min(this.policy.maxTrimRate, Math.max(this.policy.minTrimRate, rawRate)).toFixed(4)
    );

    this.rateTrimCount += 1;
    this.lastAction = 'RATE_TRIM';
    return {
      action: 'RATE_TRIM',
      shouldSeek: false,
      rateNudge: clampedRate,
      targetPositionSec: expectedPosMs / 1000,
      driftMs,
      expectedPosMs,
    };
  }

  getTelemetry() {
    return {
      lastDriftMs: this.lastDriftMs,
      peakAbsDriftMs: this.peakAbsDriftMs,
      lastDriftAction: this.lastAction,
      seekResyncCount: this.seekResyncCount,
      rateTrimCount: this.rateTrimCount,
    };
  }

  reset() {
    this.lastSeekTs = 0;
    this.lastDriftMs = 0;
    this.peakAbsDriftMs = 0;
    this.lastAction = 'IDLE';
    this.seekResyncCount = 0;
    this.rateTrimCount = 0;
  }
}
