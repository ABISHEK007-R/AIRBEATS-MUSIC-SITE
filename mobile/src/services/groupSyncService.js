import * as SecureStore from 'expo-secure-store';
import { AppState, NativeModules, Platform } from 'react-native';

const secureOffsetStorage = {
  getItem: (key) => SecureStore.getItemAsync(String(key).replace(/[^a-zA-Z0-9._-]/g, '_')),
  setItem: (key, val) =>
    SecureStore.setItemAsync(String(key).replace(/[^a-zA-Z0-9._-]/g, '_'), String(val)),
};
import {
  DEVICE_READY_STATES,
  SYNC_PACKET_TYPES,
  SessionSecurityManager,
  SyncBarrierEvaluator,
} from '../core/syncProtocol';
import { SYNC_CONFIG } from '../config/syncConfig';
import {
  ClockSyncService,
  DriftController,
  OutputLatencyService,
  PlaybackTimelineScheduler,
  TrackCacheManager,
} from '../sync';
import { isValidPrivateLanHost, syncTransportRegistry } from '../core/syncTransport';
import './hotspotWifiTransport';
import { mediaSafety } from '../utils/mediaSafety';
import { audioManager } from './audioManager';
import { sessionAudioCache } from './sessionAudioCache';

export class GroupSyncEngine {
  constructor(transportId = 'hotspot-wifi') {
    this.transportId = transportId;
    this.security = new SessionSecurityManager();
    this.clockSync = new ClockSyncService();
    this.outputLatency = new OutputLatencyService({
      nativeBridge: NativeModules?.AirBeatsNative || null,
      storage: secureOffsetStorage,
      platform: Platform?.OS || 'android',
    });
    this.trackCache = new TrackCacheManager({
      cacheBackend: sessionAudioCache,
      mediaValidator: mediaSafety,
    });
    this.timelineScheduler = new PlaybackTimelineScheduler({
      clockSync: this.clockSync,
      outputLatencyService: this.outputLatency,
    });
    this.driftController = new DriftController({
      clockSync: this.clockSync,
      outputLatencyService: this.outputLatency,
    });
    this.barrier = new SyncBarrierEvaluator();
    this.outputLatency.hydrate().catch(() => {});
    this.outputLatency.subscribe(() => {
      this.emitUiSnapshot();
    });
    this.transportSub = null;
    this.heartbeatTimer = null;
    this.barrierTimeoutTimer = null;
    this.uiListener = null;
    this.playerCallbacks = null;
    this.connectedPeers = new Map();
    this.pendingPeers = new Map();
    this.discoveredHosts = new Map();
    this.isScanning = false;
    this.lastActiveTrack = null;
    this.nowPlaying = null;
    this.preselectedNext = null;
    this.localDeviceName = 'This Device';
    this.hostEndpoint = '';
    this.stageSeq = 0;
    this.barrierTriggeredForSeq = 0;
    this.hostReadyCallback = null;
    this.hostCachedLocalUri = null;
    this.sessionRoster = [];
    this.lastRosterBroadcastMs = 0;
    this.clientCachedTracks = new Map();
    this.deferredStartPayload = null;
    this.lastClientProgressTs = 0;
    this.localSyncStatus = {
      deviceId: this.security.localDeviceId,
      name: 'This Device',
      role: 'NONE',
      downloadPct: 0,
      readyState: DEVICE_READY_STATES.IDLE,
      errorMessage: '',
    };
    this.hostAddress = '';
    this.status = 'IDLE'; // IDLE | HOSTING | CONNECTING | CONNECTED
    this.failedPinAttempts = new Map();
    this.lastScheduledLeadMs = 0;
    this.activeSyncRate = 1.0;
    this.wasClientBuffering = false;
    this.clientStartedStageSeq = 0;
    this.isPreparingClientTrack = false;
    this.udpPingsWithoutPong = 0;
    this.lastTelemetryLogTs = 0;
    this.lastTelemetryReportTs = 0;
    this.lastJoinParams = null;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.explicitStopRequested = false;
    this.appStateSub = null;
    this.syncDiagnosticsLogs = [];
  }

  isListenerSyncLocked() {
    return this.status === 'CONNECTED' || this.status === 'RECONNECTING';
  }

  async notifyHostSoloTrackPlaying(track) {
    if (this.status !== 'HOSTING' || !track) return;
    this.stageSeq += 1;
    const leanTrack = this.compactSyncTrack(track);
    this.lastActiveTrack = leanTrack;
    if (String(this.preselectedNext?.track?.id || '') === String(leanTrack.id)) {
      this.preselectedNext = null;
    }
    this.nowPlaying = {
      id: leanTrack.id,
      title: leanTrack.title,
      artistName: leanTrack.artistName,
      albumArtUrl: leanTrack.albumArtUrl || null,
      stateLabel: 'PLAYING',
    };
    this.localSyncStatus = {
      ...this.localSyncStatus,
      role: 'HOST',
      downloadPct: 100,
      readyState: DEVICE_READY_STATES.PLAYING,
      errorMessage: '',
    };
    this.emitUiSnapshot();
  }

  recordDiagnosticLog(tag, message) {
    const entry = {
      ts: Date.now(),
      tag: String(tag || 'SYNC'),
      message: String(message || ''),
    };
    this.syncDiagnosticsLogs = [...this.syncDiagnosticsLogs.slice(-11), entry];
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.info(`[AirBeatsSync][${entry.tag}] ${entry.message}`);
    }
  }

  getTransport() {
    const t = syncTransportRegistry.get(this.transportId) || syncTransportRegistry.get();
    if (!t) {
      throw new Error('No group sync transport registered.');
    }
    return t;
  }

  subscribeUi(listener) {
    this.uiListener = listener;
    this.emitUiSnapshot();
    return () => {
      if (this.uiListener === listener) {
        this.uiListener = null;
      }
    };
  }

  setPlayerAdapter(callbacks) {
    this.playerCallbacks = callbacks;
  }

  getSortedDiscoveredHosts() {
    return Array.from(this.discoveredHosts.values()).sort((a, b) => {
      if (Boolean(a.beaconVerified) !== Boolean(b.beaconVerified)) {
        return a.beaconVerified ? -1 : 1;
      }
      return (b.lastSeenMs || 0) - (a.lastSeenMs || 0);
    });
  }

  buildHostRosterList() {
    const peers = Array.from(this.connectedPeers.values()).map((p) => ({
      deviceId: p.deviceId || p.address,
      name: p.name || 'Listener',
      role: 'CLIENT',
      downloadPct: Math.min(100, Math.max(0, Math.round(Number(p.downloadPct) || 0))),
      readyState: p.readyState || DEVICE_READY_STATES.IDLE,
      rttMs: p.rttMs || 0,
      clockOffsetMs: Number.isFinite(p.clockOffsetMs) ? p.clockOffsetMs : 0,
      outputLatencyMs: Number.isFinite(p.outputLatencyMs) ? p.outputLatencyMs : 0,
      skewPpm: Number.isFinite(p.skewPpm) ? p.skewPpm : 0,
      driftMs: Number.isFinite(p.driftMs) ? p.driftMs : 0,
      lastAction: p.lastAction || 'IDLE',
      engineName: p.engineName || '',
      lanIp: String(p.address || '').split(':')[0],
      cacheKey: p.cacheKey || '',
      bytesWritten: p.bytesWritten || 0,
      expectedBytes: p.expectedBytes || -1,
      chunkPort: p.chunkPort || 47834,
      chunkSource: p.chunkSource || '',
      peerChunksReceived: p.peerChunksReceived || 0,
    }));
    const cacheSnap = this.trackCache.getSnapshot();
    const hostEntry = {
      deviceId: this.security.localDeviceId,
      name: this.localDeviceName || 'Host Phone',
      role: 'HOST',
      downloadPct: this.localSyncStatus.downloadPct,
      readyState: this.localSyncStatus.readyState,
      rttMs: 0,
      clockOffsetMs: 0,
      outputLatencyMs: this.outputLatency.getSnapshot().totalOutputLatencyMs,
      skewPpm: 0,
      driftMs: 0,
      lastAction: 'MASTER',
      engineName: audioManager.getActiveEngineName(),
      lanIp: this.localLanIp || String(this.hostEndpoint || '').split(':')[0],
      cacheKey: cacheSnap.cacheKey || '',
      bytesWritten: cacheSnap.bytesWritten || 0,
      expectedBytes: cacheSnap.expectedBytes || -1,
      chunkPort: 47834,
      chunkSource: cacheSnap.chunkSource || 'OWN_INTERNET',
      peerChunksReceived: cacheSnap.peerChunksReceived || 0,
    };
    return [hostEntry, ...peers];
  }

  syncNativePeerChunks(devices = []) {
    if (!NativeModules?.AirBeatsNative?.updatePeerChunkAvailability || !Array.isArray(devices)) {
      return;
    }
    const selfId = this.security.localDeviceId;
    const peerList = devices
      .filter(
        (d) =>
          d &&
          d.deviceId !== selfId &&
          d.lanIp &&
          d.cacheKey &&
          Number(d.bytesWritten) > 0
      )
      .map((d) => ({
        ip: String(d.lanIp),
        chunkPort: Number(d.chunkPort) || 47834,
        cacheKey: String(d.cacheKey),
        bytesWritten: Number(d.bytesWritten),
        expectedBytes: Number(d.expectedBytes) || -1,
      }));
    NativeModules.AirBeatsNative.updatePeerChunkAvailability(JSON.stringify(peerList)).catch(
      () => {}
    );
  }

  emitUiSnapshot(extraEvent = null) {
    if (!this.uiListener) return;
    const sessionDevices =
      this.status === 'HOSTING'
        ? this.buildHostRosterList()
        : this.status === 'CONNECTED' || this.status === 'RECONNECTING'
          ? this.sessionRoster
          : [];
    const readySummary = this.barrier.evaluate({
      hostStatus: sessionDevices.find((d) => d.role === 'HOST') || this.localSyncStatus,
      peers: sessionDevices.filter((d) => d.role !== 'HOST'),
    });

    const diag = {
      ...this.clockSync.getStats(),
      ...this.driftController.getTelemetry(),
      lastLeadTimeMs: this.timelineScheduler.lastLeadTimeMs,
    };
    this.uiListener({
      status: this.status,
      transportId: this.transportId,
      hostEndpoint: this.hostEndpoint,
      credentials: this.security.getSessionCredentials(),
      connectedPeers: Array.from(this.connectedPeers.values()),
      pendingPeers: Array.from(this.pendingPeers.values()),
      discoveredHosts: this.getSortedDiscoveredHosts(),
      isScanning: this.isScanning,
      localSyncStatus: { ...this.localSyncStatus },
      sessionDevices,
      nowPlaying: this.nowPlaying,
      preselectedNext: this.preselectedNext ? { ...this.preselectedNext } : null,
      readySummary,
      rttMs: this.clockSync.getRttMs(),
      clockOffsetMs: this.clockSync.getOffsetMs(),
      syncDiagnostics: {
        ...diag,
        activeEngine: audioManager.getActiveEngineName(),
        outputLatency: this.outputLatency.getSnapshot(),
        leadTimeMs: this.lastScheduledLeadMs || diag.lastLeadTimeMs || 0,
        activeRate: this.activeSyncRate,
        logs: this.syncDiagnosticsLogs.slice(-8),
      },
      extraEvent,
    });
  }

  ensureTransportListener() {
    if (!this.transportSub) {
      const transport = this.getTransport();
      this.transportSub = transport.subscribeEvents((evt) => {
        this.handleTransportEvent(evt);
      });
    }
    if (!this.appStateSub && AppState?.addEventListener) {
      this.appStateSub = AppState.addEventListener('change', (nextState) => {
        if (nextState !== 'active') return;
        if (this.status === 'HOSTING') {
          this.broadcastHostRoster(true).catch(() => {});
          this.broadcastHostHeartbeat().catch(() => {});
        } else if (this.status === 'CONNECTED') {
          this.pendingForegroundHardResync = true;
          this.requestHostSyncState().catch(() => {});
        } else if (this.status === 'RECONNECTING' && this.lastJoinParams && !this.explicitStopRequested) {
          this.pendingForegroundHardResync = true;
          this.attemptClientReconnect();
        }
      });
    }
  }

  async getNetworkState() {
    return this.getTransport().getNetworkState();
  }

  async openHotspotSettings() {
    return this.getTransport().openHotspotSettings();
  }

  async openWifiSettings() {
    return this.getTransport().openWifiSettings();
  }

  async openLocationSettings() {
    return this.getTransport().openLocationSettings();
  }

  upsertDiscoveredHost(raw) {
    if (!raw?.address || !isValidPrivateLanHost(raw.address)) return;
    const prev = this.discoveredHosts.get(raw.address);
    const cleanName = mediaSafety.sanitizeText(
      raw.hostName || raw.name || prev?.hostName || 'AirBeats Host',
      48,
      'AirBeats Host'
    );
    const merged = {
      address: raw.address,
      hostIp: raw.hostIp || raw.address.split(':')[0],
      port: raw.port || 47831,
      hostName: cleanName,
      sessionId: mediaSafety.sanitizeText(raw.sessionId || prev?.sessionId || '', 24, ''),
      beaconVerified: Boolean(raw.beaconVerified ?? prev?.beaconVerified),
      transport: raw.transport || prev?.transport || 'HOTSPOT_WIFI',
      lastSeenMs: Date.now(),
    };
    this.discoveredHosts.set(raw.address, merged);
  }

  async startDiscovery() {
    const transport = this.getTransport();
    this.ensureTransportListener();
    this.discoveredHosts.clear();
    this.isScanning = true;
    this.emitUiSnapshot();

    try {
      const net = await transport.getNetworkState().catch(() => null);
      if (net?.wifiConnected && net?.gatewayIp && isValidPrivateLanHost(net.gatewayIp)) {
        // Seed Hotspot gateway IP right away in case OEM firewall filters UDP broadcasts
        this.upsertDiscoveredHost({
          address: `${net.gatewayIp}:47831`,
          hostIp: net.gatewayIp,
          port: 47831,
          hostName: 'Hotspot Wi-Fi Gateway',
          sessionId: '',
          beaconVerified: false,
          transport: 'GATEWAY_HINT',
        });
        this.emitUiSnapshot();
      }
      await transport.startDiscovery();
    } catch (err) {
      this.isScanning = false;
      this.emitUiSnapshot();
      throw err;
    }
    return this.getSortedDiscoveredHosts();
  }

  async stopDiscovery() {
    this.isScanning = false;
    await this.getTransport().stopDiscovery().catch(() => {});
    this.emitUiSnapshot();
  }

  async startHosting() {
    const transport = this.getTransport();
    await this.stopSession();
    this.explicitStopRequested = false;
    this.ensureTransportListener();

    const net = await transport.getNetworkState().catch(() => ({ deviceName: 'Host Phone' }));
    this.localDeviceName = mediaSafety.sanitizeText(net?.deviceName || 'Host Phone', 48, 'Host Phone');

    const creds = this.security.createHostSession();
    this.status = 'HOSTING';
    this.localSyncStatus = {
      deviceId: creds.localDeviceId,
      name: this.localDeviceName,
      role: 'HOST',
      downloadPct: 0,
      readyState: DEVICE_READY_STATES.IDLE,
      errorMessage: '',
    };

    const hostInfo = await transport.startHost({
      hostName: this.localDeviceName,
      sessionId: creds.sessionId,
    });

    this.hostEndpoint = hostInfo?.hostIp
      ? `${hostInfo.hostIp}:${hostInfo.port || 47831}`
      : `Port ${hostInfo?.port || 47831}`;
    this.localLanIp = hostInfo?.hostIp || net?.localIp || '';

    const monoMs = await transport.getMonotonicMs?.().catch(() => null);
    if (monoMs) this.clockSync.anchorNativeMonotonicMs(monoMs);
    await this.outputLatency.refreshHardwareEstimate().catch(() => {});
    NativeModules?.AirBeatsNative?.configureShutdownSecurity?.(
      creds.sessionId,
      creds.sessionSecret,
      creds.localDeviceId,
      'HOST'
    )?.catch?.(() => {});

    this.heartbeatTimer = setInterval(() => {
      this.broadcastHostHeartbeat();
    }, SYNC_CONFIG.heartbeatIntervalMs);

    this.recordDiagnosticLog('HOST', `Hotspot TCP+UDP session ready on ${this.hostEndpoint}`);
    this.emitUiSnapshot({ message: 'Hotspot Host session active' });
    return { ...creds, ...hostInfo };
  }

  async joinHost({ hostAddress, pairingPin }) {
    const transport = this.getTransport();
    const targetAddr = String(hostAddress || '').trim();
    if (!isValidPrivateLanHost(targetAddr)) {
      throw new Error('Select a discovered Host or enter a valid local Hotspot IP (e.g. 192.168.43.1).');
    }

    await this.stopDiscovery();
    await this.stopSession();
    this.explicitStopRequested = false;
    this.lastJoinParams = {
      hostAddress: targetAddr,
      pairingPin: String(pairingPin || '').trim(),
    };
    this.reconnectAttempts = 0;
    this.ensureTransportListener();

    const net = await transport.getNetworkState().catch(() => ({ deviceName: 'Listener Phone' }));
    this.localDeviceName = mediaSafety.sanitizeText(net?.deviceName || 'Listener Phone', 48, 'Listener Phone');
    this.localLanIp = net?.localIp || '';
    const normalizedEndpoint = targetAddr.includes(':') ? targetAddr : `${targetAddr}:47831`;
    this.hostAddress = normalizedEndpoint;
    this.hostEndpoint = normalizedEndpoint;

    this.security.configureClientSession({
      sessionId: '',
      sessionSecret: '',
      hostDeviceId: '',
      pairingPin: String(pairingPin || '').trim(),
    });
    this.status = 'CONNECTING';
    this.localSyncStatus = {
      deviceId: this.security.localDeviceId,
      name: this.localDeviceName,
      role: 'CLIENT',
      downloadPct: 0,
      readyState: DEVICE_READY_STATES.IDLE,
      errorMessage: '',
    };
    this.emitUiSnapshot({ message: 'Connecting over Hotspot Wi-Fi...' });

    await transport.connectToHost(normalizedEndpoint);

    const joinFrame = JSON.stringify({
      v: 1,
      sessionId: '',
      senderId: this.security.localDeviceId,
      role: 'CLIENT',
      seq: 1,
      ts: Date.now(),
      nonce: `join-${Date.now()}`,
      type: SYNC_PACKET_TYPES.JOIN_REQUEST,
      payload: {
        deviceName: this.localDeviceName,
        pairingPin: String(pairingPin || '').trim(),
      },
    });
    await transport.sendPacketToPeer(normalizedEndpoint, joinFrame);
  }

  async approvePendingPeer(address) {
    if (!address || this.status !== 'HOSTING') return;
    if (this.connectedPeers.has(address)) return;
    const pending = this.pendingPeers.get(address);
    if (!pending) return;

    this.pendingPeers.delete(address);
    this.security.approvePeer(address, pending.deviceId, pending.deviceName);
    this.connectedPeers.set(address, {
      address,
      deviceId: pending.deviceId,
      name: pending.deviceName,
      rttMs: 0,
      downloadPct: 0,
      readyState: DEVICE_READY_STATES.IDLE,
      bufferState: 'IDLE',
    });

    const creds = this.security.getSessionCredentials();
    const liveSnap = await this.playerCallbacks?.getLivePlaybackState?.().catch(() => null);
    const snapshot = liveSnap?.track
      ? liveSnap
      : this.playerCallbacks?.getCurrentPlaybackState?.() || null;
    const activeTrack = snapshot?.track || this.lastActiveTrack || null;
    if (activeTrack && !this.lastActiveTrack) {
      this.lastActiveTrack = this.compactSyncTrack(activeTrack);
    }
    this.stageSeq = Math.max(1, this.stageSeq);
    const hostMonoNow = liveSnap?.sampleEpochMs || this.clockSync.getLocalMonotonicMs();
    const hostAudibleMs = Math.max(
      0,
      Math.round(((snapshot?.positionSec || 0) * 1000) - this.outputLatency.getTotalOutputLatencyMs())
    );

    const acceptFrame = JSON.stringify({
      v: 1,
      sessionId: creds.sessionId,
      senderId: creds.hostDeviceId,
      role: 'HOST',
      seq: ++this.security.outboundSeq,
      ts: Date.now(),
      nonce: `acc-${Date.now()}`,
      type: SYNC_PACKET_TYPES.JOIN_ACCEPT,
      payload: {
        sessionId: creds.sessionId,
        sessionSecret: creds.sessionSecret,
        hostDeviceId: creds.hostDeviceId,
        hostName: this.localDeviceName,
        initialState: activeTrack
          ? {
              isPlaying: Boolean(snapshot?.isPlaying),
              positionSec: Number(snapshot?.positionSec) || 0,
              anchorPositionMs: hostAudibleMs,
              stageSeq: this.stageSeq || 1,
              hostEpochMs: hostMonoNow,
              hostSentEpochMs: hostMonoNow,
              track: this.compactSyncTrack(activeTrack),
            }
          : null,
      },
    });
    await this.getTransport().sendPacketToPeer(address, acceptFrame);
    await this.broadcastHostRoster(true);
    this.emitUiSnapshot({ message: `Approved ${pending.deviceName}` });
  }

  async rejectPendingPeer(address) {
    const pending = this.pendingPeers.get(address);
    this.pendingPeers.delete(address);
    this.security.blockPeer(address, pending?.deviceId);
    await this.getTransport().disconnectPeer(address).catch(() => {});
    this.emitUiSnapshot({ message: 'Join request declined' });
  }

  async kickPeer(address) {
    const peer = this.connectedPeers.get(address);
    this.connectedPeers.delete(address);
    this.security.blockPeer(address, peer?.deviceId);
    const kickPkt = this.security.signPacket(SYNC_PACKET_TYPES.HOST_KICK, {
      reason: 'Removed by Host',
    });
    const transport = this.getTransport();
    await transport.sendPacketToPeer(address, kickPkt).catch(() => {});
    await transport.disconnectPeer(address).catch(() => {});
    await this.broadcastHostRoster(true);
    this.emitUiSnapshot({ message: `Disconnected ${peer?.name || 'device'}` });
  }

  compactSyncTrack(track) {
    if (!track) return null;
    return {
      id: track.id,
      externalSource: track.externalSource || 'OPEN',
      externalTrackId: track.externalTrackId || String(track.id),
      title: track.title,
      artistName: track.artistName,
      albumName: track.albumName,
      albumArtUrl: track.albumArtUrl || null,
      playbackUrl: track.playbackUrl,
      durationMs: track.durationMs || 0,
      audioQualityKbps: track.audioQualityKbps || 320,
    };
  }

  getScheduledStartPlan() {
    const peers = Array.from(this.connectedPeers.values());
    const maxP95Rtt = peers.reduce((m, p) => Math.max(m, p.p95RttMs || p.rttMs || 0), 12);
    const maxAudioLatency = peers.reduce(
      (m, p) => Math.max(m, p.outputLatencyMs || 0),
      this.outputLatency.getTotalOutputLatencyMs()
    );
    const plan = this.timelineScheduler.planHostStart({
      maxPeerP95RttMs: maxP95Rtt,
      maxAudioStartLatencyMs: maxAudioLatency,
    });
    this.lastScheduledLeadMs = plan.leadTimeMs;
    return plan;
  }

  getScheduledStartEpochMs() {
    return this.getScheduledStartPlan().targetHostStartEpochMs;
  }

  async broadcastHostRoster(force = false) {
    if (this.status !== 'HOSTING' || this.connectedPeers.size === 0) return;
    const now = Date.now();
    if (!force && now - this.lastRosterBroadcastMs < 300) return;
    this.lastRosterBroadcastMs = now;

    const pkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_ROSTER, {
      stageSeq: this.stageSeq,
      nowPlaying: this.nowPlaying,
      preselectedNext: this.preselectedNext,
      devices: this.buildHostRosterList(),
    });
    await this.getTransport().broadcastPacket(pkt).catch(() => {});
  }

  async broadcastHostPrefetch(track, { isPreselectedNext = false } = {}) {
    if (this.status !== 'HOSTING' || !track?.playbackUrl) return;
    const leanTrack = this.compactSyncTrack(track);
    const prefetchPromise = this.trackCache.prefetchTrack(leanTrack);
    prefetchPromise.catch(() => {});
    if (this.connectedPeers.size > 0) {
      const pkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_PREFETCH, {
        track: leanTrack,
        isPreselectedNext: Boolean(isPreselectedNext),
      });
      await this.getTransport().broadcastPacket(pkt).catch(() => {});
    }
    return prefetchPromise;
  }

  async preselectHostNextTrack(track) {
    if (this.status !== 'HOSTING' || !track) return null;
    const leanTrack = this.compactSyncTrack(track);
    this.preselectedNext = {
      track: leanTrack,
      hostReadyState: 'PRELOADING',
      updatedAtMs: Date.now(),
    };
    this.recordDiagnosticLog('PRELOAD', `Preloading next song "${leanTrack.title}" across group...`);
    this.emitUiSnapshot({ message: `Preloading next: "${leanTrack.title}"` });
    await this.broadcastHostRoster(true);

    if (leanTrack.playbackUrl) {
      this.broadcastHostPrefetch(leanTrack, { isPreselectedNext: true })
        .then(() => {
          if (
            this.status === 'HOSTING' &&
            String(this.preselectedNext?.track?.id || '') === String(leanTrack.id)
          ) {
            this.preselectedNext = {
              ...this.preselectedNext,
              hostReadyState: 'READY',
              updatedAtMs: Date.now(),
            };
            this.recordDiagnosticLog('PRELOAD', `Ready Next: "${leanTrack.title}" pre-cached.`);
            this.emitUiSnapshot({ message: `Ready Next: "${leanTrack.title}"` });
            this.broadcastHostRoster(true).catch(() => {});
          }
        })
        .catch(() => {});
    }
    return this.preselectedNext;
  }

  async clearPreselectedNextTrack() {
    if (!this.preselectedNext) return;
    this.preselectedNext = null;
    this.emitUiSnapshot();
    if (this.status === 'HOSTING') {
      await this.broadcastHostRoster(true);
    }
  }

  async stageHostTrack(track, onHostReadyToStart) {
    if (this.status !== 'HOSTING' || !track || this.connectedPeers.size === 0) {
      return null;
    }

    if (this.barrierTimeoutTimer) {
      clearTimeout(this.barrierTimeoutTimer);
      this.barrierTimeoutTimer = null;
    }

    this.stageSeq += 1;
    const seq = this.stageSeq;
    const leanTrack = this.compactSyncTrack(track);
    this.lastActiveTrack = leanTrack;
    if (String(this.preselectedNext?.track?.id || '') === String(leanTrack.id)) {
      this.preselectedNext = null;
    }
    this.hostReadyCallback = onHostReadyToStart;

    this.nowPlaying = {
      id: leanTrack.id,
      title: leanTrack.title,
      artistName: leanTrack.artistName,
      albumArtUrl: leanTrack.albumArtUrl || null,
      stateLabel: 'CACHING',
    };

    this.localSyncStatus = {
      ...this.localSyncStatus,
      role: 'HOST',
      downloadPct: 0,
      readyState: DEVICE_READY_STATES.DOWNLOADING,
      errorMessage: '',
    };

    for (const [addr, peer] of this.connectedPeers.entries()) {
      this.connectedPeers.set(addr, {
        ...peer,
        downloadPct: 0,
        readyState: DEVICE_READY_STATES.DOWNLOADING,
        bufferState: 'DOWNLOADING',
      });
    }

    this.emitUiSnapshot({ message: `Caching "${leanTrack.title}" across Wi-Fi devices...` });

    const isTestImpulse = leanTrack.externalSource === 'TEST_IMPULSE';
    const stagePkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_STAGE, {
      track: leanTrack,
      isTestImpulse,
      stageSeq: seq,
      hostEpochMs: this.clockSync.getLocalMonotonicMs(),
    });
    await this.getTransport().broadcastPacket(stagePkt).catch(() => {});
    await this.broadcastHostRoster(true);

    try {
      const localUri = isTestImpulse
        ? 'pcm://sync-test-impulse'
        : await this.trackCache.stageTrack(leanTrack, seq, {
            onProgress: (pct, nextState) => {
              if (this.stageSeq !== seq || this.status !== 'HOSTING') return;
              this.localSyncStatus = {
                ...this.localSyncStatus,
                downloadPct: pct,
                readyState: nextState,
              };
              this.emitUiSnapshot();
              this.broadcastHostRoster(
                pct % 8 === 0 || pct >= (SYNC_CONFIG.syncStartThresholdPct || 30)
              );
            },
            onBackgroundProgress: (pct, completed) => {
              if (this.stageSeq !== seq || this.status !== 'HOSTING') return;
              this.localSyncStatus = {
                ...this.localSyncStatus,
                downloadPct: Math.max(this.localSyncStatus.downloadPct || 0, pct),
              };
              this.emitUiSnapshot();
              this.broadcastHostRoster(completed || pct % 12 === 0);
            },
          });

      if (this.stageSeq !== seq || this.status !== 'HOSTING' || !localUri) return null;

      this.hostCachedLocalUri = localUri;
      const preSnap = this.trackCache.getSnapshot();
      const hostSha256 = preSnap.sha256 || '';
      this.hostTrackSha256 = hostSha256;
      const pctBeforeDecode = isTestImpulse
        ? 100
        : Math.max(SYNC_CONFIG.syncStartThresholdPct || 30, preSnap.downloadPct || this.localSyncStatus.downloadPct || 100);
      this.localSyncStatus = {
        ...this.localSyncStatus,
        downloadPct: pctBeforeDecode,
        readyState: DEVICE_READY_STATES.DECODING,
      };
      this.emitUiSnapshot({ message: `Decoding "${leanTrack.title}" to PCM & pre-warming Oboe...` });
      await this.broadcastHostRoster(true);

      // Decode cached file to PCM in memory & pre-warm silent stream BEFORE releasing SYNC_START
      await this.playerCallbacks?.onSyncPrepareLocalTrack?.(leanTrack, localUri, { role: 'HOST' });
      const liveTele = await this.playerCallbacks?.getLivePlaybackState?.().catch(() => null);
      if (liveTele?.outputLatencyMs) {
        this.outputLatency.updateLiveMeasuredLatency(liveTele.outputLatencyMs, true);
      }
      if (this.stageSeq !== seq || this.status !== 'HOSTING') return null;

      const cacheSnap = this.trackCache.getSnapshot();
      const readyPct = isTestImpulse
        ? 100
        : Math.max(SYNC_CONFIG.syncStartThresholdPct || 30, cacheSnap.downloadPct || this.localSyncStatus.downloadPct || 100);
      this.localSyncStatus = {
        ...this.localSyncStatus,
        downloadPct: readyPct,
        readyState: DEVICE_READY_STATES.READY,
      };
      this.emitUiSnapshot();
      await this.broadcastHostRoster(true);
      await this.evaluateHostBarrier(seq, false);

      // Start with ready devices after a brief barrier window instead of stalling forever on slow peers
      if (this.status === 'HOSTING' && this.stageSeq === seq && this.barrierTriggeredForSeq < seq) {
        const softWaitMs = Math.max(400, Number(SYNC_CONFIG.barrierSoftTimeoutMs) || 2200);
        this.emitUiSnapshot({
          message: `Host ready — starting with ready devices within ${(softWaitMs / 1000).toFixed(1)}s`,
        });
        this.barrierTimeoutTimer = setTimeout(() => {
          if (this.status === 'HOSTING' && this.stageSeq === seq && this.barrierTriggeredForSeq < seq) {
            this.evaluateHostBarrier(seq, true).catch(() => {});
          }
        }, softWaitMs);
      }
      return localUri;
    } catch (err) {
      this.localSyncStatus = {
        ...this.localSyncStatus,
        readyState: DEVICE_READY_STATES.ERROR,
        errorMessage: err?.message || 'Cache failed',
      };
      this.emitUiSnapshot();
      await this.broadcastHostRoster(true);
      throw err;
    }
  }

  async evaluateHostBarrier(seq = this.stageSeq, forceStart = false) {
    if (this.status !== 'HOSTING' || seq !== this.stageSeq) return;
    if (this.barrierTriggeredForSeq >= seq) return;

    const evalRes = this.barrier.evaluate({
      hostStatus: this.localSyncStatus,
      peers: Array.from(this.connectedPeers.values()),
      allowPartialReady: Boolean(forceStart),
    });

    if (!evalRes.hostReady) return;
    if (!forceStart && !evalRes.shouldStartNow) return;

    this.barrierTriggeredForSeq = seq;
    if (this.barrierTimeoutTimer) {
      clearTimeout(this.barrierTimeoutTimer);
      this.barrierTimeoutTimer = null;
    }

    const startPlan = this.getScheduledStartPlan();
    const { startAtHostMs: startAt, leadTimeMs, sessionEpoch } = startPlan;
    this.recordDiagnosticLog('START', `Scheduled start in ${leadTimeMs}ms (epoch ${sessionEpoch}) for "${this.lastActiveTrack?.title || 'track'}"`);
    if (this.nowPlaying) {
      this.nowPlaying = { ...this.nowPlaying, stateLabel: 'PLAYING' };
    }
    this.localSyncStatus = {
      ...this.localSyncStatus,
      downloadPct: Math.max(
        this.trackCache.getSnapshot().downloadPct || 0,
        this.localSyncStatus.downloadPct || 30
      ),
      readyState: DEVICE_READY_STATES.PLAYING,
    };
    for (const [addr, peer] of this.connectedPeers.entries()) {
      if (peer.readyState === DEVICE_READY_STATES.READY) {
        this.connectedPeers.set(addr, {
          ...peer,
          readyState: DEVICE_READY_STATES.PLAYING,
          bufferState: 'PLAYING',
        });
      }
    }

    const isTestImpulse = this.lastActiveTrack?.externalSource === 'TEST_IMPULSE';
    const hostSentEpochMs = this.clockSync.getLocalMonotonicMs();
    const startPkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_START, {
      trackId: String(this.lastActiveTrack?.id || ''),
      track: this.lastActiveTrack,
      trackSha256: this.hostTrackSha256 || this.trackCache.getSnapshot().sha256 || '',
      isTestImpulse,
      stageSeq: seq,
      sessionEpoch,
      startPositionMs: 0,
      anchorPositionMs: 0,
      hostEpochMs: startAt,
      hostStartTimeNs: Math.round(startAt * 1e6),
      hostSentEpochMs,
      targetStartEpochMs: startAt,
      leadTimeMs,
    });
    await this.getTransport().broadcastPacket(startPkt).catch(() => {});
    await this.broadcastHostRoster(true);
    this.emitUiSnapshot({
      message: evalRes.allReady
        ? `All devices Ready — Starting in ${leadTimeMs}ms`
        : `Started ready devices (${evalRes.readyCount}/${evalRes.totalCount}) — slower peers auto-catch up`,
    });

    if (typeof this.hostReadyCallback === 'function') {
      const cb = this.hostReadyCallback;
      this.hostReadyCallback = null;
      await cb(this.hostCachedLocalUri, startAt, leadTimeMs);
    }
  }

  async startSyncTestMode() {
    if (this.status !== 'HOSTING') {
      throw new Error('Start a Host session first to run Sync Test Mode.');
    }
    const testTrack = {
      id: 'sync-test-impulse',
      externalSource: 'TEST_IMPULSE',
      externalTrackId: 'sync-test-impulse',
      title: 'Sync Calibration Click (1 kHz)',
      artistName: 'AirBeats Test Impulse',
      albumName: 'Calibration',
      albumArtUrl: null,
      playbackUrl: 'pcm://sync-test-impulse',
      durationMs: 20000,
      audioQualityKbps: 1411,
    };
    await this.playerCallbacks?.onSyncStartTestHost?.(testTrack);
  }

  async setManualLatencyOffsetMs(ms) {
    const snap = await this.outputLatency.setManualOffsetMs(ms);
    this.emitUiSnapshot();
    return snap;
  }

  exportSyncTelemetryCsv() {
    return this.driftController.exportCsv();
  }

  exportSyncTelemetryJson() {
    return this.driftController.exportJson();
  }

  async forceStartReadySession() {
    if (this.status !== 'HOSTING') return;
    await this.evaluateHostBarrier(this.stageSeq, true);
  }

  async scheduleHostPlayState({ track, isPlaying, positionSec }) {
    if (this.status !== 'HOSTING' || this.connectedPeers.size === 0) return;
    const type = isPlaying ? SYNC_PACKET_TYPES.SYNC_PLAY : SYNC_PACKET_TYPES.SYNC_PAUSE;
    const leanTrack = this.compactSyncTrack(track || this.lastActiveTrack);
    if (this.nowPlaying && leanTrack?.id === this.nowPlaying.id) {
      this.nowPlaying = { ...this.nowPlaying, stateLabel: isPlaying ? 'PLAYING' : 'PAUSED' };
      this.broadcastHostRoster(true).catch(() => {});
    }
    const live = await this.playerCallbacks?.getLivePlaybackState?.().catch(() => null);
    if (live?.outputLatencyMs) {
      this.outputLatency.updateLiveMeasuredLatency(live.outputLatencyMs, true);
    }
    const hostLatMs = this.outputLatency.getTotalOutputLatencyMs();
    const rawPosMs = Math.max(0, Math.round(((live?.positionSec ?? positionSec) || 0) * 1000));
    const peers = Array.from(this.connectedPeers.values());
    const maxP95 = peers.reduce((m, p) => Math.max(m, p.p95RttMs || p.rttMs || 0), 12);
    const controlLeadMs = Math.min(
      SYNC_CONFIG.leadMaxMs || 1500,
      Math.max(SYNC_CONFIG.controlScheduleLeadMs || 260, Math.round(maxP95 * 4 + hostLatMs + 80))
    );
    const ctrlPlan = this.timelineScheduler.planHostControl({ leadMs: controlLeadMs });
    const targetExecHostMs = ctrlPlan.targetHostExecuteEpochMs;
    const hostMonoNow = live?.sampleEpochMs || this.clockSync.getLocalMonotonicMs();
    const elapsedToExecMs = Math.max(0, targetExecHostMs - hostMonoNow);
    const hostAudibleAnchorMs = isPlaying
      ? Math.max(0, rawPosMs - hostLatMs)
      : Math.max(0, rawPosMs + elapsedToExecMs - hostLatMs);

    const pkt = this.security.signPacket(type, {
      trackId: String(leanTrack?.id || ''),
      track: leanTrack,
      isTestImpulse: leanTrack?.externalSource === 'TEST_IMPULSE',
      stageSeq: this.stageSeq,
      sessionEpoch: ctrlPlan.sessionEpoch,
      anchorPositionMs: hostAudibleAnchorMs,
      targetStartEpochMs: targetExecHostMs,
      hostStartTimeNs: ctrlPlan.targetHostExecuteNs,
      hostEpochMs: targetExecHostMs,
      hostSentEpochMs: hostMonoNow,
      leadTimeMs: controlLeadMs,
    });
    await this.getTransport().broadcastPacket(pkt).catch(() => {});

    const armLocalMs = targetExecHostMs - hostLatMs;
    const delayMs = Math.max(0, Math.round(armLocalMs - this.clockSync.getLocalMonotonicMs()));
    if (isPlaying) {
      await this.playerCallbacks?.onSyncScheduleResume?.({
        seekSec: rawPosMs / 1000,
        armMonoMs: armLocalMs,
        delayMs,
      });
    } else {
      await this.playerCallbacks?.onSyncSchedulePause?.({
        seekSec: (rawPosMs + elapsedToExecMs) / 1000,
        delayMs,
      });
    }
  }

  async broadcastHostPlayState(args) {
    return this.scheduleHostPlayState(args);
  }

  async scheduleHostSeek(positionSec, currentlyPlaying = null) {
    if (this.status !== 'HOSTING' || this.connectedPeers.size === 0) return;
    const live = await this.playerCallbacks?.getLivePlaybackState?.().catch(() => null);
    if (live?.outputLatencyMs) {
      this.outputLatency.updateLiveMeasuredLatency(live.outputLatencyMs, true);
    }
    const hostLatMs = this.outputLatency.getTotalOutputLatencyMs();
    const isPlayingNow =
      currentlyPlaying === null ? Boolean(live?.isPlaying) : Boolean(currentlyPlaying);
    const peers = Array.from(this.connectedPeers.values());
    const maxP95 = peers.reduce((m, p) => Math.max(m, p.p95RttMs || p.rttMs || 0), 12);
    const controlLeadMs = Math.min(
      SYNC_CONFIG.leadMaxMs || 1500,
      Math.max(SYNC_CONFIG.controlScheduleLeadMs || 260, Math.round(maxP95 * 4 + hostLatMs + 80))
    );
    const ctrlPlan = this.timelineScheduler.planHostControl({ leadMs: controlLeadMs });
    const targetExecHostMs = ctrlPlan.targetHostExecuteEpochMs;
    const audibleMs = Math.max(0, Math.round((positionSec || 0) * 1000 - hostLatMs));
    const pkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_SEEK, {
      sessionEpoch: ctrlPlan.sessionEpoch,
      anchorPositionMs: audibleMs,
      targetStartEpochMs: targetExecHostMs,
      hostStartTimeNs: ctrlPlan.targetHostExecuteNs,
      hostEpochMs: targetExecHostMs,
      hostSentEpochMs: this.clockSync.getLocalMonotonicMs(),
      isPlaying: isPlayingNow,
      leadTimeMs: controlLeadMs,
    });
    await this.getTransport().broadcastPacket(pkt).catch(() => {});

    const armLocalMs = targetExecHostMs - hostLatMs;
    const delayMs = Math.max(0, Math.round(armLocalMs - this.clockSync.getLocalMonotonicMs()));
    await this.playerCallbacks?.onSyncScheduleSeek?.({
      seekSec: Math.max(0, Number(positionSec) || 0),
      isPlaying: isPlayingNow,
      armMonoMs: armLocalMs,
      delayMs,
    });
  }

  async broadcastHostSeek(positionSec) {
    return this.scheduleHostSeek(positionSec);
  }

  async broadcastHostHeartbeat() {
    if (this.status !== 'HOSTING' || this.connectedPeers.size === 0) return;
    const snap =
      (await this.playerCallbacks?.getLivePlaybackState?.().catch(() => null)) ||
      this.playerCallbacks?.getCurrentPlaybackState?.();
    if (!snap?.track) return;

    if (snap?.outputLatencyMs) {
      this.outputLatency.updateLiveMeasuredLatency(snap.outputLatencyMs, true);
    }
    const hostAudibleMs = Math.max(
      0,
      Math.round((snap.positionSec || 0) * 1000 - this.outputLatency.getTotalOutputLatencyMs())
    );
    const hostMonoNow = snap.sampleEpochMs || this.clockSync.getLocalMonotonicMs();
    const pkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_HEARTBEAT, {
      track: this.compactSyncTrack(snap.track),
      isTestImpulse: snap.track?.externalSource === 'TEST_IMPULSE',
      stageSeq: this.stageSeq,
      isPlaying: snap.isPlaying,
      anchorPositionMs: hostAudibleMs,
      hostEpochMs: hostMonoNow,
      hostSentEpochMs: hostMonoNow,
    });
    this.getTransport().broadcastPacket(pkt).catch(() => {});
  }

  async handleTransportEvent(evt) {
    if (!evt?.type) return;

    if (evt.type === 'clock_pong_udp' && evt.payload && this.status === 'CONNECTED') {
      try {
        this.udpPingsWithoutPong = 0;
        const parsed = typeof evt.payload === 'string' ? JSON.parse(evt.payload) : evt.payload;
        const sample = this.clockSync.recordSample(
          parsed.t0Ms,
          parsed.t1Ms,
          parsed.t2Ms,
          parsed.t3Ms,
          { transportType: 'UDP_NATIVE' }
        );
        if (sample.sampleCount === 1 || sample.sampleCount === 24 || sample.sampleCount % 8 === 0) {
          this.recordDiagnosticLog(
            'CLOCK_UDP',
            `theta=${sample.clockOffsetMs}ms skew=${sample.skewPpm}ppm rtt=${sample.rttMs}ms (min25% ${sample.acceptedSampleCount}/${sample.sampleCount})`
          );
        }
        this.emitUiSnapshot();
      } catch {
        // Ignore malformed local UDP pong
      }
      return;
    }

    if (evt.type === 'host_discovered') {
      try {
        const parsed = typeof evt.payload === 'string' ? JSON.parse(evt.payload) : evt;
        this.upsertDiscoveredHost({
          address: parsed?.address || evt.address,
          hostIp: parsed?.hostIp,
          port: parsed?.port,
          hostName: parsed?.hostName || evt.name,
          sessionId: parsed?.sessionId,
          beaconVerified: true,
          transport: parsed?.transport || 'UDP_BEACON',
        });
        this.emitUiSnapshot();
      } catch {
        // Ignore malformed beacons
      }
      return;
    }

    if (evt.type === 'discovery_started') {
      this.isScanning = true;
      this.emitUiSnapshot();
      return;
    }

    if (evt.type === 'discovery_finished') {
      this.isScanning = false;
      this.emitUiSnapshot();
      return;
    }

    if (evt.type === 'peer_disconnected') {
      if (this.status === 'HOSTING') {
        this.connectedPeers.delete(evt.address);
        this.pendingPeers.delete(evt.address);
        await this.broadcastHostRoster(true);
        await this.evaluateHostBarrier(this.stageSeq, false);
        this.emitUiSnapshot({ message: `${evt.name || 'Device'} disconnected` });
      } else if (
        (this.status === 'CONNECTED' || this.status === 'CONNECTING' || this.status === 'RECONNECTING') &&
        !this.explicitStopRequested &&
        this.lastJoinParams &&
        this.reconnectAttempts < (SYNC_CONFIG.reconnectMaxAttempts || 4)
      ) {
        this.scheduleClientReconnect();
      } else if (this.status === 'CONNECTED' || this.status === 'CONNECTING' || this.status === 'RECONNECTING') {
        await this.stopSession();
        this.emitUiSnapshot({ message: 'Disconnected from Host' });
      }
      return;
    }

    if (evt.type === 'sync_error') {
      this.emitUiSnapshot({ error: evt.payload || 'Hotspot Wi-Fi sync connection issue' });
      return;
    }

    if (evt.type !== 'packet_received' || !evt.payload) return;
    const recvEpochMs = Date.now();

    if (this.status === 'CONNECTING') {
      try {
        const raw = JSON.parse(evt.payload);
        if (raw?.type === SYNC_PACKET_TYPES.JOIN_ACCEPT && raw?.payload?.sessionSecret) {
          this.hostAddress = evt.address;
          NativeModules?.AirBeatsNative?.setActiveSyncSessionToken?.(raw.payload.sessionId).catch(
            () => {}
          );
          NativeModules?.AirBeatsNative?.configureShutdownSecurity?.(
            raw.payload.sessionId,
            raw.payload.sessionSecret,
            this.security.localDeviceId,
            'CLIENT'
          )?.catch?.(() => {});
          this.security.configureClientSession({
            sessionId: raw.payload.sessionId,
            sessionSecret: raw.payload.sessionSecret,
            hostDeviceId: raw.payload.hostDeviceId,
            pairingPin: this.security.pairingPin,
          });
          this.status = 'CONNECTED';
          this.clientCachedTracks = new Map();
          this.deferredStartPayload = null;
          this.lastClientProgressTs = 0;

          const hostDisplayName = mediaSafety.sanitizeText(
            raw.payload.hostName || evt.name || 'Hotspot Host',
            48,
            'Hotspot Host'
          );
          this.connectedPeers.set(evt.address, {
            address: evt.address,
            name: hostDisplayName,
            deviceId: raw.payload.hostDeviceId,
          });
          this.sessionRoster = [
            {
              deviceId: raw.payload.hostDeviceId,
              name: hostDisplayName,
              role: 'HOST',
              downloadPct: 100,
              readyState: DEVICE_READY_STATES.READY,
              rttMs: 0,
            },
            {
              deviceId: this.security.localDeviceId,
              name: this.localDeviceName,
              role: 'CLIENT',
              downloadPct: 0,
              readyState: DEVICE_READY_STATES.IDLE,
              rttMs: 0,
            },
          ];

          const transport = this.getTransport();
          const hostIp = String(evt.address || '').split(':')[0];
          const initMono = await transport.getMonotonicMs?.().catch(() => null);
          if (initMono) this.clockSync.anchorNativeMonotonicMs(initMono);
          await this.outputLatency.refreshHardwareEstimate().catch(() => {});

          this.clockSync.startSyncLoop(async (_t0, seqNum) => {
            if (this.status !== 'CONNECTED') return;
            this.udpPingsWithoutPong += 1;
            // Dedicated native CLOCK_MONOTONIC UDP binary socket only (never TCP for clock sync)
            await transport
              .sendUdpClockPing?.(hostIp, SYNC_CONFIG.clockSyncUdpPort, seqNum)
              .catch(() => false);
          });

          const initial = raw.payload.initialState;
          if (initial?.track) {
            const safeTrack =
              initial.track.externalSource === 'TEST_IMPULSE'
                ? { ...initial.track, playbackUrl: 'pcm://sync-test-impulse' }
                : mediaSafety.sanitizeTrack(initial.track, { filterRingtones: false });
            if (safeTrack) {
              this.stageSeq = Math.max(this.stageSeq + 1, Number(initial.stageSeq) || 1);
              this.clientStartedStageSeq = 0;
              if (initial.isPlaying) {
                const hasHostMono = Number.isFinite(Number(initial.hostEpochMs));
                const anchorMs = Number.isFinite(Number(initial.anchorPositionMs))
                  ? Number(initial.anchorPositionMs)
                  : Math.max(0, Math.round((initial.positionSec || 0) * 1000));
                this.deferredStartPayload = {
                  track: safeTrack,
                  stageSeq: this.stageSeq,
                  isPlaying: true,
                  anchorPositionMs: anchorMs,
                  hostEpochMs: hasHostMono ? Number(initial.hostEpochMs) : null,
                  hostSentEpochMs: hasHostMono ? Number(initial.hostEpochMs) : null,
                  targetStartEpochMs: null,
                };
              }
              this.stageClientTrack(safeTrack, this.stageSeq, evt.address);
            }
          } else {
            this.requestHostSyncState(evt.address).catch(() => {});
          }
          this.emitUiSnapshot({ message: 'Connected to Host Wi-Fi Session' });
          return;
        }
        if (raw?.type === SYNC_PACKET_TYPES.JOIN_REJECT) {
          await this.stopSession();
          this.emitUiSnapshot({ error: raw?.payload?.reason || 'Join request rejected by Host' });
          return;
        }
      } catch {
        // Ignore invalid join frames
      }
    }

    const verified = this.security.parseAndVerifyInbound(evt.payload, evt.address);
    if (!verified.ok) {
      this.emitUiSnapshot({ securityAlert: verified.reason });
      return;
    }

    const pkt = verified.packet;
    if (this.status === 'HOSTING') {
      await this.handleHostPacket(pkt, evt.address, evt.name, recvEpochMs);
    } else if (this.status === 'CONNECTED') {
      await this.handleClientPacket(pkt, evt.address, recvEpochMs);
    }
  }

  async handleHostPacket(pkt, address, peerName, recvEpochMs = Date.now()) {
    if (!pkt || !address) return;
    const payload = pkt.payload && typeof pkt.payload === 'object' ? pkt.payload : {};
    const transport = this.getTransport();
    if (pkt.type === SYNC_PACKET_TYPES.JOIN_REQUEST) {
      const attempts = this.failedPinAttempts.get(address) || 0;
      if (attempts >= 5) {
        this.security.blockPeer(address, pkt.senderId);
        await transport.disconnectPeer(address).catch(() => {});
        return;
      }

      if (String(pkt.payload?.pairingPin || '') !== this.security.pairingPin) {
        this.failedPinAttempts.set(address, attempts + 1);
        const rej = JSON.stringify({
          v: 1,
          sessionId: '',
          senderId: this.security.hostDeviceId,
          role: 'HOST',
          seq: ++this.security.outboundSeq,
          ts: Date.now(),
          nonce: `rej-${Date.now()}`,
          type: SYNC_PACKET_TYPES.JOIN_REJECT,
          payload: { reason: 'Incorrect pairing PIN.' },
        });
        await transport.sendPacketToPeer(address, rej).catch(() => {});
        return;
      }

      this.pendingPeers.set(address, {
        address,
        deviceId: pkt.senderId,
        deviceName: mediaSafety.sanitizeText(pkt.payload?.deviceName || peerName || 'Device', 48, 'Device'),
        requestedAt: Date.now(),
      });
      if (this.security.isDeviceTrusted?.(pkt.senderId)) {
        await this.approvePendingPeer(address);
        this.recordDiagnosticLog('REJOIN', `Auto-approved returning peer ${peerName || address}`);
      } else {
        this.emitUiSnapshot({ message: `Approval requested: ${peerName || 'Device'}` });
      }
      return;
    }

    if (!this.security.isPeerApproved(address)) {
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.CLOCK_PING) {
      const t1 = await transport.getMonotonicMs?.().catch(() => recvEpochMs);
      const t2 = await transport.getMonotonicMs?.().catch(() => Date.now());
      const pong = this.security.signPacket(SYNC_PACKET_TYPES.CLOCK_PONG, {
        t0: pkt.payload?.t0 ?? pkt.payload?.t1 ?? t1,
        t1,
        t2,
      });
      await transport.sendPacketToPeer(address, pong).catch(() => {});
    } else if (pkt.type === SYNC_PACKET_TYPES.BUFFER_STATUS) {
      const peer = this.connectedPeers.get(address);
      if (peer) {
        peer.bufferState = pkt.payload?.isBuffering ? 'BUFFERING' : 'READY';
        this.connectedPeers.set(address, peer);
        this.emitUiSnapshot();
      }
    } else if (pkt.type === SYNC_PACKET_TYPES.SYNC_PROGRESS) {
      const peer = this.connectedPeers.get(address);
      if (!peer) return;

      const pct = pkt.payload.downloadPct;
      const state = pkt.payload.readyState;
      this.connectedPeers.set(address, {
        ...peer,
        downloadPct: pct,
        readyState: state,
        rttMs: Number.isFinite(pkt.payload.rttMs) ? pkt.payload.rttMs : peer.rttMs,
        p95RttMs: Number.isFinite(pkt.payload.p95RttMs) ? pkt.payload.p95RttMs : peer.p95RttMs || peer.rttMs,
        outputLatencyMs: Number.isFinite(pkt.payload.outputLatencyMs)
          ? pkt.payload.outputLatencyMs
          : peer.outputLatencyMs || 0,
        skewPpm: Number.isFinite(pkt.payload.skewPpm) ? pkt.payload.skewPpm : peer.skewPpm || 0,
        clockOffsetMs: Number.isFinite(pkt.payload.clockOffsetMs)
          ? pkt.payload.clockOffsetMs
          : peer.clockOffsetMs || 0,
        driftMs: Number.isFinite(pkt.payload.driftMs) ? pkt.payload.driftMs : peer.driftMs,
        lastAction: pkt.payload.lastAction || peer.lastAction || state,
        engineName: pkt.payload.engineName || peer.engineName || '',
        cacheKey: pkt.payload.cacheKey || peer.cacheKey || '',
        bytesWritten: Number.isFinite(pkt.payload.bytesWritten) ? pkt.payload.bytesWritten : peer.bytesWritten || 0,
        expectedBytes: Number.isFinite(pkt.payload.expectedBytes) ? pkt.payload.expectedBytes : peer.expectedBytes || -1,
        chunkPort: pkt.payload.chunkPort || peer.chunkPort || 47834,
        chunkSource: pkt.payload.chunkSource || peer.chunkSource || '',
        peerChunksReceived: Number.isFinite(pkt.payload.peerChunksReceived)
          ? pkt.payload.peerChunksReceived
          : peer.peerChunksReceived || 0,
        bufferState: state === DEVICE_READY_STATES.DOWNLOADING ? `CACHING ${pct}%` : state,
        errorMessage: pkt.payload.errorMessage || '',
      });
      this.syncNativePeerChunks(this.buildHostRosterList());
      this.emitUiSnapshot();
      const important = state !== DEVICE_READY_STATES.DOWNLOADING || pct >= 100 || pct % 8 === 0;
      await this.broadcastHostRoster(important);
      await this.evaluateHostBarrier(this.stageSeq, false);
    } else if (pkt.type === SYNC_PACKET_TYPES.SYNC_STATE_REQ) {
      await this.sendHostStateSnapshotToPeer(address);
    } else if (pkt.type === SYNC_PACKET_TYPES.PEER_LEAVE) {
      const removed = this.connectedPeers.get(address);
      this.connectedPeers.delete(address);
      this.pendingPeers.delete(address);
      await transport.disconnectPeer(address).catch(() => {});
      await this.broadcastHostRoster(true);
      await this.evaluateHostBarrier(this.stageSeq, false);
      this.emitUiSnapshot({ message: `${removed?.name || peerName || 'Device'} closed app and left session` });
    }
  }

  async sendHostStateSnapshotToPeer(address) {
    if (this.status !== 'HOSTING' || !address) return;
    const snap =
      (await this.playerCallbacks?.getLivePlaybackState?.().catch(() => null)) ||
      this.playerCallbacks?.getCurrentPlaybackState?.() ||
      null;
    const activeTrack = snap?.track || this.lastActiveTrack;
    if (!activeTrack) return;

    const transport = this.getTransport();
    const leanTrack = this.compactSyncTrack(activeTrack);
    const isTestImpulse = leanTrack?.externalSource === 'TEST_IMPULSE';
    const hostMonoNow = snap?.sampleEpochMs || this.clockSync.getLocalMonotonicMs();

    if (snap?.isPlaying) {
      const hostAudibleMs = Math.max(
        0,
        Math.round((snap.positionSec || 0) * 1000 - this.outputLatency.getTotalOutputLatencyMs())
      );
      const startPkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_START, {
        track: leanTrack,
        isTestImpulse,
        stageSeq: this.stageSeq || 1,
        anchorPositionMs: hostAudibleMs,
        hostEpochMs: hostMonoNow,
        hostSentEpochMs: hostMonoNow,
        targetStartEpochMs: hostMonoNow,
        leadTimeMs: this.lastScheduledLeadMs || 0,
      });
      await transport.sendPacketToPeer(address, startPkt).catch(() => {});
    } else if (this.lastActiveTrack) {
      const stagePkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_STAGE, {
        track: leanTrack,
        isTestImpulse,
        stageSeq: this.stageSeq || 1,
        hostEpochMs: hostMonoNow,
      });
      await transport.sendPacketToPeer(address, stagePkt).catch(() => {});
    }
    await this.broadcastHostRoster(true);
  }

  async requestHostSyncState(hostAddress = this.hostAddress) {
    if (this.status !== 'CONNECTED' || !hostAddress) return;
    const pkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_STATE_REQ, {
      stageSeq: this.stageSeq,
    });
    await this.getTransport().sendPacketToPeer(hostAddress, pkt).catch(() => {});
  }

  async sendClientProgress(hostAddress, trackId, downloadPct, readyState, errorMessage = '', force = false) {
    if (this.status !== 'CONNECTED' || !hostAddress) return;
    const now = Date.now();
    if (!force && readyState === DEVICE_READY_STATES.DOWNLOADING && now - (this.lastClientProgressTs || 0) < 280) {
      return;
    }
    this.lastClientProgressTs = now;

    this.localSyncStatus = {
      ...this.localSyncStatus,
      downloadPct,
      readyState,
      errorMessage,
    };
    this.emitUiSnapshot();

    const cacheSnap = this.trackCache.getSnapshot();
    const pkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_PROGRESS, {
      trackId: String(trackId || ''),
      downloadPct,
      readyState,
      errorMessage,
      rttMs: this.clockSync.getRttMs(),
      p95RttMs: this.clockSync.getP95RttMs(),
      outputLatencyMs: this.outputLatency.getTotalOutputLatencyMs(),
      skewPpm: this.clockSync.getSkewPpm(),
      clockOffsetMs: Math.round(this.clockSync.getOffsetMs() * 10) / 10,
      driftMs: this.driftController.lastDriftMs,
      lastAction: this.driftController.lastAction,
      engineName: audioManager.getActiveEngineName(),
      cacheKey: cacheSnap.cacheKey || '',
      bytesWritten: cacheSnap.bytesWritten || 0,
      expectedBytes: cacheSnap.expectedBytes || -1,
      chunkPort: 47834,
      chunkSource: cacheSnap.chunkSource || 'OWN_INTERNET',
      peerChunksReceived: cacheSnap.peerChunksReceived || 0,
    });
    await this.getTransport().sendPacketToPeer(hostAddress, pkt).catch(() => {});
  }

  async stageClientTrack(track, seq, hostAddress, expectedSha256 = null) {
    if (!track || this.status !== 'CONNECTED') return;

    this.isPreparingClientTrack = true;
    this.nowPlaying = {
      id: track.id,
      title: track.title,
      artistName: track.artistName,
      albumArtUrl: track.albumArtUrl || null,
      stateLabel: 'CACHING',
    };
    await this.sendClientProgress(hostAddress, track.id, 0, DEVICE_READY_STATES.DOWNLOADING, '', true);

    try {
      const isTestImpulse = track.externalSource === 'TEST_IMPULSE';
      const localUri = isTestImpulse
        ? 'pcm://sync-test-impulse'
        : await this.trackCache.stageTrack(track, seq, {
            expectedSha256,
            onProgress: (pct, st) => {
              if (this.status !== 'CONNECTED' || this.stageSeq !== seq) return;
              // Hold READY until buffer pre-warm & PCM decode finish below
              const effectiveState =
                st === DEVICE_READY_STATES.READY
                  ? DEVICE_READY_STATES.DECODING
                  : st;
              const effectivePct =
                effectiveState === DEVICE_READY_STATES.DOWNLOADING ? Math.min(99, pct) : pct;
              this.sendClientProgress(hostAddress, track.id, effectivePct, effectiveState, '', effectiveState === DEVICE_READY_STATES.DECODING);
            },
            onBackgroundProgress: (pct, completed) => {
              if (this.status !== 'CONNECTED' || this.stageSeq !== seq) return;
              const nextState =
                this.localSyncStatus.readyState === DEVICE_READY_STATES.PLAYING
                  ? DEVICE_READY_STATES.PLAYING
                  : DEVICE_READY_STATES.READY;
              const finalPct = Math.max(this.localSyncStatus.downloadPct || 0, pct);
              this.sendClientProgress(
                hostAddress,
                track.id,
                finalPct,
                nextState,
                '',
                completed || finalPct % 10 === 0
              );
            },
          });

      if (this.status !== 'CONNECTED' || this.stageSeq !== seq || !localUri) {
        if (this.stageSeq === seq) this.isPreparingClientTrack = false;
        return;
      }

      if (!this.clientCachedTracks) this.clientCachedTracks = new Map();
      this.clientCachedTracks.set(String(track.id), localUri);

      const decodePct = isTestImpulse
        ? 100
        : Math.max(SYNC_CONFIG.syncStartThresholdPct || 100, this.trackCache.getSnapshot().downloadPct || 100);
      await this.sendClientProgress(hostAddress, track.id, decodePct, DEVICE_READY_STATES.DECODING, '', true);

      await this.playerCallbacks?.onSyncPrepareLocalTrack?.(track, localUri, { role: 'CLIENT' });
      if (this.status !== 'CONNECTED' || this.stageSeq !== seq) return;

      const liveTele = await this.playerCallbacks?.getLivePlaybackState?.().catch(() => null);
      if (liveTele?.outputLatencyMs) {
        this.outputLatency.updateLiveMeasuredLatency(liveTele.outputLatencyMs, true);
      }
      this.isPreparingClientTrack = false;
      // Gate scheduling until clock confidence unlocks (std-dev < 2ms, >= 6 clean UDP samples) up to max gate cap
      const checkConfident = () =>
        typeof this.clockSync.hasConfidence === 'function'
          ? this.clockSync.hasConfidence()
          : this.clockSync.hasConverged();
      if (!checkConfident()) {
        const deadlineMs = Date.now() + Math.max(250, SYNC_CONFIG.clockConfidenceGateMaxWaitMs || 1200);
        while (
          !checkConfident() &&
          Date.now() < deadlineMs &&
          this.status === 'CONNECTED' &&
          this.stageSeq === seq
        ) {
          await new Promise((r) => setTimeout(r, 30));
        }
      }
      if (this.status !== 'CONNECTED' || this.stageSeq !== seq) return;

      const cacheSnap = this.trackCache.getSnapshot();
      const readyPct = isTestImpulse
        ? 100
        : Math.max(SYNC_CONFIG.syncStartThresholdPct || 100, cacheSnap.downloadPct || this.localSyncStatus.downloadPct || 100);
      await this.sendClientProgress(hostAddress, track.id, readyPct, DEVICE_READY_STATES.READY, '', true);

      const deferred = this.deferredStartPayload;
      if (deferred && String(deferred.track?.id) === String(track.id)) {
        this.deferredStartPayload = null;
        if (deferred.isPlaying !== false) {
          await this.executeClientCachedStart(track, localUri, deferred, hostAddress);
        }
      } else {
        // Ask Host for active timeline snapshot so late-ready devices never stay stuck waiting
        this.requestHostSyncState(hostAddress).catch(() => {});
      }
    } catch (err) {
      if (this.stageSeq === seq) this.isPreparingClientTrack = false;
      if (this.status !== 'CONNECTED' || this.stageSeq !== seq) return;
      await this.sendClientProgress(
        hostAddress,
        track.id,
        0,
        DEVICE_READY_STATES.ERROR,
        err?.message || 'Download error',
        true
      );
    }
  }

  async executeClientCachedStart(track, localUri, payload, hostAddress) {
    if (!track || !localUri || this.status !== 'CONNECTED') return;
    const anchorPositionMs = Number(payload?.anchorPositionMs) || 0;
    const startAtHostMs = payload?.targetStartEpochMs ?? payload?.hostEpochMs;
    const plan = this.timelineScheduler.resolveExecutionPlan({
      targetHostStartEpochMs: startAtHostMs,
      hostSentEpochMs: payload.hostSentEpochMs ?? payload.hostEpochMs ?? null,
      anchorPositionMs,
      durationMs: Number(track.durationMs) || 0,
    });

    if (payload.leadTimeMs) {
      this.lastScheduledLeadMs = Number(payload.leadTimeMs) || 0;
      this.timelineScheduler.lastLeadTimeMs = this.lastScheduledLeadMs;
    }

    this.clientStartedStageSeq = Number(payload.stageSeq) || this.stageSeq || 1;
    this.activeSyncRate = 1.0;
    this.wasClientBuffering = false;
    this.trackCache.markPlaying();
    this.recordDiagnosticLog(
      'START',
      plan.mode === 'SCHEDULED'
        ? `Armed "${track.title}" (wait ${plan.waitMs}ms, offset ${Math.round(this.clockSync.getOffsetMs())}ms)`
        : `Catch-up playback (${plan.lateByMs}ms elapsed) -> seek ${plan.startPositionSec.toFixed(2)}s`
    );

    this.nowPlaying = {
      id: track.id,
      title: track.title,
      artistName: track.artistName,
      albumArtUrl: track.albumArtUrl || null,
      stateLabel: 'PLAYING',
    };
    const startPct =
      track.externalSource === 'TEST_IMPULSE'
        ? 100
        : Math.max(
            SYNC_CONFIG.syncStartThresholdPct || 30,
            this.trackCache.getSnapshot().downloadPct || this.localSyncStatus.downloadPct || 30
          );
    await this.sendClientProgress(hostAddress, track.id, startPct, DEVICE_READY_STATES.PLAYING, '', true);

    if (this.playerCallbacks?.onSyncStartCachedTrack) {
      try {
        await this.playerCallbacks.onSyncStartCachedTrack(
          track,
          localUri,
          plan.startPositionSec,
          plan.waitMs,
          plan
        );
      } catch (err) {
        this.recordDiagnosticLog('RECOVERY', `Playback start recovered cleanly: ${err?.message || 'retry'}`);
      }
    } else if (this.playerCallbacks?.onSyncPlayTrack) {
      try {
        await this.playerCallbacks.onSyncPlayTrack(
          { ...track, playbackUrl: localUri },
          plan.startPositionSec,
          true
        );
      } catch (err) {
        this.recordDiagnosticLog('RECOVERY', `Playback fallback recovered: ${err?.message || 'retry'}`);
      }
    }
  }

  async applyClientDriftResult(evalRes, trackId, hostAddress) {
    if (!evalRes) return;

    if (evalRes.shouldSeek) {
      this.activeSyncRate = 1.0;
      await this.playerCallbacks?.onSyncRateAdjust?.(1.0);
      await this.playerCallbacks?.onSyncSeek?.(evalRes.targetPositionSec);
      this.recordDiagnosticLog(
        'RESYNC',
        `Hard seek -> ${evalRes.targetPositionSec.toFixed(2)}s (drift ${evalRes.driftMs}ms)`
      );
    } else {
      const nextRate = Number(evalRes.rateNudge || 1.0);
      if (Math.abs(nextRate - this.activeSyncRate) > 0.0005) {
        this.activeSyncRate = nextRate;
        await this.playerCallbacks?.onSyncRateAdjust?.(nextRate);
        this.recordDiagnosticLog(
          nextRate === 1.0 ? 'LOCK' : 'TRIM',
          nextRate === 1.0
            ? `Settled inside <=${SYNC_CONFIG.hysteresisStopMs}ms hysteresis (drift ${evalRes.driftMs}ms) -> 1.0x`
            : `PI trim ${nextRate.toFixed(4)}x (drift ${evalRes.driftMs}ms)`
        );
      }
    }

    const now = Date.now();
    if (now - this.lastTelemetryReportTs >= 3000 && trackId && hostAddress) {
      this.lastTelemetryReportTs = now;
      const pctNow = Math.max(
        SYNC_CONFIG.syncStartThresholdPct || 30,
        this.trackCache.getSnapshot().downloadPct || this.localSyncStatus.downloadPct || 30
      );
      this.sendClientProgress(hostAddress, trackId, pctNow, DEVICE_READY_STATES.PLAYING, '', true).catch(
        () => {}
      );
    }
    if (now - this.lastTelemetryLogTs >= 800) {
      this.lastTelemetryLogTs = now;
      this.emitUiSnapshot();
    }
  }

  async handleClientPacket(pkt, hostAddress, recvEpochMs = Date.now()) {
    if (pkt.type === SYNC_PACKET_TYPES.CLOCK_PONG) {
      const t3Mono = await this.getTransport().getMonotonicMs?.().catch(() => recvEpochMs);
      const sample = this.clockSync.recordSample(
        pkt.payload?.t0 ?? pkt.payload?.t1 ?? t3Mono,
        pkt.payload?.t1 ?? pkt.payload?.t2 ?? t3Mono,
        pkt.payload?.t2 ?? pkt.payload?.t3 ?? t3Mono,
        t3Mono,
        { transportType: 'TCP_FALLBACK' }
      );
      if (sample.sampleCount === 1 || sample.sampleCount === 24 || sample.sampleCount % 8 === 0) {
        this.recordDiagnosticLog(
          'CLOCK_TCP',
          `theta=${sample.clockOffsetMs}ms skew=${sample.skewPpm}ppm rtt=${sample.rttMs}ms (min25% ${sample.acceptedSampleCount}/${sample.sampleCount})`
        );
      }
      this.emitUiSnapshot();
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.HOST_KICK || pkt.type === SYNC_PACKET_TYPES.HOST_END) {
      const msg =
        pkt.type === SYNC_PACKET_TYPES.HOST_END
          ? 'Host closed the app — session ended.'
          : 'Host removed this device from session.';
      this.explicitStopRequested = true;
      await this.playerCallbacks?.onSyncSetPlaying?.(false).catch(() => {});
      await this.stopSession();
      this.emitUiSnapshot({ error: msg });
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_ROSTER) {
      this.sessionRoster = Array.isArray(pkt.payload?.devices) ? pkt.payload.devices : [];
      if (pkt.payload?.nowPlaying) {
        this.nowPlaying = pkt.payload.nowPlaying;
      }
      if ('preselectedNext' in (pkt.payload || {})) {
        this.preselectedNext = pkt.payload.preselectedNext || null;
      }
      this.syncNativePeerChunks(this.sessionRoster);
      this.emitUiSnapshot();
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_PREFETCH && pkt.payload?.track) {
      const nextTrack = pkt.payload.track;
      if (pkt.payload.isPreselectedNext) {
        this.preselectedNext = {
          track: nextTrack,
          hostReadyState: 'PRELOADING',
          updatedAtMs: Date.now(),
        };
        this.emitUiSnapshot();
      }
      this.trackCache
        .prefetchTrack(nextTrack)
        .then(() => {
          if (
            pkt.payload?.isPreselectedNext &&
            String(this.preselectedNext?.track?.id || '') === String(nextTrack.id)
          ) {
            this.preselectedNext = {
              ...this.preselectedNext,
              hostReadyState: 'READY',
              updatedAtMs: Date.now(),
            };
            this.emitUiSnapshot();
          }
        })
        .catch(() => {});
      this.playerCallbacks?.onSyncPrefetch?.(nextTrack);
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_STAGE && pkt.payload?.track) {
      this.timelineScheduler.cancelScheduled();
      this.stageSeq = pkt.payload.stageSeq || this.stageSeq + 1;
      this.clientStartedStageSeq = 0;
      this.deferredStartPayload = null;
      await this.stageClientTrack(
        pkt.payload.track,
        this.stageSeq,
        hostAddress,
        pkt.payload.trackSha256 || null
      );
      return;
    }

    const localState =
      (await this.playerCallbacks?.getLivePlaybackState?.().catch(() => null)) ||
      this.playerCallbacks?.getCurrentPlaybackState?.() ||
      {};

    if (
      (pkt.type === SYNC_PACKET_TYPES.SYNC_START || pkt.type === SYNC_PACKET_TYPES.SYNC_PREPARE) &&
      pkt.payload?.track
    ) {
      const track = pkt.payload.track;
      const localUri =
        track.externalSource === 'TEST_IMPULSE'
          ? 'pcm://sync-test-impulse'
          : await this.trackCache.getCachedUri(track);

      if (localUri && !this.isPreparingClientTrack) {
        await this.executeClientCachedStart(track, localUri, pkt.payload, hostAddress);
      } else {
        this.deferredStartPayload = { ...pkt.payload, isPlaying: true };
        if (
          !this.isPreparingClientTrack &&
          this.localSyncStatus.readyState !== DEVICE_READY_STATES.DOWNLOADING
        ) {
          this.stageSeq = pkt.payload.stageSeq || this.stageSeq + 1;
          this.clientStartedStageSeq = 0;
          this.stageClientTrack(track, this.stageSeq, hostAddress);
        }
      }
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_PLAY && pkt.payload?.track) {
      const track = pkt.payload.track;
      const expectedSeq = Number(pkt.payload.stageSeq) || this.stageSeq || 1;
      const isSameStarted =
        localState.track &&
        String(localState.track.id) === String(track.id) &&
        this.clientStartedStageSeq === expectedSeq;
      if (!isSameStarted) {
        const localUri =
          track.externalSource === 'TEST_IMPULSE'
            ? 'pcm://sync-test-impulse'
            : await this.trackCache.getCachedUri(track);
        if (
          localUri &&
          !this.isPreparingClientTrack &&
          this.localSyncStatus.readyState !== DEVICE_READY_STATES.DOWNLOADING
        ) {
          await this.executeClientCachedStart(track, localUri, pkt.payload, hostAddress);
        } else {
          this.deferredStartPayload = { ...pkt.payload, isPlaying: true };
          if (
            !this.isPreparingClientTrack &&
            this.localSyncStatus.readyState !== DEVICE_READY_STATES.DOWNLOADING
          ) {
            this.stageSeq = expectedSeq;
            this.clientStartedStageSeq = 0;
            this.stageClientTrack(track, this.stageSeq, hostAddress);
          }
        }
      } else {
        const execPlan = pkt.payload.targetStartEpochMs
          ? this.timelineScheduler.resolveExecutionPlan({
              targetHostStartEpochMs: pkt.payload.targetStartEpochMs,
              hostSentEpochMs: pkt.payload.hostSentEpochMs ?? null,
              anchorPositionMs: pkt.payload.anchorPositionMs || 0,
              durationMs: Number(track.durationMs) || 0,
            })
          : null;
        if (execPlan) {
          await this.playerCallbacks?.onSyncScheduleResume?.({
            seekSec: execPlan.startPositionSec,
            armMonoMs: execPlan.armMonoMs,
            delayMs: execPlan.waitMs,
          });
        } else {
          await this.playerCallbacks?.onSyncSetPlaying?.(true);
          const evalRes = this.driftController.evaluate({
            anchorPositionMs: pkt.payload.anchorPositionMs || 0,
            hostEpochMs: pkt.payload.hostEpochMs || recvEpochMs,
            actualPositionMs: (localState.positionSec || 0) * 1000,
            outputLatencyMs: this.outputLatency.getTotalOutputLatencyMs(),
            isBuffering: Boolean(localState.isBuffering),
            nowLocalMs: localState.sampleEpochMs || this.clockSync.getLocalMonotonicMs(),
          });
          await this.applyClientDriftResult(evalRes, track.id, hostAddress);
        }
      }
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_PAUSE) {
      this.timelineScheduler.cancelScheduled();
      if (this.deferredStartPayload) {
        this.deferredStartPayload = { ...this.deferredStartPayload, isPlaying: false };
      }
      if (this.nowPlaying) {
        this.nowPlaying = { ...this.nowPlaying, stateLabel: 'PAUSED' };
      }
      this.activeSyncRate = 1.0;
      await this.playerCallbacks?.onSyncRateAdjust?.(1.0);
      const localLatMs = this.outputLatency.getTotalOutputLatencyMs();
      const targetFreezeSec =
        Number.isFinite(Number(pkt.payload?.anchorPositionMs))
          ? Math.max(0, (Number(pkt.payload.anchorPositionMs) + localLatMs) / 1000)
          : null;
      if (pkt.payload?.targetStartEpochMs && this.playerCallbacks?.onSyncSchedulePause) {
        const execPlan = this.timelineScheduler.resolveExecutionPlan({
          targetHostStartEpochMs: pkt.payload.targetStartEpochMs,
          hostSentEpochMs: pkt.payload.hostSentEpochMs ?? null,
          anchorPositionMs: Number(pkt.payload.anchorPositionMs) || 0,
        });
        await this.playerCallbacks.onSyncSchedulePause({
          seekSec: targetFreezeSec,
          delayMs: execPlan.waitMs,
        });
      } else {
        await this.playerCallbacks?.onSyncSetPlaying?.(false);
        if (targetFreezeSec !== null) {
          await this.playerCallbacks?.onSyncSeek?.(targetFreezeSec).catch(() => {});
        }
      }
      this.emitUiSnapshot();
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_SEEK) {
      const targetAudibleSec = Math.max(0, (pkt.payload?.anchorPositionMs || 0) / 1000);
      const localWriteSec =
        targetAudibleSec + this.outputLatency.getTotalOutputLatencyMs() / 1000;
      this.activeSyncRate = 1.0;
      await this.playerCallbacks?.onSyncRateAdjust?.(1.0);
      if (pkt.payload?.targetStartEpochMs && this.playerCallbacks?.onSyncScheduleSeek) {
        const execPlan = this.timelineScheduler.resolveExecutionPlan({
          targetHostStartEpochMs: pkt.payload.targetStartEpochMs,
          hostSentEpochMs: pkt.payload.hostSentEpochMs ?? null,
          anchorPositionMs: pkt.payload.anchorPositionMs || 0,
        });
        await this.playerCallbacks.onSyncScheduleSeek({
          seekSec: localWriteSec,
          isPlaying: Boolean(pkt.payload.isPlaying),
          armMonoMs: execPlan.armMonoMs,
          delayMs: execPlan.waitMs,
        });
        this.recordDiagnosticLog('SEEK', `Scheduled seek -> ${localWriteSec.toFixed(2)}s (wait ${execPlan.waitMs}ms)`);
      } else {
        const rttLeadSec = Math.min(0.05, (this.clockSync.getRttMs() || 10) / 2000);
        await this.playerCallbacks?.onSyncSeek?.(localWriteSec + rttLeadSec);
        this.recordDiagnosticLog('SEEK', `Host seek -> ${(localWriteSec + rttLeadSec).toFixed(2)}s`);
      }
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_HEARTBEAT && pkt.payload?.track) {
      const track = pkt.payload.track;
      if (localState?.outputLatencyMs) {
        this.outputLatency.updateLiveMeasuredLatency(localState.outputLatencyMs, true);
      }
      const expectedSeq = Number(pkt.payload.stageSeq) || this.stageSeq || 1;
      const isSameStarted =
        localState.track &&
        String(localState.track.id) === String(track.id) &&
        this.clientStartedStageSeq === expectedSeq;

      if (!isSameStarted) {
        if (pkt.payload.isPlaying) {
          this.deferredStartPayload = { ...pkt.payload, isPlaying: true };
        } else if (this.deferredStartPayload) {
          this.deferredStartPayload = { ...this.deferredStartPayload, isPlaying: false };
        }
        if (
          !this.isPreparingClientTrack &&
          this.localSyncStatus.readyState !== DEVICE_READY_STATES.DOWNLOADING &&
          this.localSyncStatus.readyState !== DEVICE_READY_STATES.ERROR
        ) {
          const localUri =
            track.externalSource === 'TEST_IMPULSE'
              ? 'pcm://sync-test-impulse'
              : await this.trackCache.getCachedUri(track);
          if (localUri && pkt.payload.isPlaying && this.localSyncStatus.readyState === DEVICE_READY_STATES.READY) {
            await this.executeClientCachedStart(track, localUri, pkt.payload, hostAddress);
          } else if (!localUri || this.localSyncStatus.readyState === DEVICE_READY_STATES.IDLE) {
            this.stageSeq = expectedSeq;
            this.clientStartedStageSeq = 0;
            this.stageClientTrack(track, this.stageSeq, hostAddress);
          }
        }
        return;
      }

      const isBuffering = Boolean(localState.isBuffering);
      const recoveredFromBuffering = this.wasClientBuffering && !isBuffering;
      const resumedFromPause =
        Boolean(pkt.payload.isPlaying) && !Boolean(localState.isPlaying) && !isBuffering;
      this.wasClientBuffering = isBuffering;

      if (Boolean(pkt.payload.isPlaying) !== Boolean(localState.isPlaying) && !isBuffering) {
        // Avoid preempting native/scheduled start timer while waiting inside initial arm lead
        if (!this.timelineScheduler.pendingTimer || !pkt.payload.isPlaying) {
          await this.playerCallbacks?.onSyncSetPlaying?.(Boolean(pkt.payload.isPlaying));
        }
      }

      if (pkt.payload.isPlaying) {
        const fgRecovery = Boolean(this.pendingForegroundHardResync);
        this.pendingForegroundHardResync = false;
        const evalRes = this.driftController.evaluate({
          anchorPositionMs: pkt.payload.anchorPositionMs || 0,
          hostEpochMs: pkt.payload.hostEpochMs || recvEpochMs,
          actualPositionMs: (localState.positionSec || 0) * 1000,
          outputLatencyMs: this.outputLatency.getTotalOutputLatencyMs(),
          isBuffering,
          forceHardResync: recoveredFromBuffering || resumedFromPause || fgRecovery,
          nowLocalMs: localState.sampleEpochMs || this.clockSync.getLocalMonotonicMs(),
        });
        await this.applyClientDriftResult(evalRes, track.id, hostAddress);
      } else {
        this.activeSyncRate = 1.0;
        await this.playerCallbacks?.onSyncRateAdjust?.(1.0);
      }
    }
  }

  scheduleClientReconnect() {
    if (this.reconnectTimer || this.explicitStopRequested || !this.lastJoinParams) return;
    this.reconnectAttempts += 1;
    this.status = 'RECONNECTING';
    const delayMs = Math.min(6000, 800 * Math.pow(2, this.reconnectAttempts - 1));
    this.recordDiagnosticLog('KEEPALIVE', `Background link blip; reconnecting (#${this.reconnectAttempts})...`);
    this.emitUiSnapshot({ message: `Reconnecting to Host (#${this.reconnectAttempts})...` });
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.attemptClientReconnect();
    }, delayMs);
  }

  async attemptClientReconnect() {
    if (this.explicitStopRequested || !this.lastJoinParams) return;
    const { hostAddress, pairingPin } = this.lastJoinParams;
    try {
      const transport = this.getTransport();
      const targetAddr = String(hostAddress || '').trim();
      const normalizedEndpoint = targetAddr.includes(':') ? targetAddr : `${targetAddr}:47831`;
      this.hostAddress = normalizedEndpoint;
      this.hostEndpoint = normalizedEndpoint;
      this.security.configureClientSession({
        sessionId: '',
        sessionSecret: '',
        hostDeviceId: '',
        pairingPin: String(pairingPin || '').trim(),
      });
      this.status = 'CONNECTING';
      await transport.connectToHost(normalizedEndpoint);
      const joinFrame = JSON.stringify({
        v: 1,
        sessionId: '',
        senderId: this.security.localDeviceId,
        role: 'CLIENT',
        seq: 1,
        ts: Date.now(),
        nonce: `rejoin-${Date.now()}`,
        type: SYNC_PACKET_TYPES.JOIN_REQUEST,
        payload: {
          deviceName: this.localDeviceName,
          pairingPin: String(pairingPin || '').trim(),
        },
      });
      await transport.sendPacketToPeer(normalizedEndpoint, joinFrame);
    } catch {
      if (!this.explicitStopRequested && this.reconnectAttempts < (SYNC_CONFIG.reconnectMaxAttempts || 4)) {
        this.scheduleClientReconnect();
      } else {
        await this.stopSession();
        this.emitUiSnapshot({ message: 'Host connection ended' });
      }
    }
  }

  async stopSession() {
    this.explicitStopRequested = true;
    const prevStatus = this.status;
    const prevHostAddr = this.hostAddress;
    if (prevStatus === 'HOSTING' && this.connectedPeers.size > 0) {
      const endPkt = this.security.signPacket(SYNC_PACKET_TYPES.HOST_END, { reason: 'Host ended session' });
      await this.getTransport().broadcastPacket(endPkt).catch(() => {});
    } else if (prevStatus === 'CONNECTED' && prevHostAddr) {
      const leavePkt = this.security.signPacket(SYNC_PACKET_TYPES.PEER_LEAVE, { reason: 'Listener left session' });
      await this.getTransport().sendPacketToPeer(prevHostAddr, leavePkt).catch(() => {});
    }
    NativeModules?.AirBeatsNative?.configureShutdownSecurity?.('', '', '', '')?.catch?.(() => {});
    this.lastJoinParams = null;
    this.reconnectAttempts = 0;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.clockSync.stopSyncLoop();
    this.timelineScheduler.reset();
    if (this.barrierTimeoutTimer) {
      clearTimeout(this.barrierTimeoutTimer);
      this.barrierTimeoutTimer = null;
    }
    this.status = 'IDLE';
    this.stageSeq = 0;
    this.barrierTriggeredForSeq = 0;
    this.hostReadyCallback = null;
    this.hostCachedLocalUri = null;
    this.deferredStartPayload = null;
    this.sessionRoster = [];
    this.nowPlaying = null;
    this.preselectedNext = null;
    this.hostAddress = '';
    this.hostEndpoint = '';
    this.lastActiveTrack = null;
    this.localSyncStatus = {
      deviceId: this.security.localDeviceId,
      name: this.localDeviceName || 'This Device',
      role: 'NONE',
      downloadPct: 0,
      readyState: DEVICE_READY_STATES.IDLE,
      errorMessage: '',
    };
    this.connectedPeers.clear();
    this.pendingPeers.clear();
    this.failedPinAttempts.clear();
    if (this.clientCachedTracks) this.clientCachedTracks.clear();
    this.security.reset();
    this.clockSync.reset();
    this.driftController.reset();
    this.trackCache.clearAll();
    this.lastScheduledLeadMs = 0;
    this.activeSyncRate = 1.0;
    this.wasClientBuffering = false;
    this.clientStartedStageSeq = 0;
    this.isPreparingClientTrack = false;
    this.udpPingsWithoutPong = 0;
    this.syncDiagnosticsLogs = [];
    await this.playerCallbacks?.onSyncRateAdjust?.(1.0);
    await this.getTransport().stopSession().catch(() => {});
    this.emitUiSnapshot();
  }
}

export const groupSyncService = new GroupSyncEngine('hotspot-wifi');
