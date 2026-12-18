import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { groupSyncService } from '../services/groupSyncService';

const GroupSyncContext = createContext(null);

export function GroupSyncProvider({ children }) {
  const [syncState, setSyncState] = useState({
    status: 'IDLE',
    transportId: 'hotspot-wifi',
    hostEndpoint: '',
    credentials: {},
    connectedPeers: [],
    pendingPeers: [],
    discoveredHosts: [],
    isScanning: false,
    localSyncStatus: {
      deviceId: '',
      name: 'This Device',
      role: 'NONE',
      downloadPct: 0,
      readyState: 'IDLE',
      errorMessage: '',
    },
    sessionDevices: [],
    nowPlaying: null,
    preselectedNext: null,
    readySummary: { totalCount: 0, readyCount: 0, downloadingCount: 0, errorCount: 0, allReady: false },
    rttMs: 0,
    clockOffsetMs: 0,
    syncDiagnostics: {
      clockOffsetMs: 0,
      skewPpm: 0,
      rttMs: 0,
      medianRttMs: 0,
      p75RttMs: 0,
      p95RttMs: 0,
      bestRttMs: 0,
      transportType: 'IDLE',
      activeEngine: 'EXPO_AV_FALLBACK',
      outputLatency: {
        route: 'SPEAKER',
        measuredOutputLatencyMs: 32,
        manualCalibrationOffsetMs: 0,
        totalOutputLatencyMs: 32,
        hardwareMeasured: false,
      },
      sampleCount: 0,
      acceptedSampleCount: 0,
      rejectedOutlierCount: 0,
      lastDriftMs: 0,
      lastRawDriftMs: 0,
      peakAbsDriftMs: 0,
      lastDriftAction: 'IDLE',
      seekResyncCount: 0,
      rateTrimCount: 0,
      leadTimeMs: 0,
      activeRate: 1.0,
      loggedSampleCount: 0,
      logs: [],
    },
    extraEvent: null,
  });

  useEffect(() => {
    const unsub = groupSyncService.subscribeUi((next) => {
      if (!next || typeof next !== 'object') return;
      setSyncState((prev) => ({
        ...prev,
        ...next,
        credentials: next.credentials || prev.credentials || {},
        connectedPeers: Array.isArray(next.connectedPeers) ? next.connectedPeers : [],
        pendingPeers: Array.isArray(next.pendingPeers) ? next.pendingPeers : [],
        discoveredHosts: Array.isArray(next.discoveredHosts) ? next.discoveredHosts : [],
        sessionDevices: Array.isArray(next.sessionDevices) ? next.sessionDevices : [],
        preselectedNext: 'preselectedNext' in next ? next.preselectedNext : prev.preselectedNext,
        syncDiagnostics: next.syncDiagnostics || prev.syncDiagnostics,
      }));
    });
    return unsub;
  }, []);

  const startHosting = useCallback(() => groupSyncService.startHosting(), []);
  const stopSession = useCallback(() => groupSyncService.stopSession(), []);
  const joinHost = useCallback((args) => groupSyncService.joinHost(args), []);
  const approvePeer = useCallback((addr) => groupSyncService.approvePendingPeer(addr), []);
  const rejectPeer = useCallback((addr) => groupSyncService.rejectPendingPeer(addr), []);
  const kickPeer = useCallback((addr) => groupSyncService.kickPeer(addr), []);
  const startDiscovery = useCallback(() => groupSyncService.startDiscovery(), []);
  const stopDiscovery = useCallback(() => groupSyncService.stopDiscovery(), []);
  const openHotspotSettings = useCallback(() => groupSyncService.openHotspotSettings(), []);
  const openWifiSettings = useCallback(() => groupSyncService.openWifiSettings(), []);
  const openLocationSettings = useCallback(() => groupSyncService.openLocationSettings(), []);
  const forceStartReadySession = useCallback(() => groupSyncService.forceStartReadySession(), []);
  const getNetworkState = useCallback(() => groupSyncService.getNetworkState(), []);
  const setManualLatencyOffsetMs = useCallback(
    (ms) => groupSyncService.setManualLatencyOffsetMs(ms),
    []
  );
  const startSyncTestMode = useCallback(() => groupSyncService.startSyncTestMode(), []);
  const exportSyncTelemetryCsv = useCallback(() => groupSyncService.exportSyncTelemetryCsv(), []);
  const exportSyncTelemetryJson = useCallback(() => groupSyncService.exportSyncTelemetryJson(), []);
  const preselectHostNextTrack = useCallback(
    (track) => groupSyncService.preselectHostNextTrack(track),
    []
  );
  const clearPreselectedNextTrack = useCallback(
    () => groupSyncService.clearPreselectedNextTrack(),
    []
  );

  const value = useMemo(
    () => ({
      ...syncState,
      isHosting: syncState.status === 'HOSTING',
      isClientConnected:
        syncState.status === 'CONNECTED' || syncState.status === 'RECONNECTING',
      isReconnecting: syncState.status === 'RECONNECTING',
      startHosting,
      stopSession,
      joinHost,
      approvePeer,
      rejectPeer,
      kickPeer,
      startDiscovery,
      stopDiscovery,
      openHotspotSettings,
      openWifiSettings,
      openLocationSettings,
      forceStartReadySession,
      getNetworkState,
      setManualLatencyOffsetMs,
      startSyncTestMode,
      exportSyncTelemetryCsv,
      exportSyncTelemetryJson,
      preselectHostNextTrack,
      clearPreselectedNextTrack,
    }),
    [
      syncState,
      startHosting,
      stopSession,
      joinHost,
      approvePeer,
      rejectPeer,
      kickPeer,
      startDiscovery,
      stopDiscovery,
      openHotspotSettings,
      openWifiSettings,
      openLocationSettings,
      forceStartReadySession,
      getNetworkState,
      setManualLatencyOffsetMs,
      startSyncTestMode,
      exportSyncTelemetryCsv,
      exportSyncTelemetryJson,
      preselectHostNextTrack,
      clearPreselectedNextTrack,
    ]
  );

  return (
    <GroupSyncContext.Provider value={value}>
      {children}
    </GroupSyncContext.Provider>
  );
}

export function useGroupSync() {
  const ctx = useContext(GroupSyncContext);
  if (!ctx) {
    throw new Error('useGroupSync must be used inside GroupSyncProvider');
  }
  return ctx;
}
