import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { bluetoothSyncService } from '../services/bluetoothSyncService';

const BluetoothSyncContext = createContext(null);

export function BluetoothSyncProvider({ children }) {
  const [syncState, setSyncState] = useState({
    status: 'IDLE',
    credentials: {},
    connectedPeers: [],
    pendingPeers: [],
    discoveredDevices: [],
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
    readySummary: { totalCount: 0, readyCount: 0, downloadingCount: 0, errorCount: 0, allReady: false },
    rttMs: 0,
    clockOffsetMs: 0,
    extraEvent: null,
  });

  useEffect(() => {
    const unsub = bluetoothSyncService.subscribeUi((next) => {
      setSyncState(next);
    });
    return unsub;
  }, []);

  const startHosting = useCallback(() => bluetoothSyncService.startHosting(), []);
  const stopSession = useCallback(() => bluetoothSyncService.stopSession(), []);
  const joinHost = useCallback((args) => bluetoothSyncService.joinHost(args), []);
  const approvePeer = useCallback((addr) => bluetoothSyncService.approvePendingPeer(addr), []);
  const rejectPeer = useCallback((addr) => bluetoothSyncService.rejectPendingPeer(addr), []);
  const kickPeer = useCallback((addr) => bluetoothSyncService.kickPeer(addr), []);
  const listPairedDevices = useCallback(() => bluetoothSyncService.listPairedDevices(), []);
  const startDiscovery = useCallback(() => bluetoothSyncService.startDiscovery(), []);
  const stopDiscovery = useCallback(() => bluetoothSyncService.stopDiscovery(), []);
  const promptEnableBluetooth = useCallback(() => bluetoothSyncService.promptEnableBluetooth(), []);
  const openLocationSettings = useCallback(() => bluetoothSyncService.openLocationSettings(), []);
  const requestHostDiscoverable = useCallback((sec) => bluetoothSyncService.requestHostDiscoverable(sec), []);
  const forceStartReadySession = useCallback(() => bluetoothSyncService.forceStartReadySession(), []);
  const getDeviceStatus = useCallback(() => bluetoothSyncService.getDeviceStatus(), []);

  const value = useMemo(
    () => ({
      ...syncState,
      isHosting: syncState.status === 'HOSTING',
      isClientConnected: syncState.status === 'CONNECTED',
      startHosting,
      stopSession,
      joinHost,
      approvePeer,
      rejectPeer,
      kickPeer,
      listPairedDevices,
      startDiscovery,
      stopDiscovery,
      promptEnableBluetooth,
      openLocationSettings,
      requestHostDiscoverable,
      forceStartReadySession,
      getDeviceStatus,
    }),
    [
      syncState,
      startHosting,
      stopSession,
      joinHost,
      approvePeer,
      rejectPeer,
      kickPeer,
      listPairedDevices,
      startDiscovery,
      stopDiscovery,
      promptEnableBluetooth,
      openLocationSettings,
      requestHostDiscoverable,
      forceStartReadySession,
      getDeviceStatus,
    ]
  );

  return (
    <BluetoothSyncContext.Provider value={value}>
      {children}
    </BluetoothSyncContext.Provider>
  );
}

export function useBluetoothSync() {
  const ctx = useContext(BluetoothSyncContext);
  if (!ctx) {
    throw new Error('useBluetoothSync must be used inside BluetoothSyncProvider');
  }
  return ctx;
}
