import { generateRandomHex, hmacSha256Hex, timingSafeEqual } from '../utils/hmacSha256.js';
import { mediaSafety } from '../utils/mediaSafety.js';

export const SYNC_PACKET_TYPES = {
  JOIN_REQUEST: 'JOIN_REQUEST',
  JOIN_CHALLENGE: 'JOIN_CHALLENGE',
  JOIN_ACCEPT: 'JOIN_ACCEPT',
  JOIN_REJECT: 'JOIN_REJECT',
  SYNC_PREFETCH: 'SYNC_PREFETCH',
  SYNC_PREPARE: 'SYNC_PREPARE',
  SYNC_PLAY: 'SYNC_PLAY',
  SYNC_PAUSE: 'SYNC_PAUSE',
  SYNC_SEEK: 'SYNC_SEEK',
  SYNC_HEARTBEAT: 'SYNC_HEARTBEAT',
  BUFFER_STATUS: 'BUFFER_STATUS',
  CLOCK_PING: 'CLOCK_PING',
  CLOCK_PONG: 'CLOCK_PONG',
  HOST_KICK: 'HOST_KICK',
};

const HOST_ONLY_COMMANDS = new Set([
  SYNC_PACKET_TYPES.JOIN_ACCEPT,
  SYNC_PACKET_TYPES.JOIN_REJECT,
  SYNC_PACKET_TYPES.SYNC_PREFETCH,
  SYNC_PACKET_TYPES.SYNC_PREPARE,
  SYNC_PACKET_TYPES.SYNC_PLAY,
  SYNC_PACKET_TYPES.SYNC_PAUSE,
  SYNC_PACKET_TYPES.SYNC_SEEK,
  SYNC_PACKET_TYPES.SYNC_HEARTBEAT,
  SYNC_PACKET_TYPES.CLOCK_PONG,
  SYNC_PACKET_TYPES.HOST_KICK,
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

    // Sanitize track payload if present to block untrusted URLs/XSS
    if (pkt.payload?.track) {
      const safeTrack = mediaSafety.sanitizeTrack(pkt.payload.track, { filterRingtones: false });
      if (!safeTrack) {
        return { ok: false, reason: 'Untrusted stream URL rejected from sync frame.' };
      }
      pkt.payload.track = safeTrack;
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

/**
 * Estimates clock skew & RTT to compensate for low-network buffering delays
 * without stalling the host group or causing frequent seek stutters.
 */
export class DriftCompensator {
  constructor() {
    this.clockOffsetMs = 0;
    this.rttMs = 0;
    this.bestRttMs = Number.MAX_SAFE_INTEGER;
    this.sampleCount = 0;
    this.lastCorrectionTs = 0;
  }

  updateClockSample(t1ClientSent, t2HostRecv, t3HostSent, t4ClientRecv) {
    const rtt = Math.max(0, t4ClientRecv - t1ClientSent - Math.max(0, t3HostSent - t2HostRecv));
    const offset = ((t2HostRecv - t1ClientSent) + (t3HostSent - t4ClientRecv)) / 2;
    this.sampleCount += 1;

    if (this.sampleCount === 1) {
      this.rttMs = rtt;
      this.bestRttMs = rtt;
      this.clockOffsetMs = Math.round(offset);
    } else {
      // Favor low-RTT samples (minimal radio queuing jitter) for sub-15ms skew lock
      const isCleanSample = rtt <= this.bestRttMs + 25;
      const weight = isCleanSample ? 0.55 : 0.12;
      if (rtt < this.bestRttMs) {
        this.bestRttMs = rtt;
      }
      this.rttMs = Math.round(this.rttMs * 0.6 + rtt * 0.4);
      this.clockOffsetMs = Math.round(this.clockOffsetMs * (1 - weight) + offset * weight);
    }

    return { rttMs: this.rttMs, clockOffsetMs: this.clockOffsetMs };
  }

  getEstimatedHostNowMs() {
    return Date.now() + this.clockOffsetMs;
  }

  /**
   * Computes a tight future start timestamp on Host so all peers pre-buffer & unpause together.
   */
  computeScheduledStartEpochMs(avgRttMs = this.rttMs) {
    const leadMs = Math.min(680, Math.max(320, Math.round((avgRttMs || 40) * 0.6 + 340)));
    return Date.now() + leadMs;
  }

  /**
   * Computes whether a connected client drifted far enough to need a smooth catch-up seek
   * or a seamless micro-rate nudge (avoiding audible seek glitches).
   */
  evaluateDrift({ anchorPositionMs, hostEpochMs, localPositionMs, isBuffering }) {
    if (isBuffering) {
      return { shouldSeek: false, rateNudge: 1.0, targetPositionSec: localPositionMs / 1000, driftMs: 0 };
    }
    const elapsedSinceAnchor = Math.max(0, this.getEstimatedHostNowMs() - hostEpochMs);
    const expectedPosMs = anchorPositionMs + elapsedSinceAnchor;
    const driftMs = expectedPosMs - localPositionMs;
    const absDrift = Math.abs(driftMs);

    // >= 260ms drift -> smooth jump seek (with 1200ms cooldown)
    const cooldownOk = Date.now() - this.lastCorrectionTs > 1200;
    if (absDrift >= 260 && cooldownOk) {
      this.lastCorrectionTs = Date.now();
      const leadMs = Math.min(200, Math.round((this.rttMs || 30) / 2));
      return {
        shouldSeek: true,
        rateNudge: 1.0,
        targetPositionSec: Math.max(0, (expectedPosMs + leadMs) / 1000),
        driftMs: Math.round(driftMs),
      };
    }

    // 55ms..260ms micro-drift -> subtle pitch-preserving speed nudge instead of seek stutter
    if (absDrift >= 55) {
      const rateNudge = driftMs > 0 ? 1.04 : 0.96;
      return {
        shouldSeek: false,
        rateNudge,
        targetPositionSec: expectedPosMs / 1000,
        driftMs: Math.round(driftMs),
      };
    }

    return {
      shouldSeek: false,
      rateNudge: 1.0,
      targetPositionSec: expectedPosMs / 1000,
      driftMs: Math.round(driftMs),
    };
  }

  reset() {
    this.clockOffsetMs = 0;
    this.rttMs = 0;
    this.bestRttMs = Number.MAX_SAFE_INTEGER;
    this.sampleCount = 0;
    this.lastCorrectionTs = 0;
  }
}
