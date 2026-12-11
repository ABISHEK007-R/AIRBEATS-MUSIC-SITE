import { generateRandomHex, hmacSha256Hex, timingSafeEqual } from '../utils/hmacSha256.js';
import { mediaSafety } from '../utils/mediaSafety.js';
import { ClockSyncService, DEFAULT_CLOCK_SYNC_POLICY } from '../sync/ClockSyncService.js';
import {
  PlaybackTimelineScheduler,
  DEFAULT_TIMELINE_POLICY,
} from '../sync/PlaybackTimelineScheduler.js';
import { DriftController, DEFAULT_DRIFT_POLICY } from '../sync/DriftController.js';

export const SYNC_PACKET_TYPES = {
  JOIN_REQUEST: 'JOIN_REQUEST',
  JOIN_CHALLENGE: 'JOIN_CHALLENGE',
  JOIN_ACCEPT: 'JOIN_ACCEPT',
  JOIN_REJECT: 'JOIN_REJECT',
  SYNC_PREFETCH: 'SYNC_PREFETCH',
  SYNC_STAGE: 'SYNC_STAGE',
  SYNC_PROGRESS: 'SYNC_PROGRESS',
  SYNC_ROSTER: 'SYNC_ROSTER',
  SYNC_START: 'SYNC_START',
  SYNC_PREPARE: 'SYNC_PREPARE',
  SYNC_PLAY: 'SYNC_PLAY',
  SYNC_PAUSE: 'SYNC_PAUSE',
  SYNC_SEEK: 'SYNC_SEEK',
  SYNC_HEARTBEAT: 'SYNC_HEARTBEAT',
  SYNC_STATE_REQ: 'SYNC_STATE_REQ',
  BUFFER_STATUS: 'BUFFER_STATUS',
  CLOCK_PING: 'CLOCK_PING',
  CLOCK_PONG: 'CLOCK_PONG',
  HOST_KICK: 'HOST_KICK',
  PEER_LEAVE: 'PEER_LEAVE',
  HOST_END: 'HOST_END',
};

export const DEVICE_READY_STATES = {
  IDLE: 'IDLE',
  DOWNLOADING: 'DOWNLOADING',
  DECODING: 'DECODING',
  READY: 'READY',
  PLAYING: 'PLAYING',
  ERROR: 'ERROR',
};

const VALID_READY_STATES = new Set(Object.values(DEVICE_READY_STATES));

const HOST_ONLY_COMMANDS = new Set([
  SYNC_PACKET_TYPES.JOIN_ACCEPT,
  SYNC_PACKET_TYPES.JOIN_REJECT,
  SYNC_PACKET_TYPES.SYNC_PREFETCH,
  SYNC_PACKET_TYPES.SYNC_STAGE,
  SYNC_PACKET_TYPES.SYNC_ROSTER,
  SYNC_PACKET_TYPES.SYNC_START,
  SYNC_PACKET_TYPES.SYNC_PREPARE,
  SYNC_PACKET_TYPES.SYNC_PLAY,
  SYNC_PACKET_TYPES.SYNC_PAUSE,
  SYNC_PACKET_TYPES.SYNC_SEEK,
  SYNC_PACKET_TYPES.SYNC_HEARTBEAT,
  SYNC_PACKET_TYPES.CLOCK_PONG,
  SYNC_PACKET_TYPES.HOST_KICK,
  SYNC_PACKET_TYPES.HOST_END,
]);

const VALID_PACKET_TYPES = new Set(Object.values(SYNC_PACKET_TYPES));
const MAX_PACKET_AGE_MS = 45000;

/**
 * Cryptographic pairing, HMAC packet signing, strict schema validation,
 * host-only authorization, and replay protection for multi-device sessions.
 */
export class SessionSecurityManager {
  constructor() {
    this.sessionId = '';
    this.sessionSecret = '';
    this.pairingPin = '';
    this.hostDeviceId = '';
    this.localDeviceId = generateRandomHex(8);
    this.localRole = 'NONE';
    this.outboundSeq = 0;
    this.lastInboundSeqBySender = new Map();
    this.seenNonces = new Set();
    this.approvedPeers = new Map();
    this.blockedPeers = new Set();
  }

  createHostSession() {
    this.reset();
    this.sessionId = generateRandomHex(6).toUpperCase();
    this.sessionSecret = generateRandomHex(16);
    this.pairingPin = String(Math.floor(100000 + Math.random() * 900000));
    this.hostDeviceId = this.localDeviceId;
    this.localRole = 'HOST';
    return this.getSessionCredentials();
  }

  configureClientSession({ sessionId, sessionSecret, hostDeviceId, pairingPin }) {
    this.reset();
    this.sessionId = mediaSafety.sanitizeText(String(sessionId || ''), 32, '').toUpperCase();
    this.sessionSecret = mediaSafety.sanitizeText(String(sessionSecret || ''), 64, '');
    this.hostDeviceId = mediaSafety.sanitizeText(String(hostDeviceId || ''), 64, '');
    this.pairingPin = mediaSafety.sanitizeText(String(pairingPin || ''), 12, '');
    this.localRole = 'CLIENT';
  }

  getSessionCredentials() {
    return {
      sessionId: this.sessionId,
      sessionSecret: this.sessionSecret,
      pairingPin: this.pairingPin,
      hostDeviceId: this.hostDeviceId,
      localDeviceId: this.localDeviceId,
      role: this.localRole,
    };
  }

  approvePeer(address, deviceId, deviceName) {
    if (this.blockedPeers.has(address) || this.blockedPeers.has(deviceId)) return false;
    this.approvedPeers.set(address, {
      address,
      deviceId: mediaSafety.sanitizeText(deviceId, 64, address),
      deviceName: mediaSafety.sanitizeText(deviceName, 64, 'Listener Device'),
      approvedAt: Date.now(),
    });
    return true;
  }

  blockPeer(address, deviceId) {
    this.approvedPeers.delete(address);
    if (address) this.blockedPeers.add(address);
    if (deviceId) this.blockedPeers.add(deviceId);
  }

  isPeerApproved(address) {
    return this.approvedPeers.has(address) && !this.blockedPeers.has(address);
  }

  isDeviceTrusted(deviceId) {
    if (!deviceId || this.blockedPeers.has(deviceId)) return false;
    for (const peer of this.approvedPeers.values()) {
      if (peer.deviceId === deviceId) return true;
    }
    return false;
  }

  signPacket(type, payload = {}) {
    this.outboundSeq += 1;
    const envelope = {
      v: 1,
      sessionId: this.sessionId,
      senderId: this.localDeviceId,
      role: this.localRole,
      seq: this.outboundSeq,
      ts: Date.now(),
      nonce: generateRandomHex(8),
      type,
      payload,
    };

    if (this.sessionSecret) {
      const canonical = JSON.stringify({
        v: envelope.v,
        sessionId: envelope.sessionId,
        senderId: envelope.senderId,
        role: envelope.role,
        seq: envelope.seq,
        ts: envelope.ts,
        nonce: envelope.nonce,
        type: envelope.type,
        payload: envelope.payload,
      });
      envelope.sig = hmacSha256Hex(this.sessionSecret, canonical);
    }
    return JSON.stringify(envelope);
  }

  parseAndVerifyInbound(rawLine, peerAddress = '') {
    if (typeof rawLine !== 'string' || rawLine.length > 32768) {
      return { ok: false, reason: 'Malformed or oversized packet.' };
    }
    if (this.blockedPeers.has(peerAddress)) {
      return { ok: false, reason: 'Blocked device attempted communication.' };
    }

    let pkt;
    try {
      pkt = JSON.parse(rawLine);
    } catch {
      return { ok: false, reason: 'Invalid JSON packet.' };
    }

    if (
      !pkt ||
      pkt.v !== 1 ||
      !VALID_PACKET_TYPES.has(pkt.type) ||
      typeof pkt.senderId !== 'string' ||
      typeof pkt.seq !== 'number' ||
      typeof pkt.ts !== 'number' ||
      typeof pkt.nonce !== 'string'
    ) {
      return { ok: false, reason: 'Schema validation failed.' };
    }

    if (Math.abs(Date.now() - pkt.ts) > MAX_PACKET_AGE_MS) {
      return { ok: false, reason: 'Packet expired (anti-replay timestamp check).' };
    }

    const nonceKey = `${pkt.senderId}:${pkt.nonce}`;
    if (this.seenNonces.has(nonceKey)) {
      return { ok: false, reason: 'Replay nonce detected.' };
    }

    // Enforce monotonic sequence per sender
    const lastSeq = this.lastInboundSeqBySender.get(pkt.senderId) || 0;
    if (pkt.seq <= lastSeq && pkt.type !== SYNC_PACKET_TYPES.JOIN_REQUEST) {
      return { ok: false, reason: 'Stale sequence number rejected.' };
    }

    // JOIN_REQUEST is verified against PIN; all other frames require HMAC + Session match
    if (pkt.type !== SYNC_PACKET_TYPES.JOIN_REQUEST) {
      if (pkt.sessionId !== this.sessionId || !this.sessionSecret) {
        return { ok: false, reason: 'Session ID mismatch.' };
      }

      if (HOST_ONLY_COMMANDS.has(pkt.type)) {
        if (this.localRole === 'HOST') {
          return { ok: false, reason: 'Unauthorized host-command spoof rejected.' };
        }
        if (pkt.role !== 'HOST' || (this.hostDeviceId && pkt.senderId !== this.hostDeviceId)) {
          return { ok: false, reason: 'Non-host sender attempted host command.' };
        }
      }

      const expected = hmacSha256Hex(
        this.sessionSecret,
        JSON.stringify({
          v: pkt.v,
          sessionId: pkt.sessionId,
          senderId: pkt.senderId,
          role: pkt.role,
          seq: pkt.seq,
          ts: pkt.ts,
          nonce: pkt.nonce,
          type: pkt.type,
          payload: pkt.payload || {},
        })
      );
      if (typeof pkt.sig !== 'string' || !timingSafeEqual(pkt.sig, expected)) {
        return { ok: false, reason: 'Invalid HMAC signature (spoof/tamper blocked).' };
      }
    }

    // Sanitize track payload if present to block untrusted URLs/XSS (allow generated local Sync Test impulse without network URL)
    if (pkt.payload?.track) {
      if (pkt.payload.isTestImpulse === true || pkt.payload.track.externalSource === 'TEST_IMPULSE') {
        pkt.payload.track = {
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
      } else {
        const safeTrack = mediaSafety.sanitizeTrack(pkt.payload.track, { filterRingtones: false });
        if (!safeTrack) {
          return { ok: false, reason: 'Untrusted stream URL rejected from sync frame.' };
        }
        pkt.payload.track = safeTrack;
      }
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_PROGRESS) {
      const pct = Number(pkt.payload?.downloadPct);
      const readyState = String(pkt.payload?.readyState || '');
      if (!Number.isFinite(pct) || pct < 0 || pct > 100 || !VALID_READY_STATES.has(readyState)) {
        return { ok: false, reason: 'Invalid device readiness/progress payload rejected.' };
      }
      pkt.payload.downloadPct = Math.round(pct);
      pkt.payload.readyState = readyState;
      pkt.payload.trackId = mediaSafety.sanitizeText(String(pkt.payload?.trackId || ''), 64, '');
      pkt.payload.errorMessage = mediaSafety.sanitizeText(String(pkt.payload?.errorMessage || ''), 100, '');
      if (Number.isFinite(Number(pkt.payload?.rttMs))) {
        pkt.payload.rttMs = Math.min(10000, Math.max(0, Math.round(Number(pkt.payload.rttMs) * 10) / 10));
      }
      if (Number.isFinite(Number(pkt.payload?.p95RttMs))) {
        pkt.payload.p95RttMs = Math.min(10000, Math.max(0, Math.round(Number(pkt.payload.p95RttMs) * 10) / 10));
      }
      if (Number.isFinite(Number(pkt.payload?.outputLatencyMs))) {
        pkt.payload.outputLatencyMs = Math.min(500, Math.max(0, Math.round(Number(pkt.payload.outputLatencyMs) * 10) / 10));
      }
      if (Number.isFinite(Number(pkt.payload?.skewPpm))) {
        pkt.payload.skewPpm = Math.min(1000, Math.max(-1000, Math.round(Number(pkt.payload.skewPpm) * 10) / 10));
      }
      if (Number.isFinite(Number(pkt.payload?.clockOffsetMs))) {
        pkt.payload.clockOffsetMs = Math.min(86400000, Math.max(-86400000, Math.round(Number(pkt.payload.clockOffsetMs) * 10) / 10));
      }
      if (Number.isFinite(Number(pkt.payload?.driftMs))) {
        pkt.payload.driftMs = Math.min(60000, Math.max(-60000, Math.round(Number(pkt.payload.driftMs) * 10) / 10));
      }
      if (pkt.payload?.lastAction) {
        pkt.payload.lastAction = mediaSafety.sanitizeText(String(pkt.payload.lastAction), 24, 'IDLE');
      }
      if (pkt.payload?.engineName) {
        pkt.payload.engineName = mediaSafety.sanitizeText(String(pkt.payload.engineName), 36, 'EXPO_AV');
      }
      if (pkt.payload?.cacheKey) {
        pkt.payload.cacheKey = mediaSafety.sanitizeText(String(pkt.payload.cacheKey), 72, '');
      }
      if (Number.isFinite(Number(pkt.payload?.bytesWritten))) {
        pkt.payload.bytesWritten = Math.min(30 * 1024 * 1024, Math.max(0, Math.round(Number(pkt.payload.bytesWritten))));
      }
      if (Number.isFinite(Number(pkt.payload?.expectedBytes))) {
        pkt.payload.expectedBytes = Math.min(30 * 1024 * 1024, Math.max(-1, Math.round(Number(pkt.payload.expectedBytes))));
      }
      if (Number.isFinite(Number(pkt.payload?.chunkPort))) {
        const cp = Math.round(Number(pkt.payload.chunkPort));
        pkt.payload.chunkPort = cp >= 1024 && cp <= 65535 ? cp : 47834;
      }
      if (pkt.payload?.chunkSource) {
        pkt.payload.chunkSource = mediaSafety.sanitizeText(String(pkt.payload.chunkSource), 24, 'OWN_INTERNET');
      }
      if (Number.isFinite(Number(pkt.payload?.peerChunksReceived))) {
        pkt.payload.peerChunksReceived = Math.max(0, Math.round(Number(pkt.payload.peerChunksReceived)));
      }
    }

    if (pkt.type === SYNC_PACKET_TYPES.SYNC_ROSTER) {
      const rawDevices = Array.isArray(pkt.payload?.devices) ? pkt.payload.devices : [];
      if (rawDevices.length > 12) {
        return { ok: false, reason: 'Oversized session roster rejected.' };
      }
      pkt.payload.devices = rawDevices.map((d) => ({
        deviceId: mediaSafety.sanitizeText(String(d?.deviceId || ''), 64, ''),
        name: mediaSafety.sanitizeText(String(d?.name || 'Device'), 48, 'Device'),
        role: d?.role === 'HOST' ? 'HOST' : 'CLIENT',
        downloadPct: Math.min(100, Math.max(0, Math.round(Number(d?.downloadPct) || 0))),
        readyState: VALID_READY_STATES.has(String(d?.readyState || '')) ? d.readyState : DEVICE_READY_STATES.IDLE,
        rttMs: Math.max(0, Math.round((Number(d?.rttMs) || 0) * 10) / 10),
        clockOffsetMs: Number.isFinite(Number(d?.clockOffsetMs))
          ? Math.round(Number(d.clockOffsetMs) * 10) / 10
          : 0,
        outputLatencyMs: Number.isFinite(Number(d?.outputLatencyMs))
          ? Math.round(Number(d.outputLatencyMs) * 10) / 10
          : 0,
        skewPpm: Number.isFinite(Number(d?.skewPpm))
          ? Math.round(Number(d.skewPpm) * 10) / 10
          : 0,
        driftMs: Number.isFinite(Number(d?.driftMs)) ? Math.round(Number(d.driftMs) * 10) / 10 : 0,
        lastAction: mediaSafety.sanitizeText(String(d?.lastAction || 'IDLE'), 24, 'IDLE'),
        engineName: mediaSafety.sanitizeText(String(d?.engineName || ''), 36, ''),
        lanIp: mediaSafety.sanitizeText(String(d?.lanIp || ''), 45, ''),
        cacheKey: mediaSafety.sanitizeText(String(d?.cacheKey || ''), 72, ''),
        bytesWritten: Math.min(30 * 1024 * 1024, Math.max(0, Math.round(Number(d?.bytesWritten) || 0))),
        expectedBytes: Math.min(30 * 1024 * 1024, Math.max(-1, Math.round(Number(d?.expectedBytes) || -1))),
        chunkPort: Number(d?.chunkPort) >= 1024 && Number(d?.chunkPort) <= 65535 ? Math.round(Number(d.chunkPort)) : 47834,
        chunkSource: mediaSafety.sanitizeText(String(d?.chunkSource || ''), 24, ''),
        peerChunksReceived: Math.max(0, Math.round(Number(d?.peerChunksReceived) || 0)),
      }));
      if (pkt.payload?.nowPlaying) {
        pkt.payload.nowPlaying = {
          id: pkt.payload.nowPlaying.id,
          title: mediaSafety.sanitizeText(String(pkt.payload.nowPlaying.title || ''), 120, 'Track'),
          artistName: mediaSafety.sanitizeText(String(pkt.payload.nowPlaying.artistName || ''), 120, 'Artist'),
          albumArtUrl: mediaSafety.validateTrustedArtworkUrl(pkt.payload.nowPlaying.albumArtUrl),
          stateLabel: mediaSafety.sanitizeText(String(pkt.payload.nowPlaying.stateLabel || ''), 32, 'SYNCING'),
        };
      }
    }

    this.lastInboundSeqBySender.set(pkt.senderId, pkt.seq);
    this.seenNonces.add(nonceKey);
    if (this.seenNonces.size > 400) {
      const first = this.seenNonces.values().next().value;
      this.seenNonces.delete(first);
    }

    return { ok: true, packet: pkt };
  }

  reset() {
    this.sessionId = '';
    this.sessionSecret = '';
    this.pairingPin = '';
    this.hostDeviceId = '';
    this.localRole = 'NONE';
    this.outboundSeq = 0;
    this.lastInboundSeqBySender.clear();
    this.seenNonces.clear();
    this.approvedPeers.clear();
    this.blockedPeers.clear();
  }
}

export const DEFAULT_SYNC_POLICY = {
  ...DEFAULT_CLOCK_SYNC_POLICY,
  ...DEFAULT_TIMELINE_POLICY,
  ...DEFAULT_DRIFT_POLICY,
};

/**
 * Compatibility facade composing ClockSyncService, PlaybackTimelineScheduler,
 * and DriftController behind a unified policy contract.
 */
export class DriftCompensator {
  constructor(policy = {}) {
    this.policy = { ...DEFAULT_SYNC_POLICY, ...policy };
    this.clockSync = new ClockSyncService({ policy: this.policy });
    this.scheduler = new PlaybackTimelineScheduler({
      clockSync: this.clockSync,
      policy: this.policy,
    });
    this.driftController = new DriftController({
      clockSync: this.clockSync,
      policy: this.policy,
    });
  }

  get clockOffsetMs() {
    return this.clockSync.getOffsetMs();
  }

  get rttMs() {
    return this.clockSync.getRttMs();
  }

  get bestRttMs() {
    return this.clockSync.bestRttMs;
  }

  get medianRttMs() {
    return this.clockSync.medianRttMs;
  }

  get p75RttMs() {
    return this.clockSync.p75RttMs;
  }

  get sampleCount() {
    return this.clockSync.sampleCount;
  }

  get acceptedSampleCount() {
    return this.clockSync.acceptedSampleCount;
  }

  get rejectedOutlierCount() {
    return this.clockSync.rejectedOutlierCount;
  }

  get lastDriftMs() {
    return this.driftController.lastDriftMs;
  }

  get lastDriftAction() {
    return this.driftController.lastAction;
  }

  get lastLeadTimeMs() {
    return this.scheduler.lastLeadTimeMs;
  }

  set lastLeadTimeMs(val) {
    this.scheduler.lastLeadTimeMs = Number(val) || 0;
  }

  updateClockSample(t0ClientSent, t1HostRecv, t2HostSent, t3ClientRecv) {
    return this.clockSync.recordSample(t0ClientSent, t1HostRecv, t2HostSent, t3ClientRecv);
  }

  getEstimatedHostNowMs(nowLocalMs = Date.now()) {
    return this.clockSync.getHostNowMs(nowLocalMs);
  }

  computeScheduledStartPlan(opts = {}) {
    return this.scheduler.planHostStart({
      maxPeerP95RttMs: opts.maxPeerRttMs ?? opts.maxPeerP95RttMs,
      maxAudioStartLatencyMs: opts.maxAudioStartLatencyMs,
    });
  }

  computeScheduledStartEpochMs(avgRttMs = this.rttMs) {
    return this.scheduler.planHostStart({ maxPeerRttMs: avgRttMs }).targetHostStartEpochMs;
  }

  resolveScheduledStart({
    startAtHostMs,
    anchorPositionMs = 0,
    nowLocalMs = Date.now(),
    isBufferingAllowanceMs = 0,
  }) {
    return this.scheduler.resolveExecutionPlan({
      targetHostStartEpochMs: startAtHostMs,
      anchorPositionMs,
      nowLocalMs,
      bufferingAllowanceMs: isBufferingAllowanceMs,
    });
  }

  evaluateDrift({
    anchorPositionMs,
    hostEpochMs,
    localPositionMs,
    isBuffering = false,
    forceHardResync = false,
    nowLocalMs = Date.now(),
  }) {
    return this.driftController.evaluate({
      anchorPositionMs,
      hostEpochMs,
      actualPositionMs: localPositionMs,
      isBuffering,
      forceHardResync,
      nowLocalMs,
    });
  }

  getDiagnostics() {
    return {
      ...this.clockSync.getStats(),
      ...this.driftController.getTelemetry(),
      lastLeadTimeMs: this.scheduler.lastLeadTimeMs,
    };
  }

  reset() {
    this.clockSync.reset();
    this.scheduler.reset();
    this.driftController.reset();
  }
}

/**
 * Evaluates whether all active session devices (Host + connected Peers) have finished
 * temporarily caching the staged track and are Ready to Sync.
 */
export class SyncBarrierEvaluator {
  evaluate({ hostStatus, peers = [], allowPartialReady = false }) {
    const participants = [hostStatus, ...peers].filter(Boolean);
    const totalCount = participants.length;
    let readyCount = 0;
    let downloadingCount = 0;
    let errorCount = 0;

    for (const dev of participants) {
      if (dev.readyState === DEVICE_READY_STATES.READY || dev.readyState === DEVICE_READY_STATES.PLAYING) {
        readyCount += 1;
      } else if (dev.readyState === DEVICE_READY_STATES.ERROR) {
        errorCount += 1;
      } else if (dev.readyState === DEVICE_READY_STATES.DOWNLOADING) {
        downloadingCount += 1;
      }
    }

    const hostReady =
      hostStatus?.readyState === DEVICE_READY_STATES.READY ||
      hostStatus?.readyState === DEVICE_READY_STATES.PLAYING;
    const allNonErrorReady =
      totalCount > 0 && hostReady && readyCount + errorCount === totalCount;
    const hasReadyParticipants = Boolean(hostReady);

    return {
      totalCount,
      readyCount,
      downloadingCount,
      errorCount,
      hostReady: Boolean(hostReady),
      allReady: allNonErrorReady,
      hasReadyParticipants,
      shouldStartNow: allNonErrorReady || (Boolean(allowPartialReady) && Boolean(hostReady)),
    };
  }
}
