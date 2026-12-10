import { SYNC_CONFIG } from '../config/syncConfig.js';

/**
 * Closed-Loop Drift Controller with Median-5 filtering, 4 ms hysteresis,
 * slew-limited PI rate trim (0.995x..1.005x), output-latency acoustic alignment,
 * and CSV/JSON drift history export.
 */

export const DEFAULT_DRIFT_POLICY = {
  deadbandMs: SYNC_CONFIG.deadbandMs,
  hysteresisStopMs: SYNC_CONFIG.hysteresisStopMs,
  hardSeekThresholdMs: SYNC_CONFIG.hardSeekThresholdMs,
  minTrimRate: SYNC_CONFIG.minTrimRate,
  maxTrimRate: SYNC_CONFIG.maxTrimRate,
  piProportionalGain: SYNC_CONFIG.piProportionalGain,
  piIntegralGain: SYNC_CONFIG.piIntegralGain,
  rateSlewPerStepMax: SYNC_CONFIG.rateSlewPerStepMax,
  driftMedianWindowSize: SYNC_CONFIG.driftMedianWindowSize,
  driftEmaAlpha: SYNC_CONFIG.driftEmaAlpha,
  seekCooldownMs: SYNC_CONFIG.seekCooldownMs,
  telemetryLogMaxRows: SYNC_CONFIG.telemetryLogMaxRows,
};

function computeMedian(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

export class DriftController {
  constructor({
    clockSync,
    outputLatencyService = null,
    policy = {},
    nowProvider = () => Date.now(),
  } = {}) {
    if (!clockSync) {
      throw new Error('DriftController requires a ClockSyncService.');
    }
    this.clockSync = clockSync;
    this.outputLatencyService = outputLatencyService;
    this.policy = { ...DEFAULT_DRIFT_POLICY, ...policy };
    this.nowProvider = nowProvider;
    this.reset();
  }

  /**
   * Evaluates acoustic drift:
   *   actualAudibleMs   = actualWrittenPosMs - outputLatencyMs
   *   expectedAudibleMs = anchorAudiblePosMs + (estimatedHostNowMs - hostEpochMs)
   *   driftMs           = actualAudibleMs - expectedAudibleMs
   */
  evaluate({
    anchorPositionMs,
    hostEpochMs,
    actualPositionMs,
    outputLatencyMs = null,
    isBuffering = false,
    forceHardResync = false,
    nowLocalMs = this.nowProvider(),
  }) {
    const resolvedLatencyMs =
      outputLatencyMs !== null &&
      outputLatencyMs !== undefined &&
      outputLatencyMs !== '' &&
      Number.isFinite(Number(outputLatencyMs))
        ? Number(outputLatencyMs)
        : Number(this.outputLatencyService?.getTotalOutputLatencyMs?.() || 0);

    if (isBuffering) {
      this.lastAction = 'BUFFERING_HOLD';
      this.currentRate = 1.0;
      this.isTrimmingActive = false;
      this.integralErrorMs = 0;
      return {
        action: 'BUFFERING_HOLD',
        shouldSeek: false,
        rateNudge: 1.0,
        targetPositionSec: Math.max(0, actualPositionMs / 1000),
        driftMs: this.lastDriftMs,
        rawDriftMs: this.lastRawDriftMs,
        expectedPosMs: Math.max(0, actualPositionMs - resolvedLatencyMs),
      };
    }

    const elapsedSinceAnchor = Math.max(0, this.clockSync.getHostNowMs(nowLocalMs) - hostEpochMs);
    const expectedAudiblePosMs = Math.max(0, anchorPositionMs + elapsedSinceAnchor);
    const actualAudiblePosMs = Math.max(0, actualPositionMs - resolvedLatencyMs);
    const rawDriftMs = actualAudiblePosMs - expectedAudiblePosMs;

    this.rawDriftWindow.push(rawDriftMs);
    if (this.rawDriftWindow.length > this.policy.driftMedianWindowSize) {
      this.rawDriftWindow.shift();
    }

    const medianDrift = computeMedian(this.rawDriftWindow);
    this.smoothedDriftMs =
      this.rawDriftWindow.length === 1
        ? medianDrift
        : this.smoothedDriftMs * (1 - this.policy.driftEmaAlpha) +
          medianDrift * this.policy.driftEmaAlpha;

    const filteredDriftMs = Math.round(this.smoothedDriftMs * 10) / 10;
    const absFiltered = Math.abs(filteredDriftMs);

    this.lastRawDriftMs = Math.round(rawDriftMs * 10) / 10;
    this.lastDriftMs = Math.round(filteredDriftMs);
    if (absFiltered > this.peakAbsDriftMs) {
      this.peakAbsDriftMs = Math.round(absFiltered);
    }

    const cooldownOk = nowLocalMs - this.lastSeekTs >= this.policy.seekCooldownMs;

    // 1. Hard seek: |filteredDrift| > 50 ms OR explicit recovery (seek using raw sample immediately on recovery)
    const hardCheckAbs = forceHardResync ? Math.abs(rawDriftMs) : absFiltered;
    if ((hardCheckAbs > this.policy.hardSeekThresholdMs || forceHardResync) && cooldownOk) {
      this.lastSeekTs = nowLocalMs;
      this.seekResyncCount += 1;
      this.lastAction = 'SEEK_RESYNC';
      this.isTrimmingActive = false;
      this.integralErrorMs = 0;
      this.currentRate = 1.0;
      this.rawDriftWindow = [0];
      this.smoothedDriftMs = 0;
      this.lastEvalTs = nowLocalMs;

      // Schedule seek target compensating local output latency so heard output lands at expectedAudiblePosMs
      const targetWrittenMs = Math.max(0, expectedAudiblePosMs + resolvedLatencyMs);
      this.appendLogRow({
        tsMs: nowLocalMs,
        outputLatencyMs: resolvedLatencyMs,
        rawDriftMs: this.lastRawDriftMs,
        filteredDriftMs: this.lastDriftMs,
        rate: 1.0,
        action: 'SEEK_RESYNC',
      });

      return {
        action: 'SEEK_RESYNC',
        shouldSeek: true,
        rateNudge: 1.0,
        targetPositionSec: targetWrittenMs / 1000,
        driftMs: this.lastDriftMs,
        rawDriftMs: this.lastRawDriftMs,
        expectedPosMs: expectedAudiblePosMs,
      };
    }

    // 2. Deadband with hysteresis: enter trim above 8 ms, stay trimming until settled inside <= 4 ms
    const insideDeadband = this.isTrimmingActive
      ? absFiltered <= this.policy.hysteresisStopMs
      : absFiltered <= this.policy.deadbandMs;

    if (insideDeadband) {
      this.isTrimmingActive = false;
      this.currentRate = 1.0;
      this.integralErrorMs *= 0.65;
      this.lastAction = 'DEADBAND';
      this.lastEvalTs = nowLocalMs;

      this.appendLogRow({
        tsMs: nowLocalMs,
        outputLatencyMs: resolvedLatencyMs,
        rawDriftMs: this.lastRawDriftMs,
        filteredDriftMs: this.lastDriftMs,
        rate: 1.0,
        action: 'DEADBAND',
      });

      return {
        action: 'DEADBAND',
        shouldSeek: false,
        rateNudge: 1.0,
        targetPositionSec: expectedAudiblePosMs / 1000,
        driftMs: this.lastDriftMs,
        rawDriftMs: this.lastRawDriftMs,
        expectedPosMs: expectedAudiblePosMs,
      };
    }

    // 3. Smoothed PI controller with slew-rate limit inside [0.995x..1.005x]
    this.isTrimmingActive = true;
    const dtSec =
      this.lastEvalTs > 0
        ? Math.min(1.0, Math.max(0.05, (nowLocalMs - this.lastEvalTs) / 1000))
        : 0.15;
    this.lastEvalTs = nowLocalMs;

    const errMs = -filteredDriftMs; // drift > 0 (ahead) -> negative rate trim (< 1.0)
    const maxIntegralDelta =
      (this.policy.maxTrimRate - 1.0) / Math.max(1e-7, this.policy.piIntegralGain);
    this.integralErrorMs = Math.max(
      -maxIntegralDelta,
      Math.min(maxIntegralDelta, this.integralErrorMs + errMs * dtSec)
    );

    const rawOffset =
      this.policy.piProportionalGain * errMs + this.policy.piIntegralGain * this.integralErrorMs;
    const targetRate = Math.min(
      this.policy.maxTrimRate,
      Math.max(this.policy.minTrimRate, 1.0 + rawOffset)
    );

    const delta = Math.max(
      -this.policy.rateSlewPerStepMax,
      Math.min(this.policy.rateSlewPerStepMax, targetRate - this.currentRate)
    );
    const nextRate = Number(
      Math.min(
        this.policy.maxTrimRate,
        Math.max(this.policy.minTrimRate, this.currentRate + delta)
      ).toFixed(5)
    );

    this.currentRate = nextRate;
    this.rateTrimCount += 1;
    this.lastAction = 'RATE_TRIM';

    this.appendLogRow({
      tsMs: nowLocalMs,
      outputLatencyMs: resolvedLatencyMs,
      rawDriftMs: this.lastRawDriftMs,
      filteredDriftMs: this.lastDriftMs,
      rate: nextRate,
      action: 'RATE_TRIM',
    });

    return {
      action: 'RATE_TRIM',
      shouldSeek: false,
      rateNudge: nextRate,
      targetPositionSec: expectedAudiblePosMs / 1000,
      driftMs: this.lastDriftMs,
      rawDriftMs: this.lastRawDriftMs,
      expectedPosMs: expectedAudiblePosMs,
    };
  }

  appendLogRow({ tsMs, outputLatencyMs, rawDriftMs, filteredDriftMs, rate, action }) {
    const clockStats = this.clockSync?.getStats?.() || {};
    this.telemetryRows.push({
      timestampMs: Math.round(tsMs),
      rttMs: Math.round(Number(clockStats.rttMs) || 0),
      clockOffsetMs: Math.round(Number(clockStats.clockOffsetMs) || 0),
      skewPpm: Math.round(Number(clockStats.skewPpm) || 0),
      outputLatencyMs: Math.round(Number(outputLatencyMs) || 0),
      rawDriftMs,
      filteredDriftMs,
      rate,
      action,
    });
    if (this.telemetryRows.length > this.policy.telemetryLogMaxRows) {
      this.telemetryRows.shift();
    }
  }

  exportCsv() {
    const header =
      'timestamp_ms,rtt_ms,clock_offset_ms,skew_ppm,output_latency_ms,raw_drift_ms,filtered_drift_ms,rate,action';
    const lines = this.telemetryRows.map(
      (r) =>
        `${r.timestampMs},${r.rttMs},${r.clockOffsetMs},${r.skewPpm},${r.outputLatencyMs},${r.rawDriftMs},${r.filteredDriftMs},${r.rate},${r.action}`
    );
    return [header, ...lines].join('\n');
  }

  exportJson() {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        policy: this.policy,
        summary: this.getTelemetry(),
        samples: this.telemetryRows,
      },
      null,
      2
    );
  }

  getTelemetry() {
    return {
      lastDriftMs: this.lastDriftMs,
      lastRawDriftMs: this.lastRawDriftMs,
      peakAbsDriftMs: this.peakAbsDriftMs,
      lastDriftAction: this.lastAction,
      seekResyncCount: this.seekResyncCount,
      rateTrimCount: this.rateTrimCount,
      currentRate: this.currentRate,
      isTrimmingActive: this.isTrimmingActive,
      loggedSampleCount: this.telemetryRows.length,
    };
  }

  reset() {
    this.lastSeekTs = 0;
    this.lastEvalTs = 0;
    this.lastDriftMs = 0;
    this.lastRawDriftMs = 0;
    this.smoothedDriftMs = 0;
    this.rawDriftWindow = [];
    this.integralErrorMs = 0;
    this.currentRate = 1.0;
    this.isTrimmingActive = false;
    this.peakAbsDriftMs = 0;
    this.lastAction = 'IDLE';
    this.seekResyncCount = 0;
    this.rateTrimCount = 0;
    this.telemetryRows = [];
  }
}
