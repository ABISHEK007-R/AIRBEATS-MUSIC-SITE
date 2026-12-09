import { NativeEventEmitter, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import {
  DriftCompensator,
  SYNC_PACKET_TYPES,
  SessionSecurityManager,
} from '../core/syncProtocol';
import { mediaSafety } from '../utils/mediaSafety';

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
    this.emitter = AirBeatsNative ? new NativeEventEmitter(AirBeatsNative) : null;
    this.nativeSub = null;
    this.heartbeatTimer = null;
    this.clockPingTimer = null;
    this.playbackScheduleTimer = null;
    this.uiListener = null;
    this.playerCallbacks = null;
    this.connectedPeers = new Map();
    this.pendingPeers = new Map();
    this.discoveredDevices = new Map();
    this.isScanning = false;
    this.lastActiveTrack = null;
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

  emitUiSnapshot(extraEvent = null) {
    if (!this.uiListener) return;
    this.uiListener({
      status: this.status,
      credentials: this.security.getSessionCredentials(),
      connectedPeers: Array.from(this.connectedPeers.values()),
      pendingPeers: Array.from(this.pendingPeers.values()),
      discoveredDevices: this.getSortedDiscoveredDevices(),
      isScanning: this.isScanning,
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

    const creds = this.security.createHostSession();
    this.status = 'HOSTING';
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

    this.security.configureClientSession({
      sessionId: '',
      sessionSecret: '',
      hostDeviceId: '',
      pairingPin: String(pairingPin || '').trim(),
    });
    this.status = 'CONNECTING';
    this.emitUiSnapshot({ message: 'Connecting over Bluetooth...' });

    await AirBeatsNative.connectToBluetoothHost(hostAddress);
    const btInfo = await this.getDeviceStatus().catch(() => ({ deviceName: 'Listener Phone' }));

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
        deviceName: mediaSafety.sanitizeText(btInfo.deviceName || 'AirBeats Listener', 48, 'Listener'),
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
      bufferState: 'READY',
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
        initialState: snapshot?.track
          ? {
              ...snapshot,
              track: this.compactSyncTrack(snapshot.track),
            }
          : snapshot,
      },
    });
    await AirBeatsNative.sendPacketToPeer(address, acceptFrame);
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
    const maxRtt = peers.reduce((m, p) => Math.max(m, p.rttMs || 0), 40);
    return this.drift.computeScheduledStartEpochMs(maxRtt);
  }

  async broadcastHostPrefetch(track) {
    if (this.status !== 'HOSTING' || !track?.playbackUrl || this.connectedPeers.size === 0) return;
    const pkt = this.security.signPacket(SYNC_PACKET_TYPES.SYNC_PREFETCH, {
      track: this.compactSyncTrack(track),
    });
    await AirBeatsNative?.broadcastPacket?.(pkt).catch(() => {});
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
          this.security.configureClientSession({
            sessionId: raw.payload.sessionId,
            sessionSecret: raw.payload.sessionSecret,
            hostDeviceId: raw.payload.hostDeviceId,
            pairingPin: this.security.pairingPin,
          });
          this.status = 'CONNECTED';
          this.connectedPeers.set(evt.address, {
            address: evt.address,
            name: evt.name || 'Session Host',
            deviceId: raw.payload.hostDeviceId,
          });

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
              this.playerCallbacks?.onSyncPlayTrack?.(safeTrack, (initial.positionSec || 0), initial.isPlaying);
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

    const localState = this.playerCallbacks?.getCurrentPlaybackState?.() || {};

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_PREFETCH && pkt.payload?.track) {
      this.playerCallbacks?.onSyncPrefetch?.(pkt.payload.track);
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_PREPARE && pkt.payload?.track) {
      if (this.playbackScheduleTimer) {
        clearTimeout(this.playbackScheduleTimer);
        this.playbackScheduleTimer = null;
      }
      const targetStartHostMs = pkt.payload.targetStartEpochMs;
      const anchorSec = Math.max(0, (pkt.payload.anchorPositionMs || 0) / 1000);

      if (targetStartHostMs && this.playerCallbacks?.onSyncPrepareAndStart) {
        const localStartMs = targetStartHostMs - this.drift.clockOffsetMs;
        const delayMs = localStartMs - Date.now();
        if (delayMs > 45) {
          // Pre-buffer paused immediately, then unpause on the exact target millisecond
          await this.playerCallbacks.onSyncPrepareAndStart(pkt.payload.track, anchorSec, delayMs);
        } else {
          // Compensate elapsed lead if packet arrived late over slow Bluetooth link
          const catchupSec = anchorSec + Math.max(0, -delayMs) / 1000 + Math.min(0.15, (this.drift.rttMs || 30) / 2000);
          await this.playerCallbacks?.onSyncPlayTrack?.(pkt.payload.track, catchupSec, true);
        }
      } else {
        await this.playerCallbacks?.onSyncPlayTrack?.(pkt.payload.track, anchorSec, true);
      }

      const bufAck = this.security.signPacket(SYNC_PACKET_TYPES.BUFFER_STATUS, { isBuffering: false });
      AirBeatsNative?.sendPacketToPeer?.(hostAddress, bufAck).catch(() => {});
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_PLAY && pkt.payload?.track) {
      const isSame = localState.track && String(localState.track.id) === String(pkt.payload.track.id);
      const evalRes = this.drift.evaluateDrift({
        anchorPositionMs: pkt.payload.anchorPositionMs || 0,
        hostEpochMs: pkt.payload.hostEpochMs || Date.now(),
        localPositionMs: (localState.positionSec || 0) * 1000,
        isBuffering: Boolean(localState.isBuffering),
      });
      if (!isSame) {
        await this.playerCallbacks?.onSyncPlayTrack?.(pkt.payload.track, evalRes.targetPositionSec, true);
      } else {
        await this.playerCallbacks?.onSyncSetPlaying?.(true);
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
      await this.playerCallbacks?.onSyncRateAdjust?.(1.0);
      await this.playerCallbacks?.onSyncSetPlaying?.(false);
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_SEEK) {
      const targetSec = Math.max(0, (pkt.payload?.anchorPositionMs || 0) / 1000);
      const rttLeadSec = Math.min(0.15, (this.drift.rttMs || 20) / 2000);
      await this.playerCallbacks?.onSyncSeek?.(targetSec + rttLeadSec);
      return;
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_HEARTBEAT && pkt.payload?.track) {
      const isSame = localState.track && String(localState.track.id) === String(pkt.payload.track.id);
      if (!isSame) {
        const evalRes = this.drift.evaluateDrift({
          anchorPositionMs: pkt.payload.anchorPositionMs || 0,
          hostEpochMs: pkt.payload.hostEpochMs || Date.now(),
          localPositionMs: 0,
          isBuffering: false,
        });
        await this.playerCallbacks?.onSyncPlayTrack?.(
          pkt.payload.track,
          evalRes.targetPositionSec,
          Boolean(pkt.payload.isPlaying)
        );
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
    this.status = 'IDLE';
    this.connectedPeers.clear();
    this.pendingPeers.clear();
    this.failedPinAttempts.clear();
    this.security.reset();
    this.drift.reset();
    await this.playerCallbacks?.onSyncRateAdjust?.(1.0);
    await AirBeatsNative?.stopBluetoothSession?.().catch(() => {});
    this.emitUiSnapshot();
  }
}

export const bluetoothSyncService = new BluetoothSyncEngine();
