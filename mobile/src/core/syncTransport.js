/**
 * Open-Closed Transport Registry for multi-device group synchronization.
 * New transports (e.g., Hotspot/Wi-Fi LAN, Wi-Fi Direct, WebSocket relay) can be
 * registered via extension without modifying core sync/security/cache logic.
 */

const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

export function isValidPrivateLanHost(raw) {
  if (typeof raw !== 'string') return false;
  const hostOnly = raw.trim().split(':')[0];
  const m = IPV4_RE.exec(hostOnly);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  const c = Number(m[3]);
  const d = Number(m[4]);
  if (a > 255 || b > 255 || c > 255 || d > 255) return false;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

export class SyncTransportRegistry {
  constructor() {
    this.transports = new Map();
    this.defaultId = '';
  }

  register(transport) {
    if (
      !transport?.id ||
      typeof transport.startHost !== 'function' ||
      typeof transport.connectToHost !== 'function' ||
      typeof transport.sendPacketToPeer !== 'function' ||
      typeof transport.broadcastPacket !== 'function'
    ) {
      throw new Error('Transport must implement id, startHost, connectToHost, sendPacketToPeer, and broadcastPacket');
    }
    this.transports.set(transport.id, transport);
    if (!this.defaultId) {
      this.defaultId = transport.id;
    }
    return this;
  }

  get(id = this.defaultId) {
    return this.transports.get(id) || null;
  }

  getAll() {
    return Array.from(this.transports.values());
  }
}

export const syncTransportRegistry = new SyncTransportRegistry();
