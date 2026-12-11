import { SYNC_CONFIG } from '../config/syncConfig.js';

/**
 * Master Clock Synchronization Service over Hotspot LAN.
 * Uses native CLOCK_MONOTONIC binary UDP exchanges when available (TCP/monotonic fallback otherwise),
 * lowest-25% RTT selection, and an alpha-beta Kalman-style filter estimating both
 * clock offset (ms) and crystal skew rate (ppm).
 */

export const DEFAULT_CLOCK_SYNC_POLICY = {
  maxWindowSamples: SYNC_CONFIG.clockWindowMaxSamples,
  burstSampleCount: SYNC_CONFIG.clockSyncBurstCount,
  burstIntervalMs: SYNC_CONFIG.clockSyncBurstIntervalMs,
  periodicIntervalMs: SYNC_CONFIG.clockSyncRefreshMs,
  minRttFraction: SYNC_CONFIG.minRttFraction,
  maxRttMultiplier: SYNC_CONFIG.clockMaxRttMultiplier || 2.0,
  confidenceStdDevMaxMs: SYNC_CONFIG.clockConfidenceStdDevMaxMs || 2.0,
  minConfidenceSamples: SYNC_CONFIG.clockMinConfidenceSamples || 6,
  offsetFilterAlpha: SYNC_CONFIG.clockOffsetEmaAlpha,
  skewFilterAlpha: SYNC_CONFIG.clockSkewEmaAlpha,
  maxSkewPpm: SYNC_CONFIG.maxSkewPpm,
  udpPort: SYNC_CONFIG.clockSyncUdpPort,
};

function computePercentile(sortedAsc, p) {
  if (!sortedAsc.length) return 0;
  const idx = Math.min(sortedAsc.length - 1, Math.max(0, Math.floor((sortedAsc.length - 1) * p)));
  return sortedAsc[idx];
}

export class ClockSyncService {
  constructor({ policy = {}, nowProvider = null } = {}) {
    this.policy = { ...DEFAULT_CLOCK_SYNC_POLICY, ...policy };
    this.customNowProvider = nowProvider;
    this.periodicTimer = null;
    this.burstTimers = [];
    this.monoAnchorNativeMs = 0;
    this.monoAnchorPerfMs = 0;
    this.hasNativeAnchor = false;
    this.reset();
  }

  /**
   * Aligns local high-resolution perf clock to native Android CLOCK_MONOTONIC timestamps.
   */
  anchorNativeMonotonicMs(nativeMonoMs) {
    const val = Number(nativeMonoMs);
    if (!Number.isFinite(val) || val <= 0) return;
    const perfNow =
      typeof globalThis.performance?.now === 'function' ? globalThis.performance.now() : Date.now();
    this.monoAnchorNativeMs = val;
    this.monoAnchorPerfMs = perfNow;
    this.hasNativeAnchor = true;
  }

  getLocalMonotonicMs() {
    if (this.customNowProvider) {
      return this.customNowProvider();
    }
    const perfNow =
      typeof globalThis.performance?.now === 'function' ? globalThis.performance.now() : Date.now();
    if (this.hasNativeAnchor) {
      return this.monoAnchorNativeMs + (perfNow - this.monoAnchorPerfMs);
    }
    return perfNow;
  }

  /**
   * Records one round-trip exchange using native CLOCK_MONOTONIC ms:
   *   t0 = client send, t1 = host recv, t2 = host send, t3 = client recv
   *   offset (theta) = ((t1 - t0) + (t2 - t3)) / 2
   *   delay (delta)  = (t3 - t0) - (t2 - t1)
   */
  recordSample(
    t0ClientSent,
    t1HostRecv,
    t2HostSent,
    t3ClientRecv = this.getLocalMonotonicMs(),
    { transportType = 'UDP_NATIVE' } = {}
  ) {
    const t0 = Number(t0ClientSent) || 0;
    const t1 = Number(t1HostRecv) || 0;
    const t2 = Number(t2HostSent) || t1;
    const t3 = Number(t3ClientRecv) || this.getLocalMonotonicMs();

    this.transportType = transportType;

    // Synchronize local monotonic anchor directly from native t3 if running in native UDP mode
    if (!this.customNowProvider && transportType === 'UDP_NATIVE' && t3 > 0) {
      this.anchorNativeMonotonicMs(t3);
    }

    const rtt = Math.max(0, (t3 - t0) - Math.max(0, t2 - t1));
    const rawOffset = ((t1 - t0) + (t2 - t3)) / 2;
    const sampleLocalMidMs = (t0 + t3) / 2;
    this.sampleCount += 1;

    if (rtt < this.bestRttMs) {
      this.bestRttMs = rtt;
    }

    const windowBestBefore =
      this.samples.length > 0
        ? this.samples.reduce((m, s) => Math.min(m, s.rtt), Number.MAX_SAFE_INTEGER)
        : rtt;
    const spikeThreshold =
      this.acceptedSampleCount >= 3 && windowBestBefore > 0
        ? windowBestBefore * (this.policy.maxRttMultiplier || 2.0)
        : Number.MAX_SAFE_INTEGER;
    const isExtremeSpike = this.samples.length >= 2 && rtt > spikeThreshold;

    // Keep sliding window clean: do not let extreme (>2x bestRtt) spikes evict clean baseline pings,
    // and compress dense initial-burst (>1.5s old) samples so ongoing refreshes keep sliding cleanly.
    if (!isExtremeSpike || this.samples.length < 4) {
      this.samples.push({ rtt, offset: rawOffset, tLocal: sampleLocalMidMs });
      if (this.samples.length > 16) {
        const denseIdx = this.samples.findIndex(
          (s, i) =>
            i + 1 < this.samples.length &&
            sampleLocalMidMs - s.tLocal > 5000 &&
            Math.abs(this.samples[i + 1].tLocal - s.tLocal) < 120
        );
        if (denseIdx >= 0) {
          this.samples.splice(denseIdx, 1);
        }
      }
      if (this.samples.length > this.policy.maxWindowSamples) {
        this.samples.shift();
      }
    }

    const rttsAsc = this.samples.map((s) => s.rtt).sort((a, b) => a - b);
    this.medianRttMs = computePercentile(rttsAsc, 0.5);
    this.p75RttMs = computePercentile(rttsAsc, 0.75);
    this.p95RttMs = computePercentile(rttsAsc, 0.95);

    // Min-RTT selection: take the lowest-RTT 25% of clean samples (at least 2 samples once >= 2)
    const minK = Math.max(
      Math.min(this.samples.length, 2),
      Math.ceil(this.samples.length * this.policy.minRttFraction)
    );
    const lowestSamples = [...this.samples]
      .sort((a, b) => a.rtt - b.rtt)
      .slice(0, minK);
    const cutoffRtt = lowestSamples[lowestSamples.length - 1]?.rtt ?? rtt;
    const isSelectedClean =
      !isExtremeSpike && (this.samples.length <= 2 || rtt <= cutoffRtt + 0.5);

    if (isSelectedClean) {
      this.acceptedSampleCount += 1;
    } else {
      this.rejectedOutlierCount += 1;
    }

    const alignedCleanOffsets = lowestSamples.map(
      (s) => s.offset + (this.skewPpm * 1e-6) * (sampleLocalMidMs - s.tLocal)
    );
    const cleanRttMean =
      lowestSamples.reduce((sum, s) => sum + s.rtt, 0) / lowestSamples.length;
    const lowestRttMedianOffset = computePercentile(
      [...alignedCleanOffsets].sort((a, b) => a - b),
      0.5
    );
    const cleanMeanOffset =
      alignedCleanOffsets.reduce((sum, v) => sum + v, 0) / alignedCleanOffsets.length;
    const variance =
      alignedCleanOffsets.reduce((sum, v) => sum + (v - cleanMeanOffset) * (v - cleanMeanOffset), 0) /
      Math.max(1, alignedCleanOffsets.length);
    this.offsetStdDevMs = Math.round(Math.sqrt(Math.max(0, variance)) * 100) / 100;
    const sampleProgress = Math.min(
      1,
      this.acceptedSampleCount / Math.max(1, this.policy.minConfidenceSamples || 6)
    );
    const spreadPenalty = Math.max(
      0,
      1 - this.offsetStdDevMs / Math.max(0.5, (this.policy.confidenceStdDevMaxMs || 2.0) * 2.5)
    );
    this.confidence =
      Math.round(sampleProgress * (0.4 + 0.6 * spreadPenalty) * 100) / 100;

    if (this.sampleCount === 1) {
      this.clockOffsetMs = rawOffset;
      this.lastFilterLocalMs = sampleLocalMidMs;
      this.rttMs = Math.round(cleanRttMean * 10) / 10;
    } else if (isSelectedClean || sampleLocalMidMs - this.lastFilterLocalMs >= 3000) {
      const dtMs = Math.max(0, sampleLocalMidMs - this.lastFilterLocalMs);
      const predictedOffset =
        this.clockOffsetMs + (this.skewPpm * 1e-6) * dtMs;
      const innovation = lowestRttMedianOffset - predictedOffset;

      const alpha = this.acceptedSampleCount <= 8 ? 0.5 : this.policy.offsetFilterAlpha;
      this.clockOffsetMs = predictedOffset + alpha * innovation;
      this.lastFilterLocalMs = sampleLocalMidMs;

      // Only run linear-regression skew estimation over lowest-RTT clean samples spanning >= 22 s
      // so short-window jitter spikes never inject bogus negative/positive slopes.
      const timeSorted = [...lowestSamples].sort((a, b) => a.tLocal - b.tLocal);
      const spanMs =
        timeSorted.length >= 6
          ? timeSorted[timeSorted.length - 1].tLocal - timeSorted[0].tLocal
          : 0;
      if (spanMs >= 22000) {
        const slopePpm = this.estimateWindowSlopePpm(timeSorted);
        if (slopePpm !== null) {
          const beta = Math.min(0.28, this.policy.skewFilterAlpha || 0.25);
          this.skewPpm = Math.max(
            -this.policy.maxSkewPpm,
            Math.min(this.policy.maxSkewPpm, this.skewPpm * (1 - beta) + slopePpm * beta)
          );
        }
      }

      this.rttMs = Math.round((this.rttMs * 0.65 + cleanRttMean * 0.35) * 10) / 10;
    }

    return {
      sampleRttMs: Math.round(rtt * 10) / 10,
      rttMs: this.rttMs,
      medianRttMs: Math.round(this.medianRttMs * 10) / 10,
      p75RttMs: Math.round(this.p75RttMs * 10) / 10,
      p95RttMs: Math.round(this.p95RttMs * 10) / 10,
      bestRttMs: this.bestRttMs === Number.MAX_SAFE_INTEGER ? 0 : Math.round(this.bestRttMs * 10) / 10,
      clockOffsetMs: Math.round(this.clockOffsetMs * 10) / 10,
      offsetNs: Math.round(this.clockOffsetMs * 1e6),
      offsetStdDevMs: this.offsetStdDevMs,
      confidence: this.confidence,
      skewPpm: Math.round(this.skewPpm * 10) / 10,
      rawOffsetMs: Math.round(rawOffset * 10) / 10,
      isOutlier: !isSelectedClean,
      transportType: this.transportType,
      sampleCount: this.sampleCount,
      acceptedSampleCount: this.acceptedSampleCount,
      rejectedOutlierCount: this.rejectedOutlierCount,
    };
  }

  estimateWindowSlopePpm(sortedCleanSamples) {
    const n = sortedCleanSamples.length;
    if (n < 3) return null;
    const t0 = sortedCleanSamples[0].tLocal;
    let sumX = 0;
    let sumY = 0;
    for (const s of sortedCleanSamples) {
      sumX += s.tLocal - t0;
      sumY += s.offset;
    }
    const meanX = sumX / n;
    const meanY = sumY / n;
    let num = 0;
    let den = 0;
    for (const s of sortedCleanSamples) {
      const dx = s.tLocal - t0 - meanX;
      const dy = s.offset - meanY;
      num += dx * dy;
      den += dx * dx;
    }
    if (den < 1000) return null;
    const ppm = (num / den) * 1e6;
    if (!Number.isFinite(ppm)) return null;
    return Math.max(-this.policy.maxSkewPpm, Math.min(this.policy.maxSkewPpm, ppm));
  }

  startSyncLoop(sendPingFn) {
    this.stopSyncLoop();
    if (typeof sendPingFn !== 'function') return;

    this.burstSeq = 0;
    for (let i = 0; i < this.policy.burstSampleCount; i += 1) {
      const t = setTimeout(() => {
        this.burstSeq += 1;
        sendPingFn(this.getLocalMonotonicMs(), this.burstSeq);
      }, i * this.policy.burstIntervalMs);
      this.burstTimers.push(t);
    }

    this.periodicTimer = setInterval(() => {
      this.burstSeq += 1;
      sendPingFn(this.getLocalMonotonicMs(), this.burstSeq);
    }, this.policy.periodicIntervalMs);
  }

  stopSyncLoop() {
    for (const t of this.burstTimers) {
      clearTimeout(t);
    }
    this.burstTimers = [];
    if (this.periodicTimer) {
      clearInterval(this.periodicTimer);
      this.periodicTimer = null;
    }
  }

  hasConverged() {
    return this.sampleCount > 0;
  }

  hasConfidence() {
    return (
      this.acceptedSampleCount >= (this.policy.minConfidenceSamples || 6) &&
      this.offsetStdDevMs <= (this.policy.confidenceStdDevMaxMs || 2.0)
    );
  }

  getOffsetNs(atLocalMs = this.getLocalMonotonicMs()) {
    return Math.round(this.getOffsetMs(atLocalMs) * 1e6);
  }

  getOffsetMs(atLocalMs = this.getLocalMonotonicMs()) {
    if (this.sampleCount === 0) return 0;
    const dtMs = atLocalMs - this.lastFilterLocalMs;
    return this.clockOffsetMs + (this.skewPpm * 1e-6) * dtMs;
  }

  getRttMs() {
    return this.rttMs;
  }

  getP95RttMs() {
    return this.p95RttMs || this.rttMs;
  }

  getSkewPpm() {
    return Math.round(this.skewPpm * 10) / 10;
  }

  getHostNowMs(localNowMs = this.getLocalMonotonicMs()) {
    return localNowMs + this.getOffsetMs(localNowMs);
  }

  hostToLocalEpochMs(hostEpochMs, refLocalNowMs = this.getLocalMonotonicMs()) {
    return Number(hostEpochMs) - this.getOffsetMs(refLocalNowMs);
  }

  localToHostEpochMs(localEpochMs) {
    return Number(localEpochMs) + this.getOffsetMs(localEpochMs);
  }

  getStats() {
    return {
      clockOffsetMs: Math.round(this.clockOffsetMs * 10) / 10,
      offsetNs: Math.round(this.clockOffsetMs * 1e6),
      offsetStdDevMs: this.offsetStdDevMs,
      confidence: this.confidence,
      skewPpm: Math.round(this.skewPpm * 10) / 10,
      rttMs: Math.round(this.rttMs * 10) / 10,
      medianRttMs: Math.round(this.medianRttMs * 10) / 10,
      p75RttMs: Math.round(this.p75RttMs * 10) / 10,
      p95RttMs: Math.round(this.p95RttMs * 10) / 10,
      bestRttMs:
        this.bestRttMs === Number.MAX_SAFE_INTEGER ? 0 : Math.round(this.bestRttMs * 10) / 10,
      transportType: this.transportType,
      sampleCount: this.sampleCount,
      acceptedSampleCount: this.acceptedSampleCount,
      rejectedOutlierCount: this.rejectedOutlierCount,
    };
  }

  reset() {
    this.stopSyncLoop();
    this.clockOffsetMs = 0;
    this.offsetStdDevMs = 999;
    this.confidence = 0;
    this.skewPpm = 0;
    this.lastFilterLocalMs = 0;
    this.rttMs = 0;
    this.medianRttMs = 0;
    this.p75RttMs = 0;
    this.p95RttMs = 0;
    this.bestRttMs = Number.MAX_SAFE_INTEGER;
    this.sampleCount = 0;
    this.acceptedSampleCount = 0;
    this.rejectedOutlierCount = 0;
    this.samples = [];
    this.burstSeq = 0;
    this.transportType = 'IDLE';
  }
}
