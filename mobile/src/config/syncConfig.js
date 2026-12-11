/**
 * Centralized synchronization engine configuration (single source of truth).
 * Every threshold, clock-sync transport constant, latency calibration bound,
 * cache verification policy, and adaptive scheduler parameter is defined here.
 */

export const SYNC_CONFIG = {
  // Feature flags & audio engine selection
  preferNativeAudioEngine: true,      // Use Android C++ Oboe/AAudio PCM engine for <5 ms scheduled starts
  fallbackToExpoAv: true,           // Fallback cleanly to Expo AV when Oboe/native decode is unavailable

  // Pre-caching, SHA-256 verification & reconnect policy
  progressiveDownloadEnabled: false,  // False: transfer full track + verify SHA-256 + decode PCM before READY_TO_SYNC
  syncStartThresholdPct: 100,         // 100%: require complete verified track prior to PCM decode & scheduled start
  requireSha256Verification: true,    // Enforce SHA-256 track checksum validation between Host and Listeners
  barrierSoftTimeoutMs: 4500,         // Max Host wait for slow peers before starting ready devices (slow peers seek-join live)
  lateCatchUpExpoLeadMs: 120,         // Async seek + pre-arm lead (ms) used only by fallback Expo AV path
  reconnectMaxAttempts: 4,            // Automatic LAN reconnect attempts during transient Wi-Fi dropouts

  // DriftController closed-loop thresholds (target steady-state |drift| < 5 ms, hard limit 10 ms)
  deadbandMs: 8,                      // Enter closed-loop PI trim once |filteredDrift| exceeds 8 ms
  hysteresisStopMs: 4,                // Exit PI trim and restore 1.000x once |filteredDrift| settles <= 4 ms
  hardSeekThresholdMs: 40,            // Hard seek when |filteredDrift| > 40 ms or after buffering/pause/foreground recovery
  minTrimRate: 0.995,                 // -0.5% playback rate floor (~ -8.6 cents, pitch-imperceptible)
  maxTrimRate: 1.005,                 // +0.5% playback rate ceiling (~ +8.6 cents)
  piProportionalGain: 0.00032,        // Proportional trim gain per ms of filtered drift
  piIntegralGain: 0.000045,           // Integral trim gain cancelling persistent clock/oscillator skew
  rateSlewPerStepMax: 0.0018,         // Max rate delta per evaluation cycle to avoid pitch flutter/oscillation
  driftMedianWindowSize: 5,           // Median filter window length over raw position readings
  driftEmaAlpha: 0.6,                 // Secondary EMA smoothing weight applied after median filter
  driftEvalIntervalMs: 250,           // Continuous drift evaluation cadence per device (within 250-500 ms target)
  seekCooldownMs: 600,                // Minimum gap between consecutive hard seeks to prevent seek thrashing

  // OutputLatencyService defaults & manual per-device calibration range
  defaultSpeakerLatencyMs: 32,        // Conservative Android speaker pipeline baseline before Oboe getTimestamp()
  defaultWiredLatencyMs: 20,          // Wired headphone hardware pipeline baseline (ms)
  defaultBluetoothLatencyMs: 145,     // Unmeasurable A2DP Bluetooth pipeline baseline; refined via manual offset
  manualOffsetMinMs: -300,            // Lower bound of persisted manual calibration slider (ms)
  manualOffsetMaxMs: 300,             // Upper bound of persisted manual calibration slider (ms)
  manualOffsetStepMs: 1,              // Granularity of manual calibration slider adjustments (1 ms step)

  // Native UDP binary ClockSyncService parameters (CLOCK_MONOTONIC / System.nanoTime)
  clockSyncUdpPort: 47833,            // Dedicated native binary UDP socket port for (t0, t1, t2, t3) exchanges
  clockSyncBurstCount: 32,            // Initial rapid clock-sync burst count (>= 30 samples)
  clockSyncBurstIntervalMs: 30,       // Burst sample interval (20-40 ms range)
  clockSyncRefreshMs: 1500,           // Continuous background clock refresh period (1-2 s)
  clockWindowMaxSamples: 48,          // Sliding history window of clock samples
  minRttFraction: 0.25,               // Keep lowest-RTT 25% of clean samples (20-30% target band)
  clockMaxRttMultiplier: 2.0,         // Reject asymmetric spikes where sample RTT > 2x best observed RTT
  clockConfidenceStdDevMaxMs: 2.0,    // Required offset standard deviation (ms) for scheduling confidence gate
  clockMinConfidenceSamples: 6,       // Minimum clean samples required before clock confidence unlocks scheduling
  clockConfidenceGateMaxWaitMs: 1200, // Upper wait cap before proceeding on noisy Wi-Fi networks
  clockOffsetEmaAlpha: 0.34,          // Alpha gain for smoothed clock offset prediction
  clockSkewEmaAlpha: 0.42,            // Beta gain for linear-regression crystal skew estimation (ppm)
  maxSkewPpm: 500,                    // Physical clock drift sanity clamp (+/-500 ppm)

  // Adaptive Host PlaybackScheduler lead & control scheduling
  leadRttP95Multiplier: 4,            // Scale Host start lead by 4 * max(peer P95 RTT)
  leadSafetyMarginMs: 300,            // Safety buffer added on top of RTT + hardware audio arming latency
  leadMinMs: 800,                     // Minimum Host scheduled start lead time (ms)
  leadMaxMs: 1500,                    // Maximum Host scheduled start lead time (ms)
  controlScheduleLeadMs: 260,         // Future scheduled Host lead for pause, resume, and seek commands (ms)
  decoderWarmOffsetMs: 4,             // Native pre-warmed Oboe wakeup alignment cushion (ms)
  minArmLeadMs: 15,                   // Below this remaining lead, transition immediately to live catch-up seek
  maxLateRecoveryMs: 180000,          // Upper bound on late-join catch-up seek delta (3 min)

  // Heartbeat & Telemetry HUD logging bounds
  heartbeatIntervalMs: 250,           // Host position heartbeat cadence driving synced drift evaluation (250 ms)
  telemetryLogMaxRows: 1500,          // Rolling in-memory CSV/JSON telemetry sample limit per session
};
