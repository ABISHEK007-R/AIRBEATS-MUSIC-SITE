import { AppState, NativeModules, Platform } from 'react-native';

const { AirBeatsNative } = NativeModules;

/**
 * OCP-compliant adaptive network health & bandwidth monitor.
 * Detects offline state and slow (kbps) links using Android ConnectivityManager + request telemetry,
 * without requiring unlinked native dependencies.
 */
class NetworkHealthService {
  constructor() {
    this.isOffline = false;
    this.isSlowConnection = false;
    this.isMetered = false;
    this.downstreamKbps = 0;
    this.recentLatenciesMs = [];
    this.consecutiveNetworkFailures = 0;
    this.activeRemotePlayCount = 0;
    this.listeners = new Set();
    this.lastProbeAt = 0;
    this.started = false;
  }

  start() {
    if (this.started) return;
    this.started = true;
    this.refreshConnectivity().catch(() => {});
    AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        this.refreshConnectivity({ force: true }).catch(() => {});
      }
    });
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  notify() {
    const snap = this.getSnapshot();
    for (const cb of this.listeners) {
      try {
        cb(snap);
      } catch {
        // Ignore subscriber error
      }
    }
  }

  getSnapshot() {
    return {
      isOffline: this.isOffline,
      isSlowConnection: this.isSlowConnection,
      isMetered: this.isMetered,
      downstreamKbps: this.downstreamKbps,
    };
  }

  async refreshConnectivity({ force = false } = {}) {
    const now = Date.now();
    if (!force && now - this.lastProbeAt < 3500) {
      return this.getSnapshot();
    }
    this.lastProbeAt = now;

    if (Platform.OS === 'android' && AirBeatsNative?.getNetworkSyncState) {
      try {
        const net = await AirBeatsNative.getNetworkSyncState();
        const prevOffline = this.isOffline;
        const prevSlow = this.isSlowConnection;

        const hasNet = typeof net?.internetConnected === 'boolean' ? net.internetConnected : true;
        this.isOffline = !hasNet;
        this.isMetered = Boolean(net?.isMetered);
        this.downstreamKbps = Number(net?.downstreamBandwidthKbps) || 0;

        const slowByCaps =
          hasNet &&
          this.downstreamKbps > 0 &&
          this.downstreamKbps < 450;
        const slowByLatency = this.getMedianLatencyMs() > 1400;
        this.isSlowConnection = Boolean(hasNet && (slowByCaps || slowByLatency));

        if (prevOffline !== this.isOffline || prevSlow !== this.isSlowConnection) {
          this.notify();
        }
        return this.getSnapshot();
      } catch {
        // Fallback to HTTP sample tracking
      }
    }

    return this.getSnapshot();
  }

  getMedianLatencyMs() {
    if (this.recentLatenciesMs.length === 0) return 0;
    const sorted = [...this.recentLatenciesMs].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  }

  recordRequestOutcome({ ok, latencyMs = 0, networkError = false }) {
    const prevOffline = this.isOffline;
    const prevSlow = this.isSlowConnection;

    if (ok) {
      this.consecutiveNetworkFailures = 0;
      this.isOffline = false;
      if (latencyMs > 0) {
        this.recentLatenciesMs.push(latencyMs);
        if (this.recentLatenciesMs.length > 10) {
          this.recentLatenciesMs.shift();
        }
      }
      const med = this.getMedianLatencyMs();
      this.isSlowConnection =
        (this.downstreamKbps > 0 && this.downstreamKbps < 450) || med > 1400;
    } else if (networkError) {
      this.consecutiveNetworkFailures += 1;
      if (this.consecutiveNetworkFailures >= 2) {
        this.refreshConnectivity({ force: true }).catch(() => {});
        this.isOffline = true;
      }
    }

    if (prevOffline !== this.isOffline || prevSlow !== this.isSlowConnection) {
      this.notify();
    }
  }

  recordTransferSpeed(bytes, elapsedMs) {
    if (!bytes || elapsedMs <= 200) return;
    const kbps = Math.round(((bytes * 8) / 1000) / (elapsedMs / 1000));
    if (kbps <= 0) return;
    const prevSlow = this.isSlowConnection;
    this.downstreamKbps = this.downstreamKbps > 0
      ? Math.round(this.downstreamKbps * 0.6 + kbps * 0.4)
      : kbps;
    this.isSlowConnection = this.downstreamKbps < 350 || this.getMedianLatencyMs() > 1400;
    if (prevSlow !== this.isSlowConnection) {
      this.notify();
    }
  }

  setRemotePlaybackActive(active) {
    this.activeRemotePlayCount = Math.max(0, this.activeRemotePlayCount + (active ? 1 : -1));
  }

  getHttpTimeoutMs(baseMs = 5500) {
    if (this.isSlowConnection) return Math.min(12000, Math.round(baseMs * 1.75));
    return baseMs;
  }

  getCatalogConcurrency() {
    if (this.isSlowConnection) return 1;
    return 2;
  }

  getDownloadConcurrency() {
    if (this.isSlowConnection || this.isMetered || this.activeRemotePlayCount > 0) {
      return 1;
    }
    return 2;
  }

  shouldPrefetchRemoteAudio() {
    return !this.isOffline && !this.isSlowConnection && !this.isMetered;
  }

  useCompactArtwork() {
    return this.isSlowConnection || this.isMetered;
  }
}

export const networkHealthService = new NetworkHealthService();
