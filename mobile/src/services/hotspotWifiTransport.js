import { NativeEventEmitter, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { isValidPrivateLanHost, syncTransportRegistry } from '../core/syncTransport';

const { AirBeatsNative } = NativeModules;

export async function requestHotspotWifiPermissions() {
  if (Platform.OS !== 'android') return true;
  try {
    const perms = [];
    if (PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION) {
      perms.push(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
    }
    if (Platform.Version >= 33 && PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES) {
      perms.push(PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES);
    }
    if (perms.length === 0) return true;
    const res = await PermissionsAndroid.requestMultiple(perms);
    const locOk =
      res[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED;
    const nearbyOk =
      Platform.Version < 33 ||
      !PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES ||
      res[PermissionsAndroid.PERMISSIONS.NEARBY_WIFI_DEVICES] === PermissionsAndroid.RESULTS.GRANTED;
    return locOk || nearbyOk;
  } catch {
    return false;
  }
}

class HotspotWifiTransport {
  constructor() {
    this.id = 'hotspot-wifi';
    this.label = 'Host Hotspot + Listener Wi-Fi';
    this.emitter = AirBeatsNative ? new NativeEventEmitter(AirBeatsNative) : null;
  }

  subscribeEvents(listener) {
    if (!this.emitter) return () => {};
    const sub = this.emitter.addListener('AirBeatsSyncEvent', listener);
    return () => sub.remove();
  }

  async requestPermissions() {
    return requestHotspotWifiPermissions();
  }

  async getNetworkState() {
    if (!AirBeatsNative?.getNetworkSyncState) {
      return {
        wifiEnabled: false,
        wifiConnected: false,
        hotspotActive: false,
        localIp: '',
        gatewayIp: '',
        locationEnabled: true,
        locationPermissionGranted: false,
        deviceName: 'Unsupported',
      };
    }
    return AirBeatsNative.getNetworkSyncState();
  }

  async openHotspotSettings() {
    if (AirBeatsNative?.openHotspotSettings) {
      return AirBeatsNative.openHotspotSettings();
    }
    return false;
  }

  async openWifiSettings() {
    if (AirBeatsNative?.openWifiSettings) {
      return AirBeatsNative.openWifiSettings();
    }
    return false;
  }

  async openLocationSettings() {
    if (AirBeatsNative?.openLocationSettings) {
      return AirBeatsNative.openLocationSettings();
    }
    return false;
  }

  async startHost({ hostName, sessionId }) {
    if (!AirBeatsNative?.startHotspotHost) {
      throw new Error('Native Hotspot/Wi-Fi sync module unavailable in this runtime.');
    }
    await requestHotspotWifiPermissions();
    return AirBeatsNative.startHotspotHost(hostName || 'AirBeats Host', sessionId || '');
  }

  async startDiscovery() {
    if (!AirBeatsNative?.startHotspotDiscovery) return false;
    await requestHotspotWifiPermissions();
    return AirBeatsNative.startHotspotDiscovery();
  }

  async stopDiscovery() {
    if (AirBeatsNative?.stopHotspotDiscovery) {
      return AirBeatsNative.stopHotspotDiscovery().catch(() => false);
    }
    return false;
  }

  async connectToHost(hostAddress) {
    if (!AirBeatsNative?.connectToHotspotHost) {
      throw new Error('Native Hotspot/Wi-Fi sync module unavailable in this runtime.');
    }
    if (!isValidPrivateLanHost(hostAddress)) {
      throw new Error(
        'Enter a valid local Hotspot/Wi-Fi IP address (e.g. 192.168.43.1).'
      );
    }
    return AirBeatsNative.connectToHotspotHost(hostAddress);
  }

  async sendUdpClockPing(hostIp, port, seq) {
    if (!AirBeatsNative?.sendUdpClockPing) return false;
    return AirBeatsNative.sendUdpClockPing(hostIp, port, seq);
  }

  async getMonotonicMs() {
    if (AirBeatsNative?.getMonotonicMs) {
      return AirBeatsNative.getMonotonicMs();
    }
    return typeof globalThis.performance?.now === 'function' ? globalThis.performance.now() : Date.now();
  }

  async sendPacketToPeer(address, jsonLine) {
    if (!AirBeatsNative?.sendPacketToPeer) return false;
    return AirBeatsNative.sendPacketToPeer(address, jsonLine);
  }

  async broadcastPacket(jsonLine) {
    if (!AirBeatsNative?.broadcastPacket) return false;
    return AirBeatsNative.broadcastPacket(jsonLine);
  }

  async disconnectPeer(address) {
    if (!AirBeatsNative?.disconnectPeer) return true;
    return AirBeatsNative.disconnectPeer(address);
  }

  async stopSession() {
    if (!AirBeatsNative?.stopSyncSession) return true;
    return AirBeatsNative.stopSyncSession();
  }

  configureShutdownSecurity(sessionId, sessionSecret, deviceId, role) {
    if (AirBeatsNative?.configureShutdownSecurity) {
      return AirBeatsNative.configureShutdownSecurity(
        sessionId || '',
        sessionSecret || '',
        deviceId || '',
        role || ''
      ).catch(() => false);
    }
    return Promise.resolve(false);
  }
}

export const hotspotWifiTransport = new HotspotWifiTransport();
syncTransportRegistry.register(hotspotWifiTransport);
