import { NativeEventEmitter, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import {
  DEVICE_READY_STATES,
  DriftCompensator,
  SYNC_PACKET_TYPES,
  SessionSecurityManager,
  SyncBarrierEvaluator,
} from '../core/syncProtocol';
import { mediaSafety } from '../utils/mediaSafety';
import { sessionAudioCache } from './sessionAudioCache';

const { AirBeatsNative } = NativeModules;

export async function requestBluetoothPermissions() {
  if (Platform.OS !== 'android') return false;

  try {
    if (Platform.Version >= 31) {
      const perms = [
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE,
      ];
      if (PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION) {
        perms.push(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
      }
      const res = await PermissionsAndroid.requestMultiple(perms);
      return (
        res[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] === PermissionsAndroid.RESULTS.GRANTED &&
        res[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN] === PermissionsAndroid.RESULTS.GRANTED
      );
    }

    const res = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    ]);
    return (
      res[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED ||
      res[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED
    );
  } catch {
    return false;
  }
}

class BluetoothSyncEngine {
  constructor() {
    this.security = new SessionSecurityManager();
    this.drift = new DriftCompensator();
    this.barrier = new SyncBarrierEvaluator();
    this.emitter = AirBeatsNative ? new NativeEventEmitter(AirBeatsNative) : null;
    this.nativeSub = null;
    this.heartbeatTimer = null;
    this.clockPingTimer = null;
    this.playbackScheduleTimer = null;
    this.barrierTimeoutTimer = null;
    this.uiListener = null;
    this.playerCallbacks = null;
    this.connectedPeers = new Map();
    this.pendingPeers = new Map();
    this.discoveredDevices = new Map();
    this.isScanning = false;
    this.lastActiveTrack = null;
    this.nowPlaying = null;
    this.localDeviceName = 'This Device';
    this.stageSeq = 0;
    this.barrierTriggeredForSeq = 0;
    this.hostReadyCallback = null;
    this.sessionRoster = [];
    this.lastRosterBroadcastMs = 0;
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

  getSortedDiscoveredDevices() {
    return Array.from(this.discoveredDevices.values()).sort((a, b) => {
      if (Boolean(a.isAirBeatsHost) !== Boolean(b.isAirBeatsHost)) {
        return a.isAirBeatsHost ? -1 : 1;
      }
      if (Boolean(a.paired) !== Boolean(b.paired)) {
        return a.paired ? -1 : 1;
      }
      return (b.rssi || -100) - (a.rssi || -100);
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
    }));
    const hostEntry = {
      deviceId: this.security.localDeviceId,
      name: this.localDeviceName || 'Host Phone',
      role: 'HOST',
      downloadPct: this.localSyncStatus.downloadPct,
      readyState: this.localSyncStatus.readyState,
      rttMs: 0,
    };
    return [hostEntry, ...peers];
  }

  emitUiSnapshot(extraEvent = null) {
    if (!this.uiListener) return;
    const sessionDevices =
      this.status === 'HOSTING'
        ? this.buildHostRosterList()
        : this.status === 'CONNECTED'
          ? this.sessionRoster
          : [];
    const readySummary = this.barrier.evaluate({
      hostStatus: sessionDevices.find((d) => d.role === 'HOST') || this.localSyncStatus,
      peers: sessionDevices.filter((d) => d.role !== 'HOST'),
    });

    this.uiListener({
      status: this.status,
      credentials: this.security.getSessionCredentials(),
      connectedPeers: Array.from(this.connectedPeers.values()),
      pendingPeers: Array.from(this.pendingPeers.values()),
      discoveredDevices: this.getSortedDiscoveredDevices(),
      isScanning: this.isScanning,
      localSyncStatus: { ...this.localSyncStatus },
      sessionDevices,
      nowPlaying: this.nowPlaying,
      readySummary,
      rttMs: this.drift.rttMs,
      clockOffsetMs: this.drift.clockOffsetMs,
      extraEvent,
    });
  }

  ensureNativeListener() {
    if (!this.emitter || this.nativeSub) return;
    this.nativeSub = this.emitter.addListener('AirBeatsBtEvent', (evt) => {
      this.handleNativeEvent(evt);
    });
  }

  async getDeviceStatus() {
    if (!AirBeatsNative?.getBluetoothState) {
      return {
        available: false,
        enabled: false,
        locationEnabled: true,
        permissionGranted: false,
        deviceName: 'Unsupported',
      };
    }
    return AirBeatsNative.getBluetoothState();
  }

  async promptEnableBluetooth() {
    if (AirBeatsNative?.promptEnableBluetooth) {
      return AirBeatsNative.promptEnableBluetooth();
    }
    return false;
  }

  async openLocationSettings() {
    if (AirBeatsNative?.openLocationSettings) {
      return AirBeatsNative.openLocationSettings();
    }
    return false;
  }

  async requestHostDiscoverable(seconds = 300) {
    if (AirBeatsNative?.requestHostDiscoverable) {
      return AirBeatsNative.requestHostDiscoverable(seconds);
    }
    return false;
  }

  async listPairedDevices() {
    if (!AirBeatsNative?.getPairedDevices) return [];
    const ok = await requestBluetoothPermissions();
    if (!ok) {
      throw new Error('Bluetooth permission denied. Allow Nearby Devices & Location permissions in Android Settings.');
    }
    const list = await AirBeatsNative.getPairedDevices();
    for (const dev of list || []) {
      if (dev?.address) {
        this.upsertDiscoveredDevice({
          address: dev.address,
          name: dev.name,
          rssi: -40,
          paired: true,
          transport: 'PAIRED',
          isAirBeatsHost: false,
          connectable: true,
        });
      }
    }
    this.emitUiSnapshot();
    return list;
  }

  async startDiscovery() {
    if (!AirBeatsNative?.startBluetoothDiscovery) {
      return this.listPairedDevices();
    }
    this.ensureNativeListener();
    const ok = await requestBluetoothPermissions();
    if (!ok) {
      throw new Error('Nearby Devices and Location permissions are required to scan active Bluetooth devices.');
    }
    this.isScanning = true;
    this.emitUiSnapshot();
    try {
      await AirBeatsNative.startBluetoothDiscovery();
    } catch (err) {
      this.isScanning = false;
      this.emitUiSnapshot();
      throw err;
    }
    return this.getSortedDiscoveredDevices();
  }

  async stopDiscovery() {
    this.isScanning = false;
    if (AirBeatsNative?.stopBluetoothDiscovery) {
      await AirBeatsNative.stopBluetoothDiscovery().catch(() => {});
    }
    this.emitUiSnapshot();
  }

  upsertDiscoveredDevice(raw) {
    if (!raw?.address) return;
    const prev = this.discoveredDevices.get(raw.address);
    const cleanName = mediaSafety.sanitizeText(raw.name || prev?.name || 'Bluetooth Device', 48, 'Bluetooth Device');
    const merged = {
      address: raw.address,
      name: cleanName,
      rssi: typeof raw.rssi === 'number' ? raw.rssi : prev?.rssi ?? -70,
      paired: Boolean(raw.paired || prev?.paired),
      connectable: Boolean(raw.connectable || prev?.connectable || raw.paired),
      isAirBeatsHost: Boolean(raw.isAirBeatsHost || prev?.isAirBeatsHost),
      transport: prev?.transport === 'CLASSIC' ? 'CLASSIC' : raw.transport || prev?.transport || 'NEARBY',
      lastSeenMs: Date.now(),
    };
    this.discoveredDevices.set(raw.address, merged);
  }

  async startHosting() {
    if (!AirBeatsNative?.startBluetoothHost) {
      throw new Error('Native Bluetooth module unavailable in this runtime.');
    }
    const granted = await requestBluetoothPermissions();
    if (!granted) {
      throw new Error('Bluetooth and Location permissions are required to host a synced session.');
    }

    await this.stopSession();
    this.ensureNativeListener();

    const btInfo = await this.getDeviceStatus().catch(() => ({ deviceName: 'Host Phone' }));
    this.localDeviceName = mediaSafety.sanitizeText(btInfo?.deviceName || 'Host Phone', 48, 'Host Phone');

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
    await AirBeatsNative.startBluetoothHost();

    // Request system Bluetooth discoverability so nearby un-paired peers can see this Host directly
    AirBeatsNative?.requestHostDiscoverable?.(300).catch(() => {});

    this.heartbeatTimer = setInterval(() => {
      this.broadcastHostHeartbeat();
    }, 1000);

    this.emitUiSnapshot({ message: 'Host session active' });
    return creds;
  }

  async joinHost({ hostAddress, pairingPin }) {
    if (!AirBeatsNative?.connectToBluetoothHost) {
      throw new Error('Native Bluetooth module unavailable in this runtime.');
    }
    const granted = await requestBluetoothPermissions();
    if (!granted) {
      throw new Error('Bluetooth permission is required to join a session.');
    }

    await this.stopDiscovery();
    await this.stopSession();
    this.ensureNativeListener();

    const btInfo = await this.getDeviceStatus().catch(() => ({ deviceName: 'Listener Phone' }));
    this.localDeviceName = mediaSafety.sanitizeText(btInfo?.deviceName || 'Listener Phone', 48, 'Listener Phone');
    this.hostAddress = hostAddress;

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
    this.emitUiSnapshot({ message: 'Connecting over Bluetooth...' });

    await AirBeatsNative.connectToBluetoothHost(hostAddress);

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
    await AirBeatsNative.sendPacketToPeer(hostAddress, joinFrame);
  }

  async approvePendingPeer(address) {
    const pending = this.pendingPeers.get(address);
    if (!pending || this.status !== 'HOSTING') return;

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
    const snapshot = this.playerCallbacks?.getCurrentPlaybackState?.() || null;

    // Deliver session secret over authenticated paired Bluetooth RFCOMM channel upon explicit host approval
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
        initialState: snapshot?.track
          ? {
              ...snapshot,
              track: this.compactSyncTrack(snapshot.track),
            }
          : snapshot,
      },
    });
    await AirBeatsNative.sendPacketToPeer(address, acceptFrame);
    await this.broadcastHostRoster(true);
    this.emitUiSnapshot({ message: `Approved ${pending.deviceName}` });
  }

  async rejectPendingPeer(address) {
    const pending = this.pendingPeers.get(address);
    this.pendingPeers.delete(address);
    this.security.blockPeer(address, pending?.deviceId);
    await AirBeatsNative.disconnectPeer(address).catch(() => {});
    this.emitUiSnapshot({ message: 'Join request declined' });
  }

  async kickPeer(address) {
    const peer = this.connectedPeers.get(address);
    this.connectedPeers.delete(address);
    this.security.blockPeer(address, peer?.deviceId);
    if (AirBeatsNative?.sendPacketToPeer) {
      const kickPkt = this.security.signPacket(SYNC_PACKET_TYPES.HOST_KICK, {
        reason: 'Removed by Host',
      });
      await AirBeatsNative.sendPacketToPeer(address, kickPkt).catch(() => {});
      await AirBeatsNative.disconnectPeer(address).catch(() => {});
    }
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

  getScheduledStartEpochMs() {
    const peers = Array.from(this.connectedPeers.values());
    const maxRtt = peers.reduce((m, p) => Math.max(m, p.rttMs || 0), 30);
    // Once audio is locally cached, only a minimal ~260ms radio+decode lead is needed
    return Date.now() + Math.min(480, Math.max(240, Math.round(maxRtt * 0.6 + 240)));
  }

  async broadcastHostRoster(force = false) {
    if (this.status !== 'HOSTING' || this.connectedPeers.size === 0) return;
    const now = Date.now();
    if (!force && now - this.lastRosterBroadcastMs < 300) return;
    this.lastRosterBroadcastMs = now;

    const pkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_ROSTER, {
      stageSeq: this.stageSeq,
      nowPlaying: this.nowPlaying,
      devices: this.buildHostRosterList(),
    });
    await AirBeatsNative?.broadcastPacket?.(pkt).catch(() => {});
  }

  async broadcastHostPrefetch(track) {
    if (this.status !== 'HOSTING' || !track?.playbackUrl || this.connectedPeers.size === 0) return;
    // Also warm the local host cache cleanly in background
    sessionAudioCache.ensureCached(track).catch(() => {});
    const pkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_PREFETCH, {
      track: this.compactSyncTrack(track),
    });
    await AirBeatsNative?.broadcastPacket?.(pkt).catch(() => {});
  }

  /**
   * Coordinates temporary local caching across Host and all connected Peers before playback starts.
   * Ensures every device hits 100% Ready to Sync (or 18s readiness barrier expires) before simultaneous start.
   */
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

    this.emitUiSnapshot({ message: `Staging "${leanTrack.title}" across devices...` });

    const stagePkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_STAGE, {
      track: leanTrack,
      stageSeq: seq,
      hostEpochMs: Date.now(),
    });
    await AirBeatsNative?.broadcastPacket?.(stagePkt).catch(() => {});
    await this.broadcastHostRoster(true);

    // Grace barrier timeout (18s): if a peer is offline/stuck, start ready devices smoothly
    this.barrierTimeoutTimer = setTimeout(() => {
      if (this.status === 'HOSTING' && this.stageSeq === seq && this.barrierTriggeredForSeq < seq) {
        this.evaluateHostBarrier(seq, true);
      }
    }, 18000);

    try {
      const { localUri } = await sessionAudioCache.ensureCached(leanTrack, {
        onProgress: (pct) => {
          if (this.stageSeq !== seq || this.status !== 'HOSTING') return;
          const nextState =
            pct >= 100 ? DEVICE_READY_STATES.READY : DEVICE_READY_STATES.DOWNLOADING;
          this.localSyncStatus = {
            ...this.localSyncStatus,
            downloadPct: pct,
            readyState: nextState,
          };
          this.emitUiSnapshot();
          this.broadcastHostRoster(pct >= 100);
        },
      });

      if (this.stageSeq !== seq || this.status !== 'HOSTING') return null;

      this.hostCachedLocalUri = localUri;
      this.localSyncStatus = {
        ...this.localSyncStatus,
        downloadPct: 100,
        readyState: DEVICE_READY_STATES.READY,
      };
      this.emitUiSnapshot();
      await this.broadcastHostRoster(true);
      await this.evaluateHostBarrier(seq, false);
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
    });

    if (!evalRes.hostReady) return;
    if (!forceStart && !evalRes.shouldStartNow) return;

    this.barrierTriggeredForSeq = seq;
    if (this.barrierTimeoutTimer) {
      clearTimeout(this.barrierTimeoutTimer);
      this.barrierTimeoutTimer = null;
    }

    const startAt = this.getScheduledStartEpochMs();
    if (this.nowPlaying) {
      this.nowPlaying = { ...this.nowPlaying, stateLabel: 'PLAYING' };
    }
    this.localSyncStatus = {
      ...this.localSyncStatus,
      downloadPct: 100,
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

    const startPkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_START, {
      track: this.lastActiveTrack,
      stageSeq: seq,
      anchorPositionMs: 0,
      hostEpochMs: Date.now(),
      targetStartEpochMs: startAt,
    });
    await AirBeatsNative?.broadcastPacket?.(startPkt).catch(() => {});
    await this.broadcastHostRoster(true);
    this.emitUiSnapshot({ message: 'All devices Ready — Starting synchronized playback' });

    if (typeof this.hostReadyCallback === 'function') {
      const cb = this.hostReadyCallback;
      this.hostReadyCallback = null;
      await cb(this.hostCachedLocalUri, startAt);
    }
  }

  async forceStartReadySession() {
    if (this.status !== 'HOSTING') return;
    await this.evaluateHostBarrier(this.stageSeq, true);
  }

  async broadcastHostTrackChange(track, targetStartEpochMs = null) {
    if (this.status !== 'HOSTING' || !track || this.connectedPeers.size === 0) return null;
    const leanTrack = this.compactSyncTrack(track);
    this.lastActiveTrack = leanTrack;
    const startAt = targetStartEpochMs || this.getScheduledStartEpochMs();
    const pkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_PREPARE, {
      track: leanTrack,
      anchorPositionMs: 0,
      hostEpochMs: Date.now(),
      targetStartEpochMs: startAt,
    });
    await AirBeatsNative?.broadcastPacket?.(pkt).catch(() => {});
    return startAt;
  }

  async broadcastHostPlayState({ track, isPlaying, positionSec }) {
    if (this.status !== 'HOSTING' || this.connectedPeers.size === 0) return;
    const type = isPlaying ? SYNC_PACKET_TYPES.SYNC_PLAY : SYNC_PACKET_TYPES.SYNC_PAUSE;
    const leanTrack = this.compactSyncTrack(track || this.lastActiveTrack);
    if (this.nowPlaying && leanTrack?.id === this.nowPlaying.id) {
      this.nowPlaying = { ...this.nowPlaying, stateLabel: isPlaying ? 'PLAYING' : 'PAUSED' };
      this.broadcastHostRoster(true).catch(() => {});
    }
    const pkt = this.security.signPacket(type, {
      track: leanTrack,
      anchorPositionMs: Math.max(0, Math.round((positionSec || 0) * 1000)),
      hostEpochMs: Date.now(),
    });
    await AirBeatsNative?.broadcastPacket?.(pkt).catch(() => {});
  }

  async broadcastHostSeek(positionSec) {
    if (this.status !== 'HOSTING' || this.connectedPeers.size === 0) return;
    const pkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_SEEK, {
      anchorPositionMs: Math.max(0, Math.round((positionSec || 0) * 1000)),
      hostEpochMs: Date.now(),
    });
    await AirBeatsNative?.broadcastPacket?.(pkt).catch(() => {});
  }

  broadcastHostHeartbeat() {
    if (this.status !== 'HOSTING' || this.connectedPeers.size === 0) return;
    const snap = this.playerCallbacks?.getCurrentPlaybackState?.();
    if (!snap?.track) return;

    const pkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_HEARTBEAT, {
      track: this.compactSyncTrack(snap.track),
      stageSeq: this.stageSeq,
      isPlaying: snap.isPlaying,
      anchorPositionMs: Math.max(0, Math.round((snap.positionSec || 0) * 1000)),
      hostEpochMs: Date.now(),
    });
    AirBeatsNative?.broadcastPacket?.(pkt).catch(() => {});
  }

  async handleNativeEvent(evt) {
    if (!evt?.type) return;

    if (evt.type === 'device_discovered') {
      try {
        const parsed = typeof evt.payload === 'string' ? JSON.parse(evt.payload) : evt;
        this.upsertDiscoveredDevice({
          address: parsed?.address || evt.address,
          name: parsed?.name || evt.name,
          rssi: parsed?.rssi,
          paired: parsed?.paired,
          transport: parsed?.transport,
          isAirBeatsHost: parsed?.isAirBeatsHost,
          connectable: parsed?.connectable,
        });
        this.emitUiSnapshot();
      } catch {
        // Ignore malformed scan frames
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

    if (evt.type === 'bt_state_changed') {
      if (evt.payload === 'OFF') {
        this.isScanning = false;
        this.discoveredDevices.clear();
      }
      this.emitUiSnapshot({ btStateChanged: evt.payload });
      return;
    }

    if (evt.type === 'peer_disconnected') {
      if (this.status === 'HOSTING') {
        this.connectedPeers.delete(evt.address);
        this.pendingPeers.delete(evt.address);
        await this.broadcastHostRoster(true);
        await this.evaluateHostBarrier(this.stageSeq, false);
        this.emitUiSnapshot({ message: `${evt.name || 'Device'} disconnected` });
      } else if (this.status === 'CONNECTED' || this.status === 'CONNECTING') {
        await this.stopSession();
        this.emitUiSnapshot({ message: 'Disconnected from Host' });
      }
      return;
    }

    if (evt.type === 'bt_error') {
      this.emitUiSnapshot({ error: evt.payload || 'Bluetooth connection issue' });
      return;
    }

    if (evt.type !== 'packet_received' || !evt.payload) return;

    // Special client-side JOIN_ACCEPT bootstrap prior to HMAC secret setup
    if (this.status === 'CONNECTING') {
      try {
        const raw = JSON.parse(evt.payload);
        if (raw?.type === SYNC_PACKET_TYPES.JOIN_ACCEPT && raw?.payload?.sessionSecret) {
          this.hostAddress = evt.address;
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
            raw.payload.hostName || evt.name || 'Session Host',
            48,
            'Session Host'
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

          const sendPing = () => {
            if (this.status !== 'CONNECTED') return;
            const ping = this.security.signPacket(SYNC_PACKET_TYPES.CLOCK_PING, {
              t1: Date.now(),
            });
            AirBeatsNative?.sendPacketToPeer?.(evt.address, ping).catch(() => {});
          };

          // Fast 4-sample NTP burst for immediate sub-15ms clock skew calibration
          for (let i = 0; i < 4; i += 1) {
            setTimeout(sendPing, i * 120);
          }
          this.clockPingTimer = setInterval(sendPing, 2500);

          const initial = raw.payload.initialState;
          if (initial?.track) {
            const safeTrack = mediaSafety.sanitizeTrack(initial.track, { filterRingtones: false });
            if (safeTrack) {
              this.stageSeq += 1;
              if (initial.isPlaying) {
                this.deferredStartPayload = {
                  track: safeTrack,
                  stageSeq: this.stageSeq,
                  anchorPositionMs: Math.max(0, Math.round((initial.positionSec || 0) * 1000)),
                  hostEpochMs: Date.now(),
                  targetStartEpochMs: null,
                };
              }
              this.stageClientTrack(safeTrack, this.stageSeq, evt.address);
            }
          }
          this.emitUiSnapshot({ message: 'Synced with Host' });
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
      // Drop spoofed/tampered/replayed packet safely
      this.emitUiSnapshot({ securityAlert: verified.reason });
      return;
    }

    const pkt = verified.packet;

    if (this.status === 'HOSTING') {
      await this.handleHostPacket(pkt, evt.address, evt.name);
    } else if (this.status === 'CONNECTED') {
      await this.handleClientPacket(pkt, evt.address);
    }
  }

  async handleHostPacket(pkt, address, peerName) {
    if (pkt.type === SYNC_PACKET_TYPES.JOIN_REQUEST) {
      const attempts = this.failedPinAttempts.get(address) || 0;
      if (attempts >= 5) {
        this.security.blockPeer(address, pkt.senderId);
        await AirBeatsNative.disconnectPeer(address).catch(() => {});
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
        await AirBeatsNative.sendPacketToPeer(address, rej).catch(() => {});
        return;
      }

      this.pendingPeers.set(address, {
        address,
        deviceId: pkt.senderId,
        deviceName: mediaSafety.sanitizeText(pkt.payload?.deviceName || peerName || 'Device', 48, 'Device'),
        requestedAt: Date.now(),
      });
      this.emitUiSnapshot({ message: `Approval requested: ${peerName || 'Device'}` });
      return;
    }

    if (!this.security.isPeerApproved(address)) {
      // Enforce host approval allowlist
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.CLOCK_PING) {
      const pong = this.security.signPacket(SYNC_PACKET_TYPES.CLOCK_PONG, {
        t1: pkt.payload?.t1 || Date.now(),
        t2: Date.now(),
        t3: Date.now(),
      });
      await AirBeatsNative.sendPacketToPeer(address, pong).catch(() => {});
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
        bufferState: state === DEVICE_READY_STATES.DOWNLOADING ? `CACHING ${pct}%` : state,
        errorMessage: pkt.payload.errorMessage || '',
      });
      this.emitUiSnapshot();
      const important = state !== DEVICE_READY_STATES.DOWNLOADING || pct >= 100;
      await this.broadcastHostRoster(important);
      await this.evaluateHostBarrier(this.stageSeq, false);
    }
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

    const pkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_PROGRESS, {
      trackId: String(trackId || ''),
      downloadPct,
      readyState,
      errorMessage,
    });
    await AirBeatsNative?.sendPacketToPeer?.(hostAddress, pkt).catch(() => {});
  }

  async stageClientTrack(track, seq, hostAddress) {
    if (!track || this.status !== 'CONNECTED') return;

    this.nowPlaying = {
      id: track.id,
      title: track.title,
      artistName: track.artistName,
      albumArtUrl: track.albumArtUrl || null,
      stateLabel: 'CACHING',
    };
    await this.sendClientProgress(hostAddress, track.id, 0, DEVICE_READY_STATES.DOWNLOADING, '', true);

    try {
      const { localUri } = await sessionAudioCache.ensureCached(track, {
        onProgress: (pct) => {
          if (this.status !== 'CONNECTED' || this.stageSeq !== seq) return;
          const st = pct >= 100 ? DEVICE_READY_STATES.READY : DEVICE_READY_STATES.DOWNLOADING;
          this.sendClientProgress(hostAddress, track.id, pct, st, '', pct >= 100);
        },
      });

      if (this.status !== 'CONNECTED' || this.stageSeq !== seq) return;

      if (!this.clientCachedTracks) this.clientCachedTracks = new Map();
      this.clientCachedTracks.set(String(track.id), localUri);

      await this.playerCallbacks?.onSyncPrepareLocalTrack?.(track, localUri);
      await this.sendClientProgress(hostAddress, track.id, 100, DEVICE_READY_STATES.READY, '', true);

      // If SYNC_START or mid-song playback already began while we finished downloading, catch up seamlessly on local cache
      const deferred = this.deferredStartPayload;
      if (deferred && String(deferred.track?.id) === String(track.id)) {
        this.deferredStartPayload = null;
        await this.executeClientCachedStart(track, localUri, deferred, hostAddress);
      }
    } catch (err) {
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
    const anchorSec = Math.max(0, (payload.anchorPositionMs || 0) / 1000);
    const targetStartHostMs = payload.targetStartEpochMs;
    let delayMs = 0;
    let startSec = anchorSec;

    if (targetStartHostMs) {
      const localStartMs = targetStartHostMs - this.drift.clockOffsetMs;
      delayMs = localStartMs - Date.now();
      if (delayMs < 0) {
        startSec = anchorSec + Math.abs(delayMs) / 1000 + Math.min(0.12, (this.drift.rttMs || 25) / 2000);
        delayMs = 0;
      }
    } else if (payload.hostEpochMs) {
      const elapsedSec = Math.max(0, (this.drift.getEstimatedHostNowMs() - payload.hostEpochMs) / 1000);
      startSec = anchorSec + elapsedSec + Math.min(0.12, (this.drift.rttMs || 25) / 2000);
    }

    this.nowPlaying = {
      id: track.id,
      title: track.title,
      artistName: track.artistName,
      albumArtUrl: track.albumArtUrl || null,
      stateLabel: 'PLAYING',
    };
    await this.sendClientProgress(hostAddress, track.id, 100, DEVICE_READY_STATES.PLAYING, '', true);

    if (this.playerCallbacks?.onSyncStartCachedTrack) {
      await this.playerCallbacks.onSyncStartCachedTrack(track, localUri, startSec, delayMs);
    } else {
      await this.playerCallbacks?.onSyncPlayTrack?.({ ...track, playbackUrl: localUri }, startSec, true);
    }
  }

  async handleClientPacket(pkt, hostAddress) {
    if (pkt.type === SYNC_PACKET_TYPES.CLOCK_PONG) {
      this.drift.updateClockSample(
        pkt.payload?.t1 || Date.now(),
        pkt.payload?.t2 || Date.now(),
        pkt.payload?.t3 || Date.now(),
        Date.now()
      );
      this.emitUiSnapshot();
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.HOST_KICK) {
      await this.stopSession();
      this.emitUiSnapshot({ error: 'Host removed this device from session.' });
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_ROSTER) {
      this.sessionRoster = Array.isArray(pkt.payload?.devices) ? pkt.payload.devices : [];
      if (pkt.payload?.nowPlaying) {
        this.nowPlaying = pkt.payload.nowPlaying;
      }
      this.emitUiSnapshot();
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_PREFETCH && pkt.payload?.track) {
      sessionAudioCache.ensureCached(pkt.payload.track).catch(() => {});
      this.playerCallbacks?.onSyncPrefetch?.(pkt.payload.track);
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_STAGE && pkt.payload?.track) {
      if (this.playbackScheduleTimer) {
        clearTimeout(this.playbackScheduleTimer);
        this.playbackScheduleTimer = null;
      }
      this.stageSeq = pkt.payload.stageSeq || this.stageSeq + 1;
      this.deferredStartPayload = null;
      await this.stageClientTrack(pkt.payload.track, this.stageSeq, hostAddress);
      return;
    }

    const localState = this.playerCallbacks?.getCurrentPlaybackState?.() || {};

    if (
      (pkt.type === SYNC_PACKET_TYPES.SYNC_START || pkt.type === SYNC_PACKET_TYPES.SYNC_PREPARE) &&
      pkt.payload?.track
    ) {
      const track = pkt.payload.track;
      const localUri =
        this.clientCachedTracks?.get(String(track.id)) ||
        (await sessionAudioCache.getCachedFileUri(track))?.localUri ||
        null;

      if (localUri) {
        await this.executeClientCachedStart(track, localUri, pkt.payload, hostAddress);
      } else {
        // Hold playback start until local cache reaches 100%, then auto-join exact host position
        this.deferredStartPayload = pkt.payload;
        if (this.localSyncStatus.readyState !== DEVICE_READY_STATES.DOWNLOADING) {
          this.stageSeq = pkt.payload.stageSeq || this.stageSeq + 1;
          this.stageClientTrack(track, this.stageSeq, hostAddress);
        }
      }
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_PLAY && pkt.payload?.track) {
      const track = pkt.payload.track;
      const isSame = localState.track && String(localState.track.id) === String(track.id);
      if (!isSame) {
        const localUri =
          this.clientCachedTracks?.get(String(track.id)) ||
          (await sessionAudioCache.getCachedFileUri(track))?.localUri ||
          null;
        if (localUri) {
          await this.executeClientCachedStart(track, localUri, pkt.payload, hostAddress);
        } else {
          this.deferredStartPayload = pkt.payload;
          if (this.localSyncStatus.readyState !== DEVICE_READY_STATES.DOWNLOADING) {
            this.stageSeq += 1;
            this.stageClientTrack(track, this.stageSeq, hostAddress);
          }
        }
      } else {
        await this.playerCallbacks?.onSyncSetPlaying?.(true);
        const evalRes = this.drift.evaluateDrift({
          anchorPositionMs: pkt.payload.anchorPositionMs || 0,
          hostEpochMs: pkt.payload.hostEpochMs || Date.now(),
          localPositionMs: (localState.positionSec || 0) * 1000,
          isBuffering: Boolean(localState.isBuffering),
        });
        if (evalRes.shouldSeek) {
          await this.playerCallbacks?.onSyncSeek?.(evalRes.targetPositionSec);
        }
      }
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_PAUSE) {
      if (this.playbackScheduleTimer) {
        clearTimeout(this.playbackScheduleTimer);
        this.playbackScheduleTimer = null;
      }
      if (this.nowPlaying) {
        this.nowPlaying = { ...this.nowPlaying, stateLabel: 'PAUSED' };
      }
      await this.playerCallbacks?.onSyncRateAdjust?.(1.0);
      await this.playerCallbacks?.onSyncSetPlaying?.(false);
      this.emitUiSnapshot();
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_SEEK) {
      const targetSec = Math.max(0, (pkt.payload?.anchorPositionMs || 0) / 1000);
      const rttLeadSec = Math.min(0.15, (this.drift.rttMs || 20) / 2000);
      await this.playerCallbacks?.onSyncSeek?.(targetSec + rttLeadSec);
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_HEARTBEAT && pkt.payload?.track) {
      const track = pkt.payload.track;
      const isSame = localState.track && String(localState.track.id) === String(track.id);
      if (!isSame) {
        // Keep deferred payload fresh so a late/downloading client jumps to latest host anchor when 100% cached
        this.deferredStartPayload = pkt.payload;
        if (
          this.localSyncStatus.readyState !== DEVICE_READY_STATES.DOWNLOADING &&
          this.localSyncStatus.readyState !== DEVICE_READY_STATES.ERROR
        ) {
          const cached = await sessionAudioCache.getCachedFileUri(track);
          if (cached?.localUri) {
            await this.executeClientCachedStart(track, cached.localUri, pkt.payload, hostAddress);
          } else {
            this.stageSeq = pkt.payload.stageSeq || this.stageSeq + 1;
            this.stageClientTrack(track, this.stageSeq, hostAddress);
          }
        }
        return;
      }

      if (Boolean(pkt.payload.isPlaying) !== Boolean(localState.isPlaying) && !localState.isBuffering) {
        await this.playerCallbacks?.onSyncSetPlaying?.(Boolean(pkt.payload.isPlaying));
      }

      if (pkt.payload.isPlaying) {
        const evalRes = this.drift.evaluateDrift({
          anchorPositionMs: pkt.payload.anchorPositionMs || 0,
          hostEpochMs: pkt.payload.hostEpochMs || Date.now(),
          localPositionMs: (localState.positionSec || 0) * 1000,
          isBuffering: Boolean(localState.isBuffering),
        });
        if (evalRes.shouldSeek) {
          await this.playerCallbacks?.onSyncRateAdjust?.(1.0);
          await this.playerCallbacks?.onSyncSeek?.(evalRes.targetPositionSec);
        } else {
          await this.playerCallbacks?.onSyncRateAdjust?.(evalRes.rateNudge || 1.0);
        }
      } else {
        await this.playerCallbacks?.onSyncRateAdjust?.(1.0);
      }
    }
  }

  async stopSession() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.clockPingTimer) {
      clearInterval(this.clockPingTimer);
      this.clockPingTimer = null;
    }
    if (this.playbackScheduleTimer) {
      clearTimeout(this.playbackScheduleTimer);
      this.playbackScheduleTimer = null;
    }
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
    this.hostAddress = '';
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
    this.drift.reset();
    await this.playerCallbacks?.onSyncRateAdjust?.(1.0);
    await AirBeatsNative?.stopBluetoothSession?.().catch(() => {});
    sessionAudioCache.clearSessionCache().catch(() => {});
    this.emitUiSnapshot();
  }
}

export const bluetoothSyncService = new BluetoothSyncEngine();
