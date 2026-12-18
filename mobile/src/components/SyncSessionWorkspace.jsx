import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  NativeModules,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  GlassSurface,
  GlassPressable,
  GlassBackdrop,
} from './PureGlassUI';
import { SYNC_CONFIG } from '../config/syncConfig';
import { useGroupSync } from '../context/GroupSyncContext';
import { usePlayer } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { COLORS, GLASS_SHADOWS, MONO_FONT, RADII } from '../theme/colors';

function formatSignedMs(val) {
  const num = Math.round(Number(val) || 0);
  return `${num >= 0 ? '+' : ''}${num} ms`;
}

function getDeviceBadgeInfo(dev) {
  const st = dev?.readyState || 'IDLE';
  const pct = Math.min(100, Math.max(0, Math.round(Number(dev?.downloadPct) || 0)));
  if (st === 'PLAYING') {
    return pct < 100
      ? { label: `Playing • ${pct}%`, tone: 'ready' }
      : { label: 'Playing • 100%', tone: 'ready' };
  }
  if (st === 'READY') {
    return pct < 100
      ? { label: `Ready • ${pct}%`, tone: 'ready' }
      : { label: 'Ready to Sync', tone: 'ready' };
  }
  if (st === 'DECODING') {
    return { label: 'Decoding PCM', tone: 'downloading' };
  }
  if (st === 'DOWNLOADING') {
    return { label: `Caching ${pct}%`, tone: 'downloading' };
  }
  if (st === 'ERROR') return { label: 'Error', tone: 'error' };
  return { label: 'Waiting', tone: 'idle' };
}

function getSyncLockQuality({ isHosting, isClientConnected, isReconnecting, diag }) {
  if (isReconnecting) {
    return {
      label: 'RECONNECTING',
      tone: 'warn',
      sub: 'Preserving Hotspot session across background transition...',
    };
  }
  if (isHosting) {
    return {
      label: 'MASTER CLOCK',
      tone: 'good',
      sub: SYNC_CONFIG.progressiveDownloadEnabled
        ? 'Keep-alive active • Starts synced playback at 30%'
        : 'Keep-alive active • SHA-256 verified + PCM decoded',
    };
  }
  if (!isClientConnected) {
    return {
      label: 'STANDBY',
      tone: 'idle',
      sub: 'Connect over Host Hotspot Wi-Fi',
    };
  }
  const absDrift = Math.abs(Number(diag?.lastDriftMs) || 0);
  const samples = Number(diag?.acceptedSampleCount) || 0;
  if (samples < 2) {
    return {
      label: 'CALIBRATING',
      tone: 'warn',
      sub: 'Locking UDP MONOTONIC clock offset...',
    };
  }
  if (absDrift <= SYNC_CONFIG.deadbandMs) {
    return {
      label: 'LOCKED • TIGHT',
      tone: 'good',
      sub: `Within ±${SYNC_CONFIG.deadbandMs} ms deadband (${formatSignedMs(diag?.lastDriftMs)})`,
    };
  }
  if (absDrift <= SYNC_CONFIG.hardSeekThresholdMs) {
    return {
      label: 'TRIMMING RATE',
      tone: 'warn',
      sub: `${Number(diag?.activeRate || 1).toFixed(4)}x smooth catch-up`,
    };
  }
  return {
    label: 'RESYNCING',
    tone: 'danger',
    sub: 'Aligning to timeline anchor',
  };
}

function getEngineLabel(activeEngine) {
  const str = String(activeEngine || '');
  if (str.includes('OBOE')) return 'Oboe Low-Latency';
  if (str.includes('PROGRESSIVE_30')) return '30% Progressive';
  if (str.includes('RNTP')) return 'ExoPlayer Background';
  return 'Expo AV Balanced';
}

export function SyncSessionWorkspace({ isActiveScreen = true, onClose = null }) {
  const { colors } = useTheme();
  const { currentTrack } = usePlayer();
  const {
    isHosting,
    isClientConnected,
    isReconnecting,
    hostEndpoint,
    credentials,
    connectedPeers,
    pendingPeers,
    discoveredHosts,
    isScanning,
    localSyncStatus,
    sessionDevices,
    nowPlaying,
    preselectedNext,
    readySummary,
    syncDiagnostics,
    extraEvent,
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
    clearPreselectedNextTrack,
  } = useGroupSync();

  const [roleTab, setRoleTab] = useState('HOST'); // HOST | JOIN
  const [selectedAddress, setSelectedAddress] = useState('');
  const [manualHostIp, setManualHostIp] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [loadingNet, setLoadingNet] = useState(false);
  const [scanError, setScanError] = useState('');
  const [netState, setNetState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showTelemetry, setShowTelemetry] = useState(true);
  const [sliderWidth, setSliderWidth] = useState(240);
  const scrollViewRef = useRef(null);
  const telemetryYRef = useRef(420);
  const calibrationYRef = useRef(180);

  const handleFocusDeviceCalibrate = () => {
    setShowTelemetry(true);
    setTimeout(() => {
      scrollViewRef.current?.scrollTo({
        y: Math.max(0, telemetryYRef.current + calibrationYRef.current - 14),
        animated: true,
      });
    }, 60);
  };

  const sessionActive = isHosting || isClientConnected || isReconnecting;
  const thresholdPct = SYNC_CONFIG.syncStartThresholdPct || 30;

  const outLatency = syncDiagnostics?.outputLatency || {};
  const manualOffsetMs = Math.round(Number(outLatency.manualCalibrationOffsetMs) || 0);
  const manualOffsetPct = Math.min(
    100,
    Math.max(
      0,
      ((manualOffsetMs - SYNC_CONFIG.manualOffsetMinMs) /
        (SYNC_CONFIG.manualOffsetMaxMs - SYNC_CONFIG.manualOffsetMinMs)) *
        100
    )
  );
  const totalLatencyMs = Math.round(Number(outLatency.totalOutputLatencyMs) || 32);
  const hardwareLatencyMs = Math.round(Number(outLatency.measuredOutputLatencyMs) || 32);
  const audioRoute = outLatency.route || 'SPEAKER';
  const activeEngineCode = syncDiagnostics?.activeEngine || 'EXPO_AV_FALLBACK';
  const clockTransport = syncDiagnostics?.transportType || 'IDLE';

  const handleSliderLocation = (locationX) => {
    if (!sliderWidth) return;
    const ratio = Math.min(1, Math.max(0, Number(locationX) / sliderWidth));
    const step = Math.max(1, SYNC_CONFIG.manualOffsetStepMs || 1);
    const raw =
      SYNC_CONFIG.manualOffsetMinMs +
      ratio * (SYNC_CONFIG.manualOffsetMaxMs - SYNC_CONFIG.manualOffsetMinMs);
    const nextOffset = Math.round(raw / step) * step;
    setManualLatencyOffsetMs(nextOffset).catch(() => {});
  };

  const handleRunSyncTest = async () => {
    try {
      await startSyncTestMode();
      Alert.alert(
        'Sync Test Mode Queued',
        '1-second impulse click track queued. Once all devices report Ready, record them together with a third phone to measure alignment.'
      );
    } catch (err) {
      Alert.alert('Sync Test Mode', err.message || 'Unable to start Sync Test Mode.');
    }
  };

  const handleExportTelemetry = async (format) => {
    try {
      const payload = format === 'json' ? exportSyncTelemetryJson() : exportSyncTelemetryCsv();
      const ext = format === 'json' ? 'json' : 'csv';
      const fileName = `airbeats-sync-drift-${Date.now()}.${ext}`;
      const mimeType = format === 'json' ? 'application/json' : 'text/csv';
      if (NativeModules.AirBeatsNative?.writeDownloadsFile) {
        try {
          const savedPath = await NativeModules.AirBeatsNative.writeDownloadsFile(
            fileName,
            payload,
            mimeType
          );
          Alert.alert('Drift Log Saved', `Saved to Downloads: ${savedPath || fileName}`);
          return;
        } catch {
          // Fallback to OS Share sheet
        }
      }
      await Share.share({
        title: `AirBeats Sync Drift (${ext.toUpperCase()})`,
        message: payload,
      });
    } catch (err) {
      Alert.alert('Export Failed', err.message || 'Unable to export sync telemetry.');
    }
  };

  const runDiscoveryScan = useCallback(async () => {
    setLoadingNet(true);
    setScanError('');
    try {
      const info = await getNetworkState();
      setNetState(info);
      await startDiscovery();
    } catch (err) {
      setScanError(err.message || 'Unable to scan local Wi-Fi.');
    } finally {
      setLoadingNet(false);
    }
  }, [getNetworkState, startDiscovery]);

  useEffect(() => {
    if (!isActiveScreen) {
      stopDiscovery().catch(() => {});
      return undefined;
    }

    getNetworkState().then(setNetState).catch(() => {});
    if (!sessionActive && roleTab === 'JOIN') {
      runDiscoveryScan();
    } else if (sessionActive) {
      stopDiscovery().catch(() => {});
    }

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && isActiveScreen) {
        getNetworkState().then(setNetState).catch(() => {});
        if (!sessionActive && roleTab === 'JOIN') {
          runDiscoveryScan();
        }
      }
    });

    return () => {
      sub.remove();
      stopDiscovery().catch(() => {});
    };
  }, [isActiveScreen, sessionActive, roleTab, runDiscoveryScan, stopDiscovery, getNetworkState]);

  const handleHostStart = async () => {
    setBusy(true);
    try {
      const info = await getNetworkState();
      setNetState(info);
      await startHosting();
    } catch (err) {
      Alert.alert('Host Error', err.message || 'Unable to start Host session.');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectHost = (host) => {
    setSelectedAddress(host.address);
    setManualHostIp(host.address);
  };

  const handleJoinHost = async () => {
    const targetAddr = (manualHostIp.trim() || selectedAddress).trim();
    if (!targetAddr) {
      Alert.alert('Host Needed', 'Select a detected Host or enter the Host LAN IP.');
      return;
    }
    if (pinInput.trim().length < 4) {
      Alert.alert('Pairing PIN', 'Enter the 6-digit Pairing PIN shown on the Host phone.');
      return;
    }
    setBusy(true);
    try {
      await joinHost({ hostAddress: targetAddr, pairingPin: pinInput.trim() });
    } catch (err) {
      Alert.alert(
        'Connection Failed',
        err.message || 'Check you are connected to the Host Hotspot Wi-Fi and PIN is valid.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleKickRosterDevice = (dev) => {
    const match = connectedPeers.find(
      (p) => (p.deviceId && p.deviceId === dev.deviceId) || p.name === dev.name
    );
    if (match?.address) kickPeer(match.address);
  };

  const lockInfo = getSyncLockQuality({
    isHosting,
    isClientConnected,
    isReconnecting,
    diag: syncDiagnostics,
  });
  const playingTrack =
    nowPlaying ||
    (currentTrack
      ? {
          title: currentTrack.title,
          artistName: currentTrack.artistName,
          albumArtUrl: currentTrack.albumArtUrl,
          stateLabel: 'LOCAL READY',
        }
      : null);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <GlassBackdrop variant="sync" />

      <View style={[styles.topBar, { borderBottomColor: colors.glassBorderSubtle }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrow, { color: colors.syncAccent }]}>MASTER CLOCK // HOTSPOT LAN</Text>
          <Text style={[styles.heading, { color: colors.text }]}>Group Sync</Text>
        </View>
        {onClose && (
          <GlassPressable style={styles.closeBtn} onPress={onClose}>
            <Ionicons name="close" size={18} color={COLORS.text} />
          </GlassPressable>
        )}
      </View>

      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: onClose ? 40 : currentTrack ? 172 : 108 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <GlassSurface
          elevated
          leftAccentColor={lockInfo.tone === 'good' ? COLORS.syncAccent : COLORS.primaryGlow}
          accentColor={lockInfo.tone === 'good' ? COLORS.syncBorder : null}
          style={styles.lockHero}
        >
          <View style={styles.lockLeft}>
            <View
              style={[
                styles.lockDot,
                lockInfo.tone === 'good' && { backgroundColor: COLORS.syncAccent },
                lockInfo.tone === 'warn' && { backgroundColor: COLORS.gold },
                lockInfo.tone === 'danger' && { backgroundColor: COLORS.danger },
                lockInfo.tone === 'idle' && { backgroundColor: COLORS.textSubtle },
              ]}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.lockTitle}>{lockInfo.label}</Text>
              <Text style={styles.lockSub}>{lockInfo.sub}</Text>
            </View>
          </View>

          <View style={styles.telemetryToggleWrap}>
            <Text style={styles.telemetryToggleLabel}>HUD</Text>
            <Switch
              value={showTelemetry}
              onValueChange={setShowTelemetry}
              trackColor={{ false: COLORS.surfacePressed, true: COLORS.syncMuted }}
              thumbColor={showTelemetry ? COLORS.syncAccent : COLORS.textMuted}
            />
          </View>
        </GlassSurface>

        {extraEvent?.securityAlert ? (
          <GlassSurface accentColor={COLORS.danger} style={styles.errorBanner}>
            <Ionicons name="shield-outline" size={16} color={COLORS.danger} />
            <Text style={styles.errorText}>{extraEvent.securityAlert}</Text>
          </GlassSurface>
        ) : null}

        {scanError ? (
          <GlassSurface accentColor={COLORS.danger} style={styles.errorBanner}>
            <Ionicons name="alert-circle-outline" size={16} color={COLORS.danger} />
            <Text style={styles.errorText}>{scanError}</Text>
          </GlassSurface>
        ) : null}

        {netState && netState.locationEnabled === false && !sessionActive && (
          <GlassSurface accentColor={COLORS.gold} style={styles.errorBanner}>
            <Ionicons name="location-outline" size={16} color={COLORS.gold} />
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={[styles.errorText, { color: COLORS.text }]}>
                Android Location enables automatic Host discovery over Hotspot Wi-Fi.
              </Text>
              <TouchableOpacity
                style={styles.smallTextBtn}
                onPress={() => openLocationSettings().catch(() => {})}
              >
                <Text style={styles.smallTextBtnLabel}>Open Location Settings</Text>
              </TouchableOpacity>
            </View>
          </GlassSurface>
        )}

        {!sessionActive ? (
          <>
            <View style={styles.segmentWrap}>
              <GlassPressable
                style={[styles.segmentBtn, roleTab === 'HOST' && styles.segmentBtnActive]}
                onPress={() => setRoleTab('HOST')}
              >
                <Ionicons
                  name="radio"
                  size={16}
                  color={roleTab === 'HOST' ? COLORS.ctaText : COLORS.textMuted}
                />
                <Text
                  style={[styles.segmentText, roleTab === 'HOST' && styles.segmentTextActive]}
                >
                  Host Session
                </Text>
              </GlassPressable>
              <GlassPressable
                style={[styles.segmentBtn, roleTab === 'JOIN' && styles.segmentBtnActive]}
                onPress={() => setRoleTab('JOIN')}
              >
                <Ionicons
                  name="wifi"
                  size={16}
                  color={roleTab === 'JOIN' ? COLORS.ctaText : COLORS.textMuted}
                />
                <Text
                  style={[styles.segmentText, roleTab === 'JOIN' && styles.segmentTextActive]}
                >
                  Join Listener
                </Text>
              </GlassPressable>
            </View>

            {roleTab === 'HOST' ? (
              <GlassSurface style={styles.panel}>
                <Text style={styles.panelTitle}>Broadcast Master Clock over Hotspot</Text>
                <Text style={styles.panelCopy}>
                  {SYNC_CONFIG.progressiveDownloadEnabled
                    ? `Enable Personal Hotspot so friends connect over local Wi-Fi. Devices start synced playback once everyone reaches ${thresholdPct}% while the remaining ${100 - thresholdPct}% caches in background.`
                    : 'Enable Personal Hotspot (prefer 5 GHz band in AP settings if supported) so listeners connect over local Wi-Fi. Tracks are SHA-256 verified and PCM-decoded before scheduled playback.'}
                </Text>

                <View style={styles.infoStrip}>
                  <Ionicons name="hardware-chip-outline" size={16} color={COLORS.primaryGlow} />
                  <Text style={styles.infoStripText}>
                    Status:{' '}
                    {netState?.hotspotActive
                      ? `Hotspot active${netState?.supports5GhzBand ? ' • 5 GHz recommended for <5 ms jitter' : ''}`
                      : `Turn Hotspot ON${netState?.supports5GhzBand ? ' (prefer 5 GHz AP band)' : ' before friends join'}`}
                  </Text>
                </View>

                <GlassPressable
                  style={styles.secondaryPillBtn}
                  onPress={() => openHotspotSettings().catch(() => {})}
                >
                  <Ionicons name="settings-outline" size={16} color={COLORS.text} />
                  <Text style={styles.secondaryPillText}>Personal Hotspot Settings</Text>
                </GlassPressable>

                <GlassPressable
                  style={styles.primaryCtaBtn}
                  onPress={handleHostStart}
                  disabled={busy}
                >
                  {busy ? (
                    <ActivityIndicator color={COLORS.ctaText} />
                  ) : (
                    <>
                      <Ionicons name="radio" size={18} color={COLORS.ctaText} />
                      <Text style={styles.primaryCtaText}>Start Hosting Session</Text>
                    </>
                  )}
                </GlassPressable>
              </GlassSurface>
            ) : (
              <GlassSurface style={styles.panel}>
                <View style={styles.rowBetween}>
                  <Text style={styles.panelTitle}>Connect to Hotspot Host</Text>
                  <GlassPressable
                    style={styles.scanPill}
                    onPress={isScanning ? () => stopDiscovery().catch(() => {}) : runDiscoveryScan}
                  >
                    <View style={styles.scanIconBox}>
                      {loadingNet || isScanning ? (
                        <ActivityIndicator size="small" color={COLORS.syncAccent} />
                      ) : (
                        <Ionicons name="refresh" size={14} color={COLORS.syncAccent} />
                      )}
                    </View>
                    <Text style={styles.scanPillText}>{isScanning ? 'Scanning...' : 'Rescan'}</Text>
                  </GlassPressable>
                </View>

                <Text style={styles.panelCopy} numberOfLines={1}>
                  Wi-Fi:{' '}
                  {netState?.wifiConnected
                    ? `Connected (${netState.localIp || 'LAN'}${netState.is5GhzBand ? ' • 5 GHz' : netState.wifiFrequencyMhz ? ' • 2.4 GHz (5 GHz faster)' : ''})`
                    : 'Join the Host’s Hotspot Wi-Fi first.'}
                </Text>

                <GlassPressable
                  style={styles.secondaryPillBtn}
                  onPress={() => openWifiSettings().catch(() => {})}
                >
                  <Ionicons name="wifi-outline" size={16} color={COLORS.text} />
                  <Text style={styles.secondaryPillText}>Open Wi-Fi Settings</Text>
                </GlassPressable>

                <View style={styles.discoveryStage}>
                  {discoveredHosts.length > 0 ? (
                    <View style={{ gap: 8 }}>
                      {discoveredHosts.map((host) => {
                        const active =
                          selectedAddress === host.address || manualHostIp === host.address;
                        return (
                          <GlassPressable
                            key={host.address}
                            style={[styles.hostRow, active && styles.hostRowActive]}
                            onPress={() => handleSelectHost(host)}
                          >
                            <Ionicons
                              name={host.beaconVerified ? 'radio' : 'wifi'}
                              size={18}
                              color={active ? COLORS.syncAccent : COLORS.textMuted}
                            />
                            <View style={{ flex: 1 }}>
                              <Text style={styles.hostName}>{host.hostName}</Text>
                              <Text style={styles.hostAddr}>{host.address}</Text>
                            </View>
                            <Text style={styles.hostTypeBadge}>
                              {host.beaconVerified ? host.sessionId || 'Verified' : 'Gateway'}
                            </Text>
                          </GlassPressable>
                        );
                      })}
                    </View>
                  ) : (
                    <View style={styles.discoveryEmptyWrap}>
                      <Text style={styles.mutedCenter}>
                        {isScanning ? 'Listening for Host beacon over LAN...' : 'No Host beacon detected yet.'}
                      </Text>
                    </View>
                  )}
                </View>

                <TextInput
                  style={styles.input}
                  placeholder="Host IP (e.g. 192.168.43.1)"
                  placeholderTextColor={COLORS.textSubtle}
                  keyboardType="numbers-and-punctuation"
                  autoCapitalize="none"
                  value={manualHostIp}
                  onChangeText={(txt) => {
                    setManualHostIp(txt);
                    setSelectedAddress(txt);
                  }}
                />

                <TextInput
                  style={styles.input}
                  placeholder="6-digit Pairing PIN"
                  placeholderTextColor={COLORS.textSubtle}
                  keyboardType="number-pad"
                  maxLength={6}
                  value={pinInput}
                  onChangeText={setPinInput}
                />

                <GlassPressable
                  style={styles.primaryCtaBtn}
                  onPress={handleJoinHost}
                  disabled={busy}
                >
                  {busy ? (
                    <ActivityIndicator color={COLORS.ctaText} />
                  ) : (
                    <>
                      <Ionicons name="lock-closed" size={16} color={COLORS.ctaText} />
                      <Text style={styles.primaryCtaText}>Request Authenticated Join</Text>
                    </>
                  )}
                </GlassPressable>
              </GlassSurface>
            )}
          </>
        ) : (
          <View style={styles.sessionStack}>
            <GlassSurface elevated leftAccentColor={COLORS.syncAccent} style={styles.panel}>
              <View style={styles.rowBetween}>
                <View style={styles.groupHeaderLeft}>
                  <Text style={styles.panelTitle}>GROUP PLAYBACK</Text>
                  <View style={styles.roleTagChip}>
                    <Text style={styles.roleTagText}>{isHosting ? 'HOST' : 'LISTENER'}</Text>
                  </View>
                  <View style={styles.onlinePill}>
                    <Text style={styles.onlinePillText}>{isReconnecting ? 'Reconnecting' : 'Online'}</Text>
                  </View>
                </View>
                <GlassPressable style={styles.endChip} onPress={stopSession}>
                  <Text style={styles.endChipText}>{isHosting ? 'End Session' : 'Leave'}</Text>
                </GlassPressable>
              </View>

              <Text style={styles.keepAliveNote}>
                Background Keep-Alive Active • Safe to minimize app
              </Text>

              <View style={styles.credsGrid}>
                <View style={styles.credCell}>
                  <Text style={styles.metricLabel}>SESSION ID</Text>
                  <Text style={styles.credBig}>{credentials.sessionId || 'ACTIVE'}</Text>
                </View>
                {isHosting ? (
                  <View style={styles.credCell}>
                    <Text style={styles.metricLabel}>PAIRING PIN</Text>
                    <Text style={[styles.credBig, { color: COLORS.syncAccent }]}>
                      {credentials.pairingPin}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.credCell}>
                    <Text style={styles.metricLabel}>HOST IP</Text>
                    <Text style={styles.credSmall}>{hostEndpoint || 'Hotspot LAN'}</Text>
                  </View>
                )}
              </View>

              {isHosting && (
                <Text style={styles.hostEndpointNote}>
                  Host Endpoint: {hostEndpoint || 'Turn ON Personal Hotspot'}
                </Text>
              )}
            </GlassSurface>

            <GlassSurface style={styles.panel}>
              <Text style={styles.metricLabel}>CURRENT TRACK</Text>
              {playingTrack ? (
                <View style={styles.nowPlayingRow}>
                  {playingTrack.albumArtUrl ? (
                    <Image source={{ uri: playingTrack.albumArtUrl }} style={styles.nowArt} />
                  ) : (
                    <View style={styles.nowArtFallback}>
                      <Ionicons name="musical-notes" size={20} color={COLORS.primaryGlow} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.nowTitle} numberOfLines={1}>
                      {playingTrack.title}
                    </Text>
                    <Text style={styles.nowArtist} numberOfLines={1}>
                      {playingTrack.artistName}
                    </Text>
                  </View>
                  <View style={styles.stateChip}>
                    <Text style={styles.stateChipText}>{playingTrack.stateLabel || 'SYNCED'}</Text>
                  </View>
                </View>
              ) : (
                <Text style={styles.panelCopy}>
                  {SYNC_CONFIG.progressiveDownloadEnabled
                    ? `Pick any song in Discover or Search. Sync starts at ${thresholdPct}% and finishes caching in background.`
                    : 'Pick any song in Discover or Search. Full track SHA-256 verification and Oboe PCM decoding run before scheduled start.'}
                </Text>
              )}

              <View style={styles.nextPreloadBox}>
                <View style={styles.rowBetween}>
                  <Text style={styles.metricLabel}>NEXT SONG (GAPLESS PRELOAD)</Text>
                  {preselectedNext?.track && (
                    <View
                      style={[
                        styles.preloadStatePill,
                        preselectedNext.hostReadyState === 'READY' && styles.preloadStateReadyPill,
                      ]}
                    >
                      <Text
                        style={[
                          styles.preloadStateText,
                          preselectedNext.hostReadyState === 'READY' && { color: COLORS.syncAccent },
                        ]}
                      >
                        {preselectedNext.hostReadyState === 'READY' ? 'Ready Next' : 'Preloading...'}
                      </Text>
                    </View>
                  )}
                </View>
                {preselectedNext?.track ? (
                  <View style={styles.nowPlayingRow}>
                    {preselectedNext.track.albumArtUrl ? (
                      <Image source={{ uri: preselectedNext.track.albumArtUrl }} style={styles.nowArt} />
                    ) : (
                      <View style={styles.nowArtFallback}>
                        <Ionicons name="sparkles" size={18} color={COLORS.syncAccent} />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.nowTitle} numberOfLines={1}>
                        {preselectedNext.track.title}
                      </Text>
                      <Text style={styles.nowArtist} numberOfLines={1}>
                        {preselectedNext.track.artistName}
                      </Text>
                    </View>
                    {isHosting && (
                      <TouchableOpacity onPress={clearPreselectedNextTrack} style={styles.endChip}>
                        <Text style={styles.endChipText}>Clear</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ) : (
                  <Text style={styles.panelCopy}>
                    Tap "+ / ..." on any track and choose "Set as Next" (or pin inside Up Next) to preload the next song before transition.
                  </Text>
                )}
              </View>
            </GlassSurface>

            <GlassSurface style={styles.panel}>
              <View style={styles.rowBetween}>
                <Text style={styles.panelTitle}>
                  Connected Devices ({readySummary?.readyCount || 0}/{readySummary?.totalCount || sessionDevices.length} Ready)
                </Text>
                {readySummary?.allReady && sessionDevices.length > 0 && (
                  <Text style={styles.readyAllText}>30%+ Ready to Sync</Text>
                )}
              </View>

              {sessionDevices.map((dev, idx) => {
                const isSelf = credentials.localDeviceId && dev.deviceId === credentials.localDeviceId;
                const badge = getDeviceBadgeInfo(dev);
                const pct = Math.min(100, Math.max(0, Math.round(Number(dev.downloadPct) || 0)));

                return (
                  <View key={`${dev.deviceId || dev.name}-${idx}`} style={styles.deviceCard}>
                    <View style={styles.deviceTop}>
                      <Ionicons
                        name={dev.role === 'HOST' ? 'radio' : 'phone-portrait-outline'}
                        size={17}
                        color={badge.tone === 'ready' ? COLORS.syncAccent : COLORS.textMuted}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.deviceName} numberOfLines={1}>
                          {dev.name} {isSelf ? '(You)' : ''}
                        </Text>
                        <Text style={styles.deviceMeta}>
                          {dev.role === 'HOST'
                            ? `Master Clock${dev.peerChunksReceived ? ` • ${dev.peerChunksReceived} LAN chunks` : ''}`
                            : `RTT ${dev.rttMs || 0}ms • Drift ${formatSignedMs(dev.driftMs || 0)}${dev.chunkSource === 'PEER_LAN' ? ` • P2P (${dev.peerChunksReceived || 0})` : ''}`}
                        </Text>
                      </View>
                      <GlassPressable
                        style={styles.calibrateChipBtn}
                        onPress={handleFocusDeviceCalibrate}
                      >
                        <Text style={styles.calibrateChipText}>Calibrate</Text>
                      </GlassPressable>
                      <View
                        style={[
                          styles.devicePill,
                          badge.tone === 'ready' && styles.devicePillReady,
                          badge.tone === 'downloading' && styles.devicePillWarn,
                          badge.tone === 'error' && styles.devicePillError,
                        ]}
                      >
                        <Text
                          style={[
                            styles.devicePillText,
                            badge.tone === 'ready' && { color: COLORS.syncAccent },
                            badge.tone === 'error' && { color: COLORS.danger },
                          ]}
                        >
                          {badge.label}
                        </Text>
                      </View>
                      {isHosting && dev.role !== 'HOST' && (
                        <TouchableOpacity onPress={() => handleKickRosterDevice(dev)}>
                          <Ionicons name="close-circle-outline" size={20} color={COLORS.danger} />
                        </TouchableOpacity>
                      )}
                    </View>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          { width: `${pct}%` },
                          badge.tone === 'error' && { backgroundColor: COLORS.danger },
                        ]}
                      />
                      <View style={[styles.thresholdTick, { left: `${thresholdPct}%` }]} />
                    </View>
                  </View>
                );
              })}

              {isHosting &&
                readySummary?.hostReady &&
                !readySummary?.allReady &&
                connectedPeers.length > 0 && (
                  <GlassPressable
                    style={styles.primaryCtaBtn}
                    onPress={forceStartReadySession}
                  >
                    <Ionicons name="play" size={16} color={COLORS.ctaText} />
                    <Text style={styles.primaryCtaText}>Start Ready Devices Now</Text>
                  </GlassPressable>
                )}

              {isHosting && pendingPeers.length > 0 && (
                <View style={{ gap: 8, marginTop: 6 }}>
                  <Text style={styles.metricLabel}>PENDING APPROVALS ({pendingPeers.length})</Text>
                  {pendingPeers.map((peer) => (
                    <View key={peer.address} style={styles.pendingRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.deviceName}>{peer.deviceName}</Text>
                        <Text style={styles.deviceMeta}>{peer.address}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.approveChip}
                        onPress={() => approvePeer(peer.address)}
                      >
                        <Text style={styles.approveChipText}>Approve</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.denyChip}
                        onPress={() => rejectPeer(peer.address)}
                      >
                        <Text style={styles.denyChipText}>Deny</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </GlassSurface>
          </View>
        )}

        {showTelemetry && (
          <GlassSurface
            style={styles.panel}
            onLayout={(e) => {
              telemetryYRef.current = e.nativeEvent.layout.y;
            }}
          >
            <View style={styles.rowBetween}>
              <Text style={styles.panelTitle}>Live Sync Telemetry</Text>
              <Text style={styles.telemetryModeBadge}>
                {syncDiagnostics?.lastDriftAction || 'IDLE'}
              </Text>
            </View>

            <View style={styles.telemetryGrid}>
              <View style={styles.telemetryCard}>
                <Text style={styles.metricLabel}>RTT (δ)</Text>
                <Text style={styles.telemetryVal}>{syncDiagnostics?.rttMs || 0} ms</Text>
                <Text style={styles.telemetryHint}>
                  Best {syncDiagnostics?.bestRttMs || 0} • P95 {syncDiagnostics?.p95RttMs || 0} ms
                </Text>
              </View>
              <View style={styles.telemetryCard}>
                <Text style={styles.metricLabel}>CLOCK OFFSET (θ)</Text>
                <Text style={styles.telemetryVal}>
                  {isHosting ? '0 ms' : formatSignedMs(syncDiagnostics?.clockOffsetMs)}
                </Text>
                <Text style={styles.telemetryHint}>
                  Conf {Math.round((syncDiagnostics?.confidence || 0) * 100)}% • σ {syncDiagnostics?.offsetStdDevMs ?? 0}ms ({syncDiagnostics?.acceptedSampleCount || 0}/{syncDiagnostics?.sampleCount || 0})
                </Text>
              </View>
              <View style={styles.telemetryCard}>
                <Text style={styles.metricLabel}>DRIFT</Text>
                <Text
                  style={[
                    styles.telemetryVal,
                    Math.abs(syncDiagnostics?.lastDriftMs || 0) <= SYNC_CONFIG.deadbandMs
                      ? { color: COLORS.syncAccent }
                      : { color: COLORS.gold },
                  ]}
                >
                  {formatSignedMs(syncDiagnostics?.lastDriftMs)}
                </Text>
                <Text style={styles.telemetryHint}>
                  Rate {Number(syncDiagnostics?.activeRate || 1).toFixed(4)}x
                </Text>
              </View>
              <View style={styles.telemetryCard}>
                <Text style={styles.metricLabel}>SCHEDULE LEAD</Text>
                <Text style={styles.telemetryVal}>{syncDiagnostics?.leadTimeMs || 0} ms</Text>
                <Text style={styles.telemetryHint}>
                  Trims {syncDiagnostics?.rateTrimCount || 0} • Seeks {syncDiagnostics?.seekResyncCount || 0}
                </Text>
              </View>
              <View style={styles.telemetryCard}>
                <Text style={styles.metricLabel}>OUTPUT LATENCY</Text>
                <Text style={styles.telemetryVal}>{totalLatencyMs} ms</Text>
                <Text style={styles.telemetryHint}>
                  HW {hardwareLatencyMs}ms • {audioRoute}
                </Text>
              </View>
              <View style={styles.telemetryCard}>
                <Text style={styles.metricLabel}>MANUAL OFFSET</Text>
                <Text style={styles.telemetryVal}>{formatSignedMs(manualOffsetMs)}</Text>
                <Text style={styles.telemetryHint}>
                  Skew {Math.round(syncDiagnostics?.skewPpm || 0)} ppm
                </Text>
              </View>
              <View style={styles.telemetryCard}>
                <Text style={styles.metricLabel}>ENGINE & CACHE</Text>
                <Text style={styles.telemetryVal} numberOfLines={1}>
                  {getEngineLabel(activeEngineCode)}
                </Text>
                <Text style={styles.telemetryHint} numberOfLines={1}>
                  {localSyncStatus?.readyState || 'IDLE'} ({localSyncStatus?.downloadPct || 0}%)
                </Text>
              </View>
              <View style={styles.telemetryCard}>
                <Text style={styles.metricLabel}>CLOCK TRANSPORT</Text>
                <Text style={styles.telemetryVal} numberOfLines={1}>
                  {clockTransport === 'UDP_NATIVE' ? 'UDP Binary' : 'Standby'}
                </Text>
                <Text style={styles.telemetryHint}>
                  Lead {syncDiagnostics?.leadTimeMs || 0}ms • {clockTransport}
                </Text>
              </View>
            </View>

            <View
              style={styles.calibrationBox}
              onLayout={(e) => {
                calibrationYRef.current = e.nativeEvent.layout.y;
              }}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.metricLabel}>CALIBRATION (-300..+300 MS, 1 MS STEP)</Text>
                <Text style={styles.telemetryHint}>{formatSignedMs(manualOffsetMs)}</Text>
              </View>
              <View
                style={styles.sliderTrack}
                onLayout={(e) => setSliderWidth(e.nativeEvent.layout.width || 240)}
                onStartShouldSetResponder={() => true}
                onMoveShouldSetResponder={() => true}
                onResponderTerminationRequest={() => false}
                onResponderGrant={(e) => handleSliderLocation(e.nativeEvent.locationX)}
                onResponderMove={(e) => handleSliderLocation(e.nativeEvent.locationX)}
              >
                <View style={[styles.sliderFill, { width: `${manualOffsetPct}%` }]} />
                <View style={[styles.sliderThumb, { left: `${manualOffsetPct}%` }]} />
              </View>
              <View style={styles.hudBtnRow}>
                {[-10, -1, 0, 1, 10].map((delta) => (
                  <GlassPressable
                    key={`cal-${delta}`}
                    style={styles.hudChipBtn}
                    onPress={() =>
                      setManualLatencyOffsetMs(delta === 0 ? 0 : manualOffsetMs + delta).catch(() => {})
                    }
                  >
                    <Text style={styles.hudChipBtnText}>
                      {delta === 0 ? 'Reset 0' : `${delta > 0 ? '+' : ''}${delta}ms`}
                    </Text>
                  </GlassPressable>
                ))}
              </View>
            </View>

            <View style={styles.hudBtnRow}>
              {isHosting && (
                <GlassPressable style={styles.hudChipBtnAccent} onPress={handleRunSyncTest}>
                  <Text style={styles.hudChipBtnAccentText}>Sync Test Mode</Text>
                </GlassPressable>
              )}
              <GlassPressable
                style={styles.hudChipBtn}
                onPress={() => handleExportTelemetry('csv')}
              >
                <Text style={styles.hudChipBtnText}>Export CSV</Text>
              </GlassPressable>
              <GlassPressable
                style={styles.hudChipBtn}
                onPress={() => handleExportTelemetry('json')}
              >
                <Text style={styles.hudChipBtnText}>Export JSON</Text>
              </GlassPressable>
            </View>

            {(syncDiagnostics?.logs || []).length > 0 && (
              <View style={styles.logBox}>
                {syncDiagnostics.logs.slice(-5).map((entry, idx) => (
                  <Text key={`${entry.ts}-${idx}`} style={styles.logText}>
                    [{entry.tag}] {entry.message}
                  </Text>
                ))}
              </View>
            )}
          </GlassSurface>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    marginBottom: 10,
  },
  eyebrow: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  heading: { fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.control,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { paddingHorizontal: 14, gap: 11 },
  lockHero: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingRight: 13,
    paddingLeft: 16,
    gap: 10,
  },
  lockLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  lockDot: { width: 9, height: 9, borderRadius: RADII.xs },
  lockTitle: { fontFamily: MONO_FONT, color: COLORS.text, fontSize: 12, fontWeight: '800', letterSpacing: 0.4 },
  lockSub: { color: COLORS.textMuted, fontSize: 11.5, marginTop: 2 },
  telemetryToggleWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  telemetryToggleLabel: { fontFamily: MONO_FONT, color: COLORS.textMuted, fontSize: 10.5, fontWeight: '800' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
  },
  errorText: { flex: 1, color: COLORS.danger, fontSize: 12, fontWeight: '600' },
  smallTextBtn: { alignSelf: 'flex-start', paddingVertical: 3 },
  smallTextBtnLabel: { color: COLORS.primaryGlow, fontSize: 12, fontWeight: '700' },
  segmentWrap: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.control,
  },
  segmentBtnActive: { backgroundColor: COLORS.ctaBg, borderColor: COLORS.ctaBg },
  segmentText: { fontFamily: MONO_FONT, color: COLORS.textMuted, fontSize: 11.5, fontWeight: '800' },
  segmentTextActive: { color: COLORS.ctaText },
  sessionStack: { gap: 11 },
  panel: {
    padding: 14,
    gap: 11,
  },
  panelTitle: { color: COLORS.text, fontSize: 15.5, fontWeight: '800', letterSpacing: -0.2 },
  keepAliveNote: { fontFamily: MONO_FONT, color: COLORS.syncAccent, fontSize: 10.5, fontWeight: '700', marginTop: 2 },
  panelCopy: { color: COLORS.textMuted, fontSize: 12.5, lineHeight: 18 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  infoStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.control,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  infoStripText: { color: COLORS.textMuted, fontSize: 12, flex: 1 },
  secondaryPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.control,
    height: 41,
  },
  secondaryPillText: { color: COLORS.text, fontSize: 12.5, fontWeight: '700' },
  primaryCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.syncAccent,
    borderRadius: RADII.control,
    height: 45,
    ...GLASS_SHADOWS.card,
  },
  primaryCtaText: { fontFamily: MONO_FONT, color: COLORS.ctaText, fontSize: 13, fontWeight: '900', letterSpacing: 0.4 },
  scanPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.syncMuted,
    borderWidth: 1,
    borderColor: COLORS.syncBorder,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: RADII.control,
  },
  scanIconBox: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discoveryStage: {
    minHeight: 74,
    justifyContent: 'center',
  },
  discoveryEmptyWrap: {
    minHeight: 68,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    backgroundColor: COLORS.bgDeep,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  scanPillText: { fontFamily: MONO_FONT, color: COLORS.syncAccent, fontSize: 11, fontWeight: '800' },
  hostRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 11,
  },
  hostRowActive: {
    borderColor: COLORS.syncBorder,
    backgroundColor: COLORS.surfaceElevated,
  },
  hostName: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  hostAddr: { fontFamily: MONO_FONT, color: COLORS.textMuted, fontSize: 11 },
  hostTypeBadge: { fontFamily: MONO_FONT, color: COLORS.syncAccent, fontSize: 10.5, fontWeight: '800' },
  mutedCenter: { color: COLORS.textSubtle, fontSize: 12.5, textAlign: 'center', paddingVertical: 8 },
  input: {
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.control,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: COLORS.text,
    fontSize: 14,
  },
  endChip: {
    backgroundColor: COLORS.dangerMuted,
    borderWidth: 1,
    borderColor: COLORS.danger,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADII.control,
  },
  endChipText: { fontFamily: MONO_FONT, color: COLORS.danger, fontSize: 11, fontWeight: '800' },
  credsGrid: { flexDirection: 'row', gap: 12 },
  credCell: {
    flex: 1,
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 13,
    gap: 4,
  },
  metricLabel: {
    fontFamily: MONO_FONT,
    color: COLORS.textSubtle,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  credBig: {
    fontFamily: MONO_FONT,
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 2,
    fontVariant: ['tabular-nums'],
  },
  credSmall: { fontFamily: MONO_FONT, color: COLORS.primaryGlow, fontSize: 12.5, fontWeight: '700' },
  hostEndpointNote: { fontFamily: MONO_FONT, color: COLORS.textMuted, fontSize: 11 },
  nowPlayingRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  nowArt: { width: 44, height: 44, borderRadius: RADII.xs },
  nowArtFallback: {
    width: 44,
    height: 44,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nowTitle: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  nowArtist: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  stateChip: {
    backgroundColor: COLORS.syncMuted,
    borderWidth: 1,
    borderColor: COLORS.syncBorder,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADII.xs,
  },
  stateChipText: { fontFamily: MONO_FONT, color: COLORS.syncAccent, fontSize: 9.5, fontWeight: '800' },
  readyAllText: { fontFamily: MONO_FONT, color: COLORS.syncAccent, fontSize: 11, fontWeight: '800' },
  deviceCard: {
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 11,
    gap: 8,
  },
  deviceTop: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  deviceName: { color: COLORS.text, fontSize: 13.5, fontWeight: '700' },
  deviceMeta: { fontFamily: MONO_FONT, color: COLORS.textMuted, fontSize: 10.5, fontVariant: ['tabular-nums'] },
  devicePill: {
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADII.xs,
  },
  devicePillReady: { backgroundColor: COLORS.syncMuted },
  devicePillWarn: { backgroundColor: 'rgba(246, 194, 82, 0.16)' },
  devicePillError: { backgroundColor: COLORS.dangerMuted },
  devicePillText: { fontFamily: MONO_FONT, color: COLORS.textMuted, fontSize: 10, fontWeight: '800' },
  barTrack: {
    height: 5,
    backgroundColor: COLORS.surfaceElevated,
    overflow: 'hidden',
    position: 'relative',
  },
  barFill: { height: '100%', backgroundColor: COLORS.syncAccent },
  thresholdTick: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
  },
  pendingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    padding: 10,
  },
  approveChip: {
    backgroundColor: COLORS.syncAccent,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.control,
  },
  approveChipText: { fontFamily: MONO_FONT, color: COLORS.bg, fontSize: 11, fontWeight: '900' },
  denyChip: {
    backgroundColor: COLORS.dangerMuted,
    borderWidth: 1,
    borderColor: COLORS.danger,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.control,
  },
  denyChipText: { fontFamily: MONO_FONT, color: COLORS.danger, fontSize: 11, fontWeight: '800' },
  telemetryModeBadge: {
    fontFamily: MONO_FONT,
    color: COLORS.syncAccent,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  telemetryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  telemetryCard: {
    minWidth: '47%',
    flexGrow: 1,
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
    gap: 3,
  },
  telemetryVal: {
    fontFamily: MONO_FONT,
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  telemetryHint: { fontFamily: MONO_FONT, color: COLORS.textMuted, fontSize: 10 },
  logBox: {
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    padding: 10,
    gap: 4,
  },
  logText: { fontFamily: MONO_FONT, color: COLORS.textMuted, fontSize: 10.5, fontVariant: ['tabular-nums'] },
  groupHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    flexWrap: 'wrap',
  },
  roleTagChip: {
    backgroundColor: COLORS.primaryMuted,
    borderWidth: 1,
    borderColor: COLORS.borderActive,
    borderRadius: RADII.xs,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  roleTagText: { fontFamily: MONO_FONT, color: COLORS.primaryGlow, fontSize: 9, fontWeight: '800' },
  onlinePill: {
    backgroundColor: COLORS.syncMuted,
    borderWidth: 1,
    borderColor: COLORS.syncBorder,
    borderRadius: RADII.xs,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  onlinePillText: { fontFamily: MONO_FONT, color: COLORS.syncAccent, fontSize: 9, fontWeight: '800' },
  nextPreloadBox: {
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
    gap: 7,
    marginTop: 4,
  },
  preloadStatePill: {
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.xs,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  preloadStateReadyPill: {
    backgroundColor: COLORS.syncMuted,
    borderColor: COLORS.syncBorder,
  },
  preloadStateText: { fontFamily: MONO_FONT, color: COLORS.gold, fontSize: 9.5, fontWeight: '800' },
  calibrateChipBtn: {
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.control,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  calibrateChipText: { fontFamily: MONO_FONT, color: COLORS.text, fontSize: 9.5, fontWeight: '700' },
  calibrationBox: {
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 11,
    gap: 10,
  },
  sliderTrack: {
    height: 8,
    backgroundColor: COLORS.surfaceElevated,
    justifyContent: 'center',
    position: 'relative',
  },
  sliderFill: {
    height: '100%',
    backgroundColor: COLORS.syncAccent,
  },
  sliderThumb: {
    position: 'absolute',
    marginLeft: -6,
    width: 12,
    height: 18,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.text,
  },
  hudBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  hudChipBtn: {
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.control,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  hudChipBtnText: {
    fontFamily: MONO_FONT,
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '800',
  },
  hudChipBtnAccent: {
    backgroundColor: COLORS.syncMuted,
    borderWidth: 1,
    borderColor: COLORS.syncBorder,
    borderRadius: RADII.control,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  hudChipBtnAccentText: {
    fontFamily: MONO_FONT,
    color: COLORS.syncAccent,
    fontSize: 11,
    fontWeight: '800',
  },
});
