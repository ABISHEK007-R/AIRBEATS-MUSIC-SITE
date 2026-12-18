import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { networkHealthService } from '../services/networkHealthService';
import { offlineDownloadManager } from '../services/offlineDownloadManager';

const DownloadContext = createContext(null);

export function DownloadProvider({ children }) {
  const [snapshot, setSnapshot] = useState(() => offlineDownloadManager.getSnapshot());
  const [networkState, setNetworkState] = useState(() => networkHealthService.getSnapshot());

  useEffect(() => {
    networkHealthService.start();
    offlineDownloadManager.init().catch(() => {});
    const unsubDl = offlineDownloadManager.subscribe(setSnapshot);
    const unsubNet = networkHealthService.subscribe(setNetworkState);
    return () => {
      unsubDl();
      unsubNet();
    };
  }, []);

  const isDownloaded = useCallback(
    (track) => offlineDownloadManager.isDownloaded(track),
    [snapshot]
  );

  const isDownloadingOrQueued = useCallback(
    (track) => offlineDownloadManager.isDownloadingOrQueued(track),
    [snapshot]
  );

  const getTrackDownloadState = useCallback(
    (track) => offlineDownloadManager.getTrackState(track),
    [snapshot]
  );

  const downloadTrack = useCallback((track) => offlineDownloadManager.downloadTrack(track), []);

  const downloadMissingPlaylist = useCallback(
    (playlist) => offlineDownloadManager.downloadMissingFromPlaylist(playlist),
    []
  );

  const getMissingPlaylistInfo = useCallback(
    (playlist) =>
      offlineDownloadManager.getMissingTracks(
        (playlist?.tracks || []).map((entry) => entry?.track || entry).filter(Boolean)
      ),
    [snapshot]
  );

  const removeDownload = useCallback(
    (trackOrKey) => offlineDownloadManager.removeDownload(trackOrKey),
    []
  );

  const clearAllDownloads = useCallback(
    () => offlineDownloadManager.clearAllDownloads(),
    []
  );

  const refreshNetworkState = useCallback(
    () => networkHealthService.refreshConnectivity({ force: true }),
    []
  );

  const setLowBandwidthMode = useCallback(
    (enabled) => networkHealthService.setLowBandwidthMode(enabled),
    []
  );

  const verifyLoopbackProxy = useCallback(
    () => networkHealthService.verifyLoopbackProxy(),
    []
  );

  const value = useMemo(
    () => ({
      completedDownloads: snapshot.completed,
      activeDownloads: snapshot.active,
      downloadStats: snapshot.stats,
      isOffline: networkState.isOffline,
      isSlowConnection: networkState.isSlowConnection,
      manualLowBandwidthMode: Boolean(networkState.manualLowBandwidthMode),
      loopbackProxyStatus: networkState.loopbackProxyStatus || {
        verified: true,
        detail: '127.0.0.1 loopback HTTP proxy allowed',
      },
      downstreamKbps: networkState.downstreamKbps,
      isDownloaded,
      isDownloadingOrQueued,
      getTrackDownloadState,
      downloadTrack,
      downloadMissingPlaylist,
      getMissingPlaylistInfo,
      removeDownload,
      clearAllDownloads,
      refreshNetworkState,
      setLowBandwidthMode,
      verifyLoopbackProxy,
    }),
    [
      snapshot,
      networkState,
      isDownloaded,
      isDownloadingOrQueued,
      getTrackDownloadState,
      downloadTrack,
      downloadMissingPlaylist,
      getMissingPlaylistInfo,
      removeDownload,
      clearAllDownloads,
      refreshNetworkState,
      setLowBandwidthMode,
      verifyLoopbackProxy,
    ]
  );

  return <DownloadContext.Provider value={value}>{children}</DownloadContext.Provider>;
}

export function useDownloads() {
  const ctx = useContext(DownloadContext);
  if (!ctx) {
    throw new Error('useDownloads must be used inside DownloadProvider');
  }
  return ctx;
}
