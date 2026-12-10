/**
 * Playback Timeline Scheduler.
 * Maps Host future timeline timestamps (`targetHostStartEpochMs = hostNowMs + leadTimeMs`)
 * to listener local clocks via ClockSyncService and manages scheduled / late-catchup execution.
 */

export const DEFAULT_TIMELINE_POLICY = {
  minLeadMs: 250,
  maxLeadMs: 600,
  armOverheadMs: 110,
  safetyMarginMs: 175,
  decoderWarmMs: 18,
  minArmLeadMs: 20,
  maxLateRecoveryMs: 180000,
};

export class PlaybackTimelineScheduler {
  constructor({ clockSync, policy = {}, nowProvider = () => Date.now() } = {}) {
    if (!clockSync) {
      throw new Error('PlaybackTimelineScheduler requires a ClockSyncService.');
    }
    this.clockSync = clockSync;
    this.policy = { ...DEFAULT_TIMELINE_POLICY, ...policy };
    this.nowProvider = nowProvider;
    this.pendingTimer = null;
    this.lastLeadTimeMs = 0;
  }

  /**
   * Computes Host future execution timestamp:
   *   targetHostStartEpochMs = hostNowMs + leadTimeMs
   */
  planHostStart({
    maxPeerRttMs = this.clockSync.getRttMs(),
    armOverheadMs = this.policy.armOverheadMs,
    safetyMarginMs = this.policy.safetyMarginMs,
  } = {}) {
    const observedRtt = Math.max(10, Number(maxPeerRttMs) || Number(this.clockSync.getRttMs()) || 25);
    const rawLead = Math.round(observedRtt * 1.2 + armOverheadMs + safetyMarginMs);
    const leadTimeMs = Math.min(this.policy.maxLeadMs, Math.max(this.policy.minLeadMs, rawLead));
    this.lastLeadTimeMs = leadTimeMs;
    const targetHostStartEpochMs = this.nowProvider() + leadTimeMs;
    return {
      targetHostStartEpochMs,
      startAtHostMs: targetHostStartEpochMs,
      leadTimeMs,
    };
  }

  /**
   * Translates a Host target timestamp into local execution timing using estimated clock offset.
   */
  resolveExecutionPlan({
    targetHostStartEpochMs,
    anchorPositionMs = 0,
    nowLocalMs = this.nowProvider(),
    bufferingAllowanceMs = 0,
  }) {
    if (!Number.isFinite(Number(targetHostStartEpochMs))) {
      return {
        mode: 'IMMEDIATE',
        targetLocalStartEpochMs: nowLocalMs,
        startAtLocalMs: nowLocalMs,
        waitMs: 0,
        startPositionSec: Math.max(0, anchorPositionMs / 1000),
        lateByMs: 0,
      };
    }

    const targetLocalStartEpochMs = this.clockSync.hostToLocalEpochMs(targetHostStartEpochMs);
    const remainingMs = targetLocalStartEpochMs - nowLocalMs;

    if (remainingMs >= this.policy.minArmLeadMs) {
      const waitMs = Math.max(0, Math.round(remainingMs - this.policy.decoderWarmMs));
      return {
        mode: 'SCHEDULED',
        targetLocalStartEpochMs,
        startAtLocalMs: targetLocalStartEpochMs,
        waitMs,
        startPositionSec: Math.max(0, anchorPositionMs / 1000),
        lateByMs: 0,
      };
    }

    const lateByMs = Math.max(0, Math.round(nowLocalMs - targetLocalStartEpochMs));
    if (lateByMs > this.policy.maxLateRecoveryMs) {
      return {
        mode: 'STALE_WAIT_NEXT',
        targetLocalStartEpochMs,
        startAtLocalMs: targetLocalStartEpochMs,
        waitMs: 0,
        startPositionSec: Math.max(0, anchorPositionMs / 1000),
        lateByMs,
      };
    }

    const oneWayRttMs = Math.min(75, Math.round((this.clockSync.getRttMs() || 20) / 2));
    const elapsedPosMs = Math.max(
      0,
      anchorPositionMs + lateByMs + oneWayRttMs + bufferingAllowanceMs
    );
    return {
      mode: 'LATE_CATCHUP_SEEK',
      targetLocalStartEpochMs,
      startAtLocalMs: targetLocalStartEpochMs,
      waitMs: 0,
      startPositionSec: elapsedPosMs / 1000,
      lateByMs,
    };
  }

  scheduleCallback(waitMs, fn) {
    this.cancelScheduled();
    const delay = Math.max(0, Number(waitMs) || 0);
    if (delay <= 12) {
      return Promise.resolve().then(() => fn());
    }
    return new Promise((resolve) => {
      this.pendingTimer = setTimeout(async () => {
        this.pendingTimer = null;
        await fn();
        resolve();
      }, delay);
    });
  }

  cancelScheduled() {
    if (this.pendingTimer) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
  }

  reset() {
    this.cancelScheduled();
    this.lastLeadTimeMs = 0;
  }
}
