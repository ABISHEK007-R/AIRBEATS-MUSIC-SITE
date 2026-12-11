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
    this.sessionEpoch = 0;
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
    this.sessionEpoch += 1;
    const targetHostStartEpochMs = this.getNowMs() + leadTimeMs;
    return {
      targetHostStartEpochMs,
      targetHostStartNs: Math.round(targetHostStartEpochMs * 1e6),
      hostStartTimeNs: Math.round(targetHostStartEpochMs * 1e6),
      startAtHostMs: targetHostStartEpochMs,
      leadTimeMs,
      sessionEpoch: this.sessionEpoch,
    };
  }

  /**
   * Future scheduled Host control instant for pause, resume, and seek commands.
   */
  planHostControl({ leadMs = SYNC_CONFIG.controlScheduleLeadMs || 260 } = {}) {
    const safeLead = Math.max(60, Math.min(this.policy.maxLeadMs || 1500, Number(leadMs) || 260));
    const targetHostExecuteEpochMs = this.getNowMs() + safeLead;
    return {
      targetHostExecuteEpochMs,
      targetHostExecuteNs: Math.round(targetHostExecuteEpochMs * 1e6),
      leadTimeMs: safeLead,
      sessionEpoch: Math.max(1, this.sessionEpoch),
    };
  }

  /**
   * Computes exact local stream start timestamp:
   *   localStartTime = hostStartTime - clockOffset - outputLatency
   * Safely handles unconverged clocks (via hostSentEpochMs relative lead)
   * and passed/late start timestamps (immediate elapsed-position catch-up clamped to track bounds).
   */
  resolveExecutionPlan({
    targetHostStartEpochMs,
    hostSentEpochMs = null,
    anchorPositionMs = 0,
    durationMs = 0,
    nowLocalMs = this.getNowMs(),
    outputLatencyMs = null,
    bufferingAllowanceMs = 0,
  }) {
    const resolvedLatencyMs =
      outputLatencyMs !== null &&
      outputLatencyMs !== undefined &&
      outputLatencyMs !== '' &&
      Number.isFinite(Number(outputLatencyMs))
        ? Number(outputLatencyMs)
        : Number(this.outputLatencyService?.getTotalOutputLatencyMs?.() || 0);
    const trackDurMs = Math.max(0, Number(durationMs) || 0);
    const clampPosMs = (rawMs) => {
      const floored = Math.max(0, rawMs);
      if (trackDurMs > 800) {
        return Math.min(floored, Math.max(0, trackDurMs - 500));
      }
      return floored;
    };
    const oneWayRttMs = Math.min(60, Math.round((this.clockSync.getRttMs() || 10) / 2));

    if (
      targetHostStartEpochMs === null ||
      targetHostStartEpochMs === undefined ||
      !Number.isFinite(Number(targetHostStartEpochMs))
    ) {
      const startPosMs = clampPosMs(anchorPositionMs);
      return {
        mode: 'LATE_CATCHUP_SEEK',
        evalLocalMs: nowLocalMs,
        targetLocalStartEpochMs: nowLocalMs,
        startAtLocalMs: nowLocalMs,
        armMonoMs: nowLocalMs + 6,
        waitMs: 0,
        startPositionSec: startPosMs / 1000,
        lateByMs: 0,
        outputLatencyMs: resolvedLatencyMs,
      };
    }

    const converged =
      typeof this.clockSync.hasConverged === 'function'
        ? this.clockSync.hasConverged()
        : (this.clockSync.sampleCount || 0) > 0;
    const clockConfidence =
      typeof this.clockSync.hasConfidence === 'function'
        ? this.clockSync.hasConfidence()
        : converged;

    let targetLocalStartEpochMs;
    if (converged) {
      const offsetAtNowMs = this.clockSync.getOffsetMs(nowLocalMs);
      targetLocalStartEpochMs =
        Number(targetHostStartEpochMs) - offsetAtNowMs - resolvedLatencyMs;
    } else if (
      hostSentEpochMs !== null &&
      hostSentEpochMs !== undefined &&
      Number.isFinite(Number(hostSentEpochMs))
    ) {
      // Clock offset not yet measured: never subtract 0 between mismatched boot clocks.
      // Schedule from the relative lead time remaining on the host packet.
      const hostRelativeLeadMs = Number(targetHostStartEpochMs) - Number(hostSentEpochMs);
      targetLocalStartEpochMs =
        nowLocalMs + hostRelativeLeadMs - oneWayRttMs - resolvedLatencyMs;
    } else {
      const startPosMs = clampPosMs(anchorPositionMs);
      return {
        mode: 'LATE_CATCHUP_SEEK',
        evalLocalMs: nowLocalMs,
        targetLocalStartEpochMs: nowLocalMs,
        startAtLocalMs: nowLocalMs,
        armMonoMs: nowLocalMs + 6,
        waitMs: 0,
        startPositionSec: startPosMs / 1000,
        lateByMs: 0,
        outputLatencyMs: resolvedLatencyMs,
      };
    }

    const remainingMs = targetLocalStartEpochMs - nowLocalMs;
    const maxScheduleHorizonMs = Math.max(15000, (this.policy.maxLeadMs || 1500) * 6);

    // Guard against bogus far-future timestamps (e.g., wall-clock vs monotonic epoch mismatch)
    if (remainingMs > maxScheduleHorizonMs) {
      const startPosMs = clampPosMs(anchorPositionMs);
      return {
        mode: 'LATE_CATCHUP_SEEK',
        evalLocalMs: nowLocalMs,
        targetLocalStartEpochMs: nowLocalMs,
        startAtLocalMs: nowLocalMs,
        armMonoMs: nowLocalMs + 6,
        waitMs: 0,
        startPositionSec: startPosMs / 1000,
        lateByMs: 0,
        outputLatencyMs: resolvedLatencyMs,
      };
    }

    if (remainingMs >= this.policy.minArmLeadMs) {
      const waitMs = Math.max(0, Math.round(remainingMs - this.policy.decoderWarmOffsetMs));
      return {
        mode: 'SCHEDULED',
        evalLocalMs: nowLocalMs,
        targetLocalStartEpochMs,
        startAtLocalMs: targetLocalStartEpochMs,
        armMonoMs: targetLocalStartEpochMs,
        waitMs,
        startPositionSec: clampPosMs(anchorPositionMs) / 1000,
        lateByMs: 0,
        outputLatencyMs: resolvedLatencyMs,
        clockConfidence,
      };
    }

    const lateByMs = Math.max(0, Math.round(nowLocalMs - targetLocalStartEpochMs));
    const boundedLateMs =
      lateByMs > this.policy.maxLateRecoveryMs && trackDurMs === 0 ? 0 : lateByMs;
    const unconvergedTransitMs = converged ? 0 : oneWayRttMs;
    const elapsedPosMs = clampPosMs(
      anchorPositionMs + boundedLateMs + unconvergedTransitMs + bufferingAllowanceMs
    );
    return {
      mode: 'LATE_CATCHUP_SEEK',
      evalLocalMs: nowLocalMs,
      targetLocalStartEpochMs,
      startAtLocalMs: targetLocalStartEpochMs,
      armMonoMs: nowLocalMs + 6,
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
    this.sessionEpoch = 0;
  }
}
