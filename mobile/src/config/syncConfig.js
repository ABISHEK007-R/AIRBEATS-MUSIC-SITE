/**
 * Centralized synchronization engine configuration.
 * All controller thresholds, clock-sync transport settings, latency defaults,
 * and adaptive timeline lead parameters live in this single source of truth.
 */

export const SYNC_CONFIG = {
  // Feature flags & engine selection
  preferNativeAudioEngine: true,
  fallbackToExpoAv: true,

  // Progressive 30% start + 70% background cache completion & keep-alive
  syncStartThresholdPct: 30,
  progressiveDownloadEnabled: true,
  barrierSoftTimeoutMs: 2200,  // Start Host + ready peers after 2.2s if slower peers still cache
  lateCatchUpExpoLeadMs: 120,  // Pre-seek window for Expo AV late-join alignment
  reconnectMaxAttempts: 4,

  // DriftController closed-loop thresholds
  deadbandMs: 8,               // Hold 1.0x when filtered |drift| <= 8 ms
  hysteresisStopMs: 4,         // Stop trimming once filtered |drift| settles <= 4 ms
  hardSeekThresholdMs: 50,     // Hard seek when filtered |drift| > 50 ms or after recovery
  minTrimRate: 0.995,          // -0.5% playback rate floor (~ -8.6 cents)
  maxTrimRate: 1.005,          // +0.5% playback rate ceiling (~ +8.6 cents)
  piProportionalGain: 0.00022, // Proportional correction per ms of drift
  piIntegralGain: 0.000035,    // Integral correction eliminating persistent skew
  rateSlewPerStepMax: 0.0012,  // Max playback-rate delta per update step (anti-oscillation)
  driftMedianWindowSize: 5,    // Median filter length over raw position drift samples
  driftEmaAlpha: 0.6,          // Secondary smoothing factor over median-filtered drift
  seekCooldownMs: 600,

  // Output latency estimation & manual calibration bounds
  defaultSpeakerLatencyMs: 32,
  defaultWiredLatencyMs: 20,
  defaultBluetoothLatencyMs: 145,
  manualOffsetMinMs: -150,
  manualOffsetMaxMs: 250,

  // Native UDP binary clock-sync transport
  clockSyncUdpPort: 47833,
  clockSyncBurstCount: 24,     // Initial rapid burst (>= 20 exchanges)
  clockSyncBurstIntervalMs: 30,// 20-50 ms spacing during initial burst
  clockSyncRefreshMs: 2500,    // Background refresh every 2-4 s
  clockWindowMaxSamples: 40,   // Sliding window of (t0, t1, t2, t3) samples
  minRttFraction: 0.25,        // Use lowest-RTT 25% of samples (within 20-30%)
  clockOffsetEmaAlpha: 0.28,   // Kalman/EMA gain for clean offset updates
  clockSkewEmaAlpha: 0.14,     // EMA gain for clock skew (ppm) tracking
  maxSkewPpm: 500,             // Physical crystal skew clamp

  // Adaptive Host start timeline scheduling
  leadRttP95Multiplier: 4,
  leadSafetyMarginMs: 300,
  leadMinMs: 800,
  leadMaxMs: 1500,
  decoderWarmOffsetMs: 4,      // Native Oboe pre-warmed wakeup margin
  minArmLeadMs: 15,
  maxLateRecoveryMs: 180000,

  // Telemetry & diagnostics cadence
  heartbeatIntervalMs: 150,
  telemetryLogMaxRows: 1500,
};
