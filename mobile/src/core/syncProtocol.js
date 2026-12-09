import { generateRandomHex, hmacSha256Hex, timingSafeEqual } from '../utils/hmacSha256.js';
import { mediaSafety } from '../utils/mediaSafety.js';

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
  BUFFER_STATUS: 'BUFFER_STATUS',
  CLOCK_PING: 'CLOCK_PING',
  CLOCK_PONG: 'CLOCK_PONG',
  HOST_KICK: 'HOST_KICK',
};

export const DEVICE_READY_STATES = {
  IDLE: 'IDLE',
  DOWNLOADING: 'DOWNLOADING',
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
        pkt.payload.rttMs = Math.min(10000, Math.max(0, Math.round(Number(pkt.payload.rttMs))));
      }
      if (Number.isFinite(Number(pkt.payload?.clockOffsetMs))) {
        pkt.payload.clockOffsetMs = Math.min(86400000, Math.max(-86400000, Math.round(Number(pkt.payload.clockOffsetMs))));
      }
      if (Number.isFinite(Number(pkt.payload?.driftMs))) {
        pkt.payload.driftMs = Math.min(60000, Math.max(-60000, Math.round(Number(pkt.payload.driftMs))));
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
        rttMs: Math.max(0, Math.round(Number(d?.rttMs) || 0)),
        driftMs: Number.isFinite(Number(d?.driftMs)) ? Math.round(Number(d.driftMs)) : 0,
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
  maxClockWindowSamples: 12,
  deadbandMs: 30,
  softTrimMaxMs: 180,
  minTrimRate: 0.985,
  maxTrimRate: 1.015,
  seekCooldownMs: 1100,
  minLeadMs: 250,
  maxLeadMs: 600,
  decoderWarmMs: 18,
  minArmLeadMs: 20,
  maxLateRecoveryMs: 180000,
};

function computePercentile(sortedAsc, p) {
  if (!sortedAsc.length) return 0;
  const idx = Math.min(sortedAsc.length - 1, Math.max(0, Math.floor((sortedAsc.length - 1) * p)));
  return sortedAsc[idx];
}

/**
 * NTP-style (t0, t1, t2, t3) clock estimator with RTT percentile outlier filtering,
 * trimmed-mean smoothing, scheduled start guard, and tiered deadband/rate/seek drift control.
 * Open for extension via injected policy thresholds without modifying core engine callers.
 */
export class DriftCompensator {
  constructor(policy = {}) {
    this.policy = { ...DEFAULT_SYNC_POLICY, ...policy };
    this.clockOffsetMs = 0;
    this.rttMs = 0;
    this.medianRttMs = 0;
    this.p75RttMs = 0;
    this.bestRttMs = Number.MAX_SAFE_INTEGER;
    this.sampleCount = 0;
    this.acceptedSampleCount = 0;
    this.rejectedOutlierCount = 0;
    this.clockSamples = [];
    this.lastCorrectionTs = 0;
    this.lastDriftMs = 0;
    this.lastDriftAction = 'IDLE';
    this.lastLeadTimeMs = 0;
  }

  /**
   * Records one round-trip time exchange using:
   *   t0 = client send, t1 = host receive, t2 = host send, t3 = client receive
   *   offset (theta) = ((t1 - t0) + (t2 - t3)) / 2
   *   delay (delta)  = (t3 - t0) - (t2 - t1)
   */
  updateClockSample(t0ClientSent, t1HostRecv, t2HostSent, t3ClientRecv) {
    const t0 = Number(t0ClientSent) || 0;
    const t1 = Number(t1HostRecv) || 0;
    const t2 = Number(t2HostSent) || t1;
    const t3 = Number(t3ClientRecv) || Date.now();

    const rtt = Math.max(0, (t3 - t0) - Math.max(0, t2 - t1));
    const rawOffset = ((t1 - t0) + (t2 - t3)) / 2;
    this.sampleCount += 1;

    if (rtt < this.bestRttMs) {
      this.bestRttMs = rtt;
    }

    this.clockSamples.push({ rtt, offset: rawOffset, ts: t3 });
    if (this.clockSamples.length > this.policy.maxClockWindowSamples) {
      this.clockSamples.shift();
    }

    const rttsAsc = this.clockSamples.map((s) => s.rtt).sort((a, b) => a - b);
    this.medianRttMs = computePercentile(rttsAsc, 0.5);
    this.p75RttMs = computePercentile(rttsAsc, 0.75);

    // Filter out high-RTT outliers once we have >= 3 samples; always keep at least 2 lowest-RTT samples
    let cleanSamples = this.clockSamples;
    let isOutlier = false;
    if (this.clockSamples.length >= 3) {
      const rttCeiling = Math.max(this.p75RttMs, this.medianRttMs * 1.35, this.bestRttMs + 18);
      cleanSamples = this.clockSamples
        .filter((s) => s.rtt <= rttCeiling)
        .sort((a, b) => a.rtt - b.rtt);
      if (cleanSamples.length < 2) {
        cleanSamples = [...this.clockSamples].sort((a, b) => a.rtt - b.rtt).slice(0, 2);
      }
      isOutlier = rtt > rttCeiling;
    }

    if (isOutlier) {
      this.rejectedOutlierCount += 1;
    } else {
      this.acceptedSampleCount += 1;
    }

    // Trimmed mean over clean offsets (trim lowest + highest offset when >= 5 clean samples exist)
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

  getEstimatedHostNowMs(nowLocalMs = Date.now()) {
    return nowLocalMs + this.clockOffsetMs;
  }

  /**
   * Computes scheduled start time on Host (`startAtHostMs = t_hostNow + leadTimeMs`)
   * accounting for RTT, decoder arming margin, and bounded to 250-600ms.
   */
  computeScheduledStartPlan({
    maxPeerRttMs = this.rttMs,
    armOverheadMs = 110,
    safetyMarginMs = 175,
  } = {}) {
    const observedRtt = Math.max(10, Number(maxPeerRttMs) || Number(this.rttMs) || 25);
    const rawLead = Math.round(observedRtt * 1.2 + armOverheadMs + safetyMarginMs);
    const leadTimeMs = Math.min(this.policy.maxLeadMs, Math.max(this.policy.minLeadMs, rawLead));
    this.lastLeadTimeMs = leadTimeMs;
    return {
      startAtHostMs: Date.now() + leadTimeMs,
      leadTimeMs,
    };
  }

  computeScheduledStartEpochMs(avgRttMs = this.rttMs) {
    return this.computeScheduledStartPlan({ maxPeerRttMs: avgRttMs }).startAtHostMs;
  }

  /**
   * Converts `startAtHostMs` to `startAtLocalMs = startAtHostMs - theta` and
   * cleanly handles on-time arming vs late command arrival.
   */
  resolveScheduledStart({
    startAtHostMs,
    anchorPositionMs = 0,
    nowLocalMs = Date.now(),
    isBufferingAllowanceMs = 0,
  }) {
    if (!Number.isFinite(Number(startAtHostMs))) {
      return {
        mode: 'IMMEDIATE',
        startAtLocalMs: nowLocalMs,
        waitMs: 0,
        startPositionSec: Math.max(0, anchorPositionMs / 1000),
        lateByMs: 0,
      };
    }

    const startAtLocalMs = Math.round(Number(startAtHostMs) - this.clockOffsetMs);
    const remainingMs = startAtLocalMs - nowLocalMs;

    if (remainingMs >= this.policy.minArmLeadMs) {
      const waitMs = Math.max(0, Math.round(remainingMs - this.policy.decoderWarmMs));
      return {
        mode: 'SCHEDULED',
        startAtLocalMs,
        waitMs,
        startPositionSec: Math.max(0, anchorPositionMs / 1000),
        lateByMs: 0,
      };
    }

    const lateByMs = Math.max(0, Math.round(nowLocalMs - startAtLocalMs));
    if (lateByMs > this.policy.maxLateRecoveryMs) {
      return {
        mode: 'STALE_WAIT_NEXT',
        startAtLocalMs,
        waitMs: 0,
        startPositionSec: Math.max(0, anchorPositionMs / 1000),
        lateByMs,
      };
    }

    const oneWayRttMs = Math.min(75, Math.round((this.rttMs || 20) / 2));
    const elapsedPosMs = Math.max(0, anchorPositionMs + lateByMs + oneWayRttMs + isBufferingAllowanceMs);
    return {
      mode: 'LATE_CATCHUP_SEEK',
      startAtLocalMs,
      waitMs: 0,
      startPositionSec: elapsedPosMs / 1000,
      lateByMs,
    };
  }

  /**
   * Evaluates tiered drift using:
   *   driftMs = actualPosMs - expectedPosMs
   *   - Deadband (|driftMs| <= 30ms): keep/restore 1.0x
   *   - Soft rate trim (30ms < |driftMs| <= 180ms): 0.985x..1.015x (slow if ahead, speed up if behind)
   *   - Hard seek resync (|driftMs| > 180ms or afterResyncEvent): direct seek + 1.0x
   */
  evaluateDrift({
    anchorPositionMs,
    hostEpochMs,
    localPositionMs,
    isBuffering = false,
    forceHardResync = false,
    nowLocalMs = Date.now(),
  }) {
    if (isBuffering) {
      this.lastDriftAction = 'BUFFERING_HOLD';
      return {
        action: 'BUFFERING_HOLD',
        shouldSeek: false,
        rateNudge: 1.0,
        targetPositionSec: Math.max(0, localPositionMs / 1000),
        driftMs: this.lastDriftMs,
        expectedPosMs: Math.max(0, localPositionMs),
      };
    }

    const elapsedSinceAnchor = Math.max(0, this.getEstimatedHostNowMs(nowLocalMs) - hostEpochMs);
    const expectedPosMs = Math.max(0, anchorPositionMs + elapsedSinceAnchor);
    const driftMs = Math.round(localPositionMs - expectedPosMs);
    const absDrift = Math.abs(driftMs);
    this.lastDriftMs = driftMs;

    if (absDrift <= this.policy.deadbandMs && !forceHardResync) {
      this.lastDriftAction = 'DEADBAND';
      return {
        action: 'DEADBAND',
        shouldSeek: false,
        rateNudge: 1.0,
        targetPositionSec: expectedPosMs / 1000,
        driftMs,
        expectedPosMs,
      };
    }

    const cooldownOk = nowLocalMs - this.lastCorrectionTs >= this.policy.seekCooldownMs;
    if ((absDrift > this.policy.softTrimMaxMs || forceHardResync) && cooldownOk) {
      this.lastCorrectionTs = nowLocalMs;
      this.lastDriftAction = 'SEEK_RESYNC';
      const seekSettleMs = Math.min(35, Math.round((this.rttMs || 16) / 2));
      return {
        action: 'SEEK_RESYNC',
        shouldSeek: true,
        rateNudge: 1.0,
        targetPositionSec: Math.max(0, (expectedPosMs + seekSettleMs) / 1000),
        driftMs,
        expectedPosMs,
      };
    }

    // Proportional gentle trim in [0.985x..1.015x]: ahead (drift > 0) -> slow down (<1.0); behind (drift < 0) -> speed up (>1.0)
    const span = Math.max(1, this.policy.softTrimMaxMs - this.policy.deadbandMs);
    const norm = Math.min(1, Math.max(0, (absDrift - this.policy.deadbandMs) / span));
    const maxOffset = Math.max(
      this.policy.maxTrimRate - 1.0,
      1.0 - this.policy.minTrimRate
    );
    const minOffset = maxOffset * 0.55;
    const offsetMag = minOffset + norm * (maxOffset - minOffset);
    const rawRate = driftMs > 0 ? 1.0 - offsetMag : 1.0 + offsetMag;
    const clampedRate = Number(
      Math.min(this.policy.maxTrimRate, Math.max(this.policy.minTrimRate, rawRate)).toFixed(4)
    );

    this.lastDriftAction = 'RATE_TRIM';
    return {
      action: 'RATE_TRIM',
      shouldSeek: false,
      rateNudge: clampedRate,
      targetPositionSec: expectedPosMs / 1000,
      driftMs,
      expectedPosMs,
    };
  }

  getDiagnostics() {
    return {
      clockOffsetMs: this.clockOffsetMs,
      rttMs: this.rttMs,
      medianRttMs: Math.round(this.medianRttMs),
      p75RttMs: Math.round(this.p75RttMs),
      bestRttMs: this.bestRttMs === Number.MAX_SAFE_INTEGER ? 0 : Math.round(this.bestRttMs),
      sampleCount: this.sampleCount,
      acceptedSampleCount: this.acceptedSampleCount,
      rejectedOutlierCount: this.rejectedOutlierCount,
      lastDriftMs: this.lastDriftMs,
      lastDriftAction: this.lastDriftAction,
      lastLeadTimeMs: this.lastLeadTimeMs,
    };
  }

  reset() {
    this.clockOffsetMs = 0;
    this.rttMs = 0;
    this.medianRttMs = 0;
    this.p75RttMs = 0;
    this.bestRttMs = Number.MAX_SAFE_INTEGER;
    this.sampleCount = 0;
    this.acceptedSampleCount = 0;
    this.rejectedOutlierCount = 0;
    this.clockSamples = [];
    this.lastCorrectionTs = 0;
    this.lastDriftMs = 0;
    this.lastDriftAction = 'IDLE';
    this.lastLeadTimeMs = 0;
  }
}

/**
 * Evaluates whether all active session devices (Host + connected Peers) have finished
 * temporarily caching the staged track and are Ready to Sync.
 */
export class SyncBarrierEvaluator {
  evaluate({ hostStatus, peers = [] }) {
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

    return {
      totalCount,
      readyCount,
      downloadingCount,
      errorCount,
      hostReady: Boolean(hostReady),
      allReady: allNonErrorReady,
      shouldStartNow: allNonErrorReady,
    };
  }
}
