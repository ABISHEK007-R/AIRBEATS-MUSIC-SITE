import { SYNC_CONFIG } from '../config/syncConfig.js';

/**
 * Playback Timeline Scheduler.
 * Computes adaptive Host lead times:
 *   lead = clamp(maxP95Rtt * 4 + maxAudioStartLatency + 300, 800, 1500) ms
 * Translates Host acoustic timestamps into local engine execution times:
 *   localStartTime = hostStartTime - clockOffset - outputLatency
 */

export const DEFAULT_TIMELINE_POLICY = {
  leadRttP95Multiplier: SYNC_CONFIG.leadRttP95Multiplier,
  leadSafetyMarginMs: SYNC_CONFIG.leadSafetyMarginMs,
  minLeadMs: SYNC_CONFIG.leadMinMs,
  maxLeadMs: SYNC_CONFIG.leadMaxMs,
  decoderWarmOffsetMs: SYNC_CONFIG.decoderWarmOffsetMs,
  minArmLeadMs: SYNC_CONFIG.minArmLeadMs,
  maxLateRecoveryMs: SYNC_CONFIG.maxLateRecoveryMs,
};

export class PlaybackTimelineScheduler {
  constructor({
    clockSync,
    outputLatencyService = null,
    policy = {},
    nowProvider = null,
  } = {}) {
    if (!clockSync) {
      throw new Error('PlaybackTimelineScheduler requires a ClockSyncService.');
    }
    this.clockSync = clockSync;
    this.outputLatencyService = outputLatencyService;
    this.policy = { ...DEFAULT_TIMELINE_POLICY, ...policy };
    this.customNowProvider = nowProvider;
    this.pendingTimer = null;
    this.lastLeadTimeMs = 0;
  }

  getNowMs() {
    if (this.customNowProvider) return this.customNowProvider();
    return this.clockSync.getLocalMonotonicMs();
  }

  /**
   * Adaptive Host future acoustic target timestamp:
   *   lead = clamp(maxP95Rtt * 4 + maxAudioStartLatency + 300, 800, 1500)
   */
  planHostStart({
    maxPeerP95RttMs = this.clockSync.getP95RttMs?.() ?? this.clockSync.getRttMs(),
    maxAudioStartLatencyMs = this.outputLatencyService?.getTotalOutputLatencyMs?.() || 35,
  } = {}) {
    const p95Rtt = Math.max(2, Number(maxPeerP95RttMs) || Number(this.clockSync.getRttMs()) || 12);
    const maxAudioLat = Math.max(15, Number(maxAudioStartLatencyMs) || 35);
    const rawLead = Math.round(
      p95Rtt * this.policy.leadRttP95Multiplier + maxAudioLat + this.policy.leadSafetyMarginMs
    );
    const leadTimeMs = Math.min(this.policy.maxLeadMs, Math.max(this.policy.minLeadMs, rawLead));
    this.lastLeadTimeMs = leadTimeMs;
    const targetHostStartEpochMs = this.getNowMs() + leadTimeMs;
    return {
      targetHostStartEpochMs,
      startAtHostMs: targetHostStartEpochMs,
      leadTimeMs,
    };
  }

  /**
   * Computes exact local stream start timestamp:
   *   localStartTime = hostStartTime - clockOffset - outputLatency
   */
  resolveExecutionPlan({
    targetHostStartEpochMs,
    anchorPositionMs = 0,
    nowLocalMs = this.getNowMs(),
    outputLatencyMs = null,
    bufferingAllowanceMs = 0,
  }) {
    const resolvedLatencyMs = Number.isFinite(Number(outputLatencyMs))
      ? Number(outputLatencyMs)
      : Number(this.outputLatencyService?.getTotalOutputLatencyMs?.() || 0);

    if (!Number.isFinite(Number(targetHostStartEpochMs))) {
      return {
        mode: 'IMMEDIATE',
        targetLocalStartEpochMs: nowLocalMs,
        startAtLocalMs: nowLocalMs,
        waitMs: 0,
        startPositionSec: Math.max(0, anchorPositionMs / 1000),
        lateByMs: 0,
        outputLatencyMs: resolvedLatencyMs,
      };
    }

    const offsetAtNowMs = this.clockSync.getOffsetMs(nowLocalMs);
    const targetLocalStartEpochMs =
      Number(targetHostStartEpochMs) - offsetAtNowMs - resolvedLatencyMs;
    const remainingMs = targetLocalStartEpochMs - nowLocalMs;

    if (remainingMs >= this.policy.minArmLeadMs) {
      const waitMs = Math.max(0, Math.round(remainingMs - this.policy.decoderWarmOffsetMs));
      return {
        mode: 'SCHEDULED',
        targetLocalStartEpochMs,
        startAtLocalMs: targetLocalStartEpochMs,
        waitMs,
        startPositionSec: Math.max(0, anchorPositionMs / 1000),
        lateByMs: 0,
        outputLatencyMs: resolvedLatencyMs,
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
        outputLatencyMs: resolvedLatencyMs,
      };
    }

    const oneWayRttMs = Math.min(60, Math.round((this.clockSync.getRttMs() || 10) / 2));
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
      outputLatencyMs: resolvedLatencyMs,
    };
  }

  scheduleCallback(waitMs, fn) {
    this.cancelScheduled();
    const delay = Math.max(0, Number(waitMs) || 0);
    if (delay <= 8) {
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
