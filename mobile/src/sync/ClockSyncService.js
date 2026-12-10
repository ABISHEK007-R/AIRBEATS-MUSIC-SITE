/**
 * Master Clock Synchronization Service over Hotspot LAN.
 * Implements NTP-style (t0, t1, t2, t3) round-trip exchanges with percentile RTT
 * outlier filtering and trimmed-mean EMA smoothing.
 */

export const DEFAULT_CLOCK_SYNC_POLICY = {
  maxWindowSamples: 14,
  burstSampleCount: 7,
  burstIntervalMs: 75,
  periodicIntervalMs: 4000,
  outlierMultiplier: 1.35,
  minCleanSamplesFloor: 2,
};

function computePercentile(sortedAsc, p) {
  if (!sortedAsc.length) return 0;
  const idx = Math.min(sortedAsc.length - 1, Math.max(0, Math.floor((sortedAsc.length - 1) * p)));
  return sortedAsc[idx];
}

export class ClockSyncService {
  constructor({ policy = {}, nowProvider = () => Date.now() } = {}) {
    this.policy = { ...DEFAULT_CLOCK_SYNC_POLICY, ...policy };
    this.nowProvider = nowProvider;
    this.periodicTimer = null;
    this.burstTimers = [];
    this.reset();
  }

  /**
   * Computes clock offset (theta) and round-trip delay (delta) from one exchange:
   *   t0 = client send, t1 = host recv, t2 = host send, t3 = client recv
   *   theta = ((t1 - t0) + (t2 - t3)) / 2
   *   delta = (t3 - t0) - (t2 - t1)
   */
  recordSample(t0ClientSent, t1HostRecv, t2HostSent, t3ClientRecv = this.nowProvider()) {
    const t0 = Number(t0ClientSent) || 0;
    const t1 = Number(t1HostRecv) || 0;
    const t2 = Number(t2HostSent) || t1;
    const t3 = Number(t3ClientRecv) || this.nowProvider();

    const rtt = Math.max(0, (t3 - t0) - Math.max(0, t2 - t1));
    const rawOffset = ((t1 - t0) + (t2 - t3)) / 2;
    this.sampleCount += 1;

    if (rtt < this.bestRttMs) {
      this.bestRttMs = rtt;
    }

    this.samples.push({ rtt, offset: rawOffset, ts: t3 });
    if (this.samples.length > this.policy.maxWindowSamples) {
      this.samples.shift();
    }

    const rttsAsc = this.samples.map((s) => s.rtt).sort((a, b) => a - b);
    this.medianRttMs = computePercentile(rttsAsc, 0.5);
    this.p75RttMs = computePercentile(rttsAsc, 0.75);

    let cleanSamples = this.samples;
    let isOutlier = false;
    if (this.samples.length >= 3) {
      const rttCeiling = Math.max(
        this.p75RttMs,
        this.medianRttMs * this.policy.outlierMultiplier,
        this.bestRttMs + 18
      );
      cleanSamples = this.samples
        .filter((s) => s.rtt <= rttCeiling)
        .sort((a, b) => a.rtt - b.rtt);
      if (cleanSamples.length < this.policy.minCleanSamplesFloor) {
        cleanSamples = [...this.samples]
          .sort((a, b) => a.rtt - b.rtt)
          .slice(0, this.policy.minCleanSamplesFloor);
      }
      isOutlier = rtt > rttCeiling;
    }

    if (isOutlier) {
      this.rejectedOutlierCount += 1;
    } else {
      this.acceptedSampleCount += 1;
    }

    const offsetsAsc = cleanSamples.map((s) => s.offset).sort((a, b) => a - b);
    const trimmedOffsets =
      offsetsAsc.length >= 5 ? offsetsAsc.slice(1, offsetsAsc.length - 1) : offsetsAsc;
    const trimmedMeanOffset =
      trimmedOffsets.reduce((sum, val) => sum + val, 0) / trimmedOffsets.length;
    const cleanRttMean =
      cleanSamples.reduce((sum, s) => sum + s.rtt, 0) / cleanSamples.length;

    if (this.sampleCount === 1) {
      this.clockOffsetMs = Math.round(trimmedMeanOffset);
      this.rttMs = Math.round(cleanRttMean);
    } else if (!isOutlier) {
      const alphaOffset = this.sampleCount <= 6 ? 0.6 : 0.35;
      const alphaRtt = this.sampleCount <= 6 ? 0.55 : 0.3;
      this.clockOffsetMs = Math.round(
        this.clockOffsetMs * (1 - alphaOffset) + trimmedMeanOffset * alphaOffset
      );
      this.rttMs = Math.round(this.rttMs * (1 - alphaRtt) + cleanRttMean * alphaRtt);
    } else if (this.rttMs === 0) {
      this.rttMs = Math.round(cleanRttMean);
    }

    return {
      sampleRttMs: Math.round(rtt),
      rttMs: this.rttMs,
      medianRttMs: Math.round(this.medianRttMs),
      p75RttMs: Math.round(this.p75RttMs),
      bestRttMs: this.bestRttMs === Number.MAX_SAFE_INTEGER ? 0 : Math.round(this.bestRttMs),
      clockOffsetMs: this.clockOffsetMs,
      rawOffsetMs: Math.round(rawOffset),
      isOutlier,
      sampleCount: this.sampleCount,
      acceptedSampleCount: this.acceptedSampleCount,
      rejectedOutlierCount: this.rejectedOutlierCount,
    };
  }

  startSyncLoop(sendPingFn) {
    this.stopSyncLoop();
    if (typeof sendPingFn !== 'function') return;

    for (let i = 0; i < this.policy.burstSampleCount; i += 1) {
      const t = setTimeout(() => {
        sendPingFn(this.nowProvider());
      }, i * this.policy.burstIntervalMs);
      this.burstTimers.push(t);
    }

    this.periodicTimer = setInterval(() => {
      sendPingFn(this.nowProvider());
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

  getOffsetMs() {
    return this.clockOffsetMs;
  }

  getRttMs() {
    return this.rttMs;
  }

  getHostNowMs(localNowMs = this.nowProvider()) {
    return localNowMs + this.clockOffsetMs;
  }

  hostToLocalEpochMs(hostEpochMs) {
    return Math.round(Number(hostEpochMs) - this.clockOffsetMs);
  }

  localToHostEpochMs(localEpochMs) {
    return Math.round(Number(localEpochMs) + this.clockOffsetMs);
  }

  getStats() {
    return {
      clockOffsetMs: this.clockOffsetMs,
      rttMs: this.rttMs,
      medianRttMs: Math.round(this.medianRttMs),
      p75RttMs: Math.round(this.p75RttMs),
      bestRttMs: this.bestRttMs === Number.MAX_SAFE_INTEGER ? 0 : Math.round(this.bestRttMs),
      sampleCount: this.sampleCount,
      acceptedSampleCount: this.acceptedSampleCount,
      rejectedOutlierCount: this.rejectedOutlierCount,
    };
  }

  reset() {
    this.stopSyncLoop();
    this.clockOffsetMs = 0;
    this.rttMs = 0;
    this.medianRttMs = 0;
    this.p75RttMs = 0;
    this.bestRttMs = Number.MAX_SAFE_INTEGER;
    this.sampleCount = 0;
    this.acceptedSampleCount = 0;
    this.rejectedOutlierCount = 0;
    this.samples = [];
  }
}
