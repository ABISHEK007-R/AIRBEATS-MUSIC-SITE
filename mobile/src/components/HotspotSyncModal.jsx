import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useGroupSync } from '../context/GroupSyncContext';
import { usePlayer } from '../context/PlayerContext';
import { COLORS, RADII } from '../theme/colors';

function getDeviceBadgeInfo(dev) {
  const st = dev?.readyState || 'IDLE';
  const pct = Math.min(100, Math.max(0, Math.round(Number(dev?.downloadPct) || 0)));
  if (st === 'PLAYING') {
    return { label: 'Playing • 100%', tone: 'ready' };
  }
  if (st === 'READY') {
    return { label: 'Ready to Sync • 100%', tone: 'ready' };
  }
  if (st === 'DOWNLOADING') {
    return { label: `Downloading ${pct}%`, tone: 'downloading' };
  }
  if (st === 'ERROR') {
    return { label: 'Offline / Error', tone: 'error' };
  }
  return { label: 'Waiting', tone: 'idle' };
}

function formatSignedMs(val) {
  const num = Math.round(Number(val) || 0);
  return `${num >= 0 ? '+' : ''}${num} ms`;
}

function SessionNowPlayingCard({ nowPlaying, fallbackTrack }) {
  const display =
    nowPlaying ||
    (fallbackTrack
      ? {
          title: fallbackTrack.title,
          artistName: fallbackTrack.artistName,
          albumArtUrl: fallbackTrack.albumArtUrl,
          stateLabel: 'SYNCED',
        }
      : null);

  return (
    <View style={styles.nowPlayingCard}>
      <Text style={styles.nowPlayingOverline}>CURRENTLY PLAYING IN SESSION</Text>
      {display ? (
        <View style={styles.nowPlayingRow}>
          {display.albumArtUrl ? (
            <Image source={{ uri: display.albumArtUrl }} style={styles.nowPlayingArt} />
          ) : (
            <View style={styles.nowPlayingArtFallback}>
              <Ionicons name="musical-notes" size={20} color={COLORS.syncAccent} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.nowPlayingTitle} numberOfLines={1}>
              {display.title}
            </Text>
            <Text style={styles.nowPlayingArtist} numberOfLines={1}>
              {display.artistName}
            </Text>
          </View>
          <View style={styles.stateChip}>
            <Text style={styles.stateChipText}>{display.stateLabel || 'SYNCED'}</Text>
          </View>
        </View>
      ) : (
        <Text style={styles.muted}>
          No track staged yet. Host picks any song to cache to 100% across devices before playing.
        </Text>
      )}
    </View>
  );
}

function DeviceReadinessList({ sessionDevices, localDeviceId, readySummary, onKickPeer }) {
  return (
    <View style={styles.subBlock}>
      <View style={styles.rowBetween}>
        <Text style={styles.subTitle}>
          Devices ({readySummary?.readyCount || 0}/{readySummary?.totalCount || sessionDevices.length} Ready)
        </Text>
        {readySummary?.allReady && sessionDevices.length > 0 && (
          <View style={styles.allReadyBadge}>
            <View style={styles.readyDot} />
            <Text style={styles.allReadyTag}>All Ready to Sync</Text>
          </View>
        )}
      </View>

      {sessionDevices.length === 0 ? (
        <Text style={styles.muted}>Waiting for session devices...</Text>
      ) : (
        sessionDevices.map((dev, idx) => {
          const isSelf = localDeviceId && dev.deviceId === localDeviceId;
          const badge = getDeviceBadgeInfo(dev);
          const pct = Math.min(100, Math.max(0, Math.round(Number(dev.downloadPct) || 0)));

          return (
            <View key={`${dev.deviceId || dev.name}-${idx}`} style={styles.rosterCard}>
              <View style={styles.rosterTop}>
                <Ionicons
                  name={dev.role === 'HOST' ? 'radio' : 'phone-portrait-outline'}
                  size={17}
                  color={dev.role === 'HOST' || badge.tone === 'ready' ? COLORS.syncAccent : COLORS.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.peerName} numberOfLines={1}>
                    {dev.name} {isSelf ? '(You)' : ''}
                  </Text>
                  <Text style={styles.peerSub}>
                    {dev.role === 'HOST'
                      ? 'Master Clock Host'
                      : `Wi-Fi Listener • RTT ${dev.rttMs || 0} ms • Offset ${formatSignedMs(dev.clockOffsetMs || 0)} • Drift ${formatSignedMs(dev.driftMs || 0)}`}
                  </Text>
                </View>

                <View
                  style={[
                    styles.readyPill,
                    badge.tone === 'ready' && styles.readyPillReady,
                    badge.tone === 'downloading' && styles.readyPillDownloading,
                    badge.tone === 'error' && styles.readyPillError,
                  ]}
                >
                  <Text
                    style={[
                      styles.readyPillText,
                      badge.tone === 'ready' && { color: COLORS.syncAccent },
                      badge.tone === 'error' && { color: COLORS.danger },
                    ]}
                  >
                    {badge.label}
                  </Text>
                </View>

                {onKickPeer && dev.role !== 'HOST' && (
                  <TouchableOpacity style={styles.rejectBtn} onPress={() => onKickPeer(dev)}>
                    <Text style={styles.rejectText}>Remove</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${pct}%` },
                    badge.tone === 'error' && { backgroundColor: COLORS.danger },
                  ]}
                />
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

function LiveTelemetryOverlay({ visible, onClose, diag, isHosting, sessionDevices }) {
  if (!visible) return null;

  const action = diag?.lastDriftAction || 'IDLE';
  const rate = Number(diag?.activeRate || 1).toFixed(3);

  return (
    <View style={styles.telemetryOverlayBackdrop}>
      <View style={styles.telemetryOverlayCard}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={styles.telemetryPulseDot} />
            <Text style={styles.telemetryOverlayTitle}>LIVE SYNC TELEMETRY HUD</Text>
          </View>
          <TouchableOpacity style={styles.telemetryCloseChip} onPress={onClose}>
            <Text style={styles.telemetryCloseText}>Hide Overlay</Text>
            <Ionicons name="close" size={14} color={COLORS.text} />
          </TouchableOpacity>
        </View>

        <View style={styles.telemetryMetricsGrid}>
          <View style={styles.telemetryBox}>
            <Text style={styles.credLabel}>CLOCK OFFSET (θ)</Text>
            <Text style={styles.telemetryVal}>
              {isHosting ? '0 ms (Master)' : formatSignedMs(diag?.clockOffsetMs)}
            </Text>
          </View>

          <View style={styles.telemetryBox}>
            <Text style={styles.credLabel}>RTT (δ) / BEST / P75</Text>
            <Text style={styles.telemetryVal}>
              {diag?.rttMs || 0} / {diag?.bestRttMs || 0} / {diag?.p75RttMs || 0} ms
            </Text>
          </View>

          <View style={styles.telemetryBox}>
            <Text style={styles.credLabel}>CURRENT DRIFT ({rate}x)</Text>
            <Text
              style={[
                styles.telemetryVal,
                Math.abs(diag?.lastDriftMs || 0) <= 30
                  ? { color: COLORS.syncAccent }
                  : { color: COLORS.gold },
              ]}
            >
              {formatSignedMs(diag?.lastDriftMs)}
            </Text>
          </View>

          <View style={styles.telemetryBox}>
            <Text style={styles.credLabel}>CONTROL / LEAD</Text>
            <Text style={styles.telemetryVal}>
              {action} • {diag?.leadTimeMs || 0} ms
            </Text>
          </View>
        </View>

        <View style={styles.telemetrySubMeta}>
          <Text style={styles.telemetryMetaText}>
            Samples: {diag?.acceptedSampleCount || 0}/{diag?.sampleCount || 0} clean • Outliers dropped: {diag?.rejectedOutlierCount || 0} • Trims: {diag?.rateTrimCount || 0} • Resyncs: {diag?.seekResyncCount || 0}
          </Text>
        </View>

        <Text style={styles.telemetrySectionHeader}>PER-DEVICE ALIGNMENT MATRIX</Text>
        <ScrollView style={styles.telemetryList} contentContainerStyle={{ gap: 6 }}>
          {sessionDevices.length === 0 ? (
            <Text style={styles.telemetryLogLine}>No connected peers in session yet.</Text>
          ) : (
            sessionDevices.map((d, i) => (
              <View key={`${d.deviceId || d.name}-tele-${i}`} style={styles.telemetryDeviceRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.telemetryDevName} numberOfLines={1}>
                    {d.name} ({d.role})
                  </Text>
                  <Text style={styles.telemetryDevStats}>
                    RTT {d.rttMs || 0}ms • Offset {formatSignedMs(d.clockOffsetMs || 0)} • Drift {formatSignedMs(d.driftMs || 0)}
                  </Text>
                </View>
                <View style={styles.telemetryStatePill}>
                  <Text style={styles.telemetryStateText}>
                    {d.downloadPct ?? 0}% • {d.readyState || 'IDLE'}
                  </Text>
                </View>
              </View>
            ))
          )}

          <Text style={[styles.telemetrySectionHeader, { marginTop: 6 }]}>ENGINE TIMELINE EVENTS</Text>
          {(diag?.logs || []).length === 0 ? (
            <Text style={styles.telemetryLogLine}>Waiting for sync exchange telemetry...</Text>
          ) : (
            diag.logs.map((entry, idx) => (
              <Text key={`${entry.ts}-${idx}`} style={styles.telemetryLogLine}>
                [{entry.tag}] {entry.message}
              </Text>
            ))
          )}
        </ScrollView>
      </View>
    </View>
  );
}

export function HotspotSyncModal({ visible, onClose }) {
  const { currentTrack } = usePlayer();
  const {
    isHosting,
    isClientConnected,
    hostEndpoint,
    credentials,
    connectedPeers,
    pendingPeers,
    discoveredHosts,
    isScanning,
    sessionDevices,
    nowPlaying,
    readySummary,
    rttMs,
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
  } = useGroupSync();

  const [selectedAddress, setSelectedAddress] = useState('');
  const [manualHostIp, setManualHostIp] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [loadingNet, setLoadingNet] = useState(false);
  const [scanError, setScanError] = useState('');
  const [netState, setNetState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [telemetryOverlayOpen, setTelemetryOverlayOpen] = useState(false);

  const runDiscoveryScan = useCallback(async () => {
    setLoadingNet(true);
    setScanError('');
    try {
      const info = await getNetworkState();
      setNetState(info);
      await startDiscovery();
    } catch (err) {
      setScanError(err.message || 'Unable to scan local Hotspot Wi-Fi.');
    } finally {
      setLoadingNet(false);
    }
  }, [getNetworkState, startDiscovery]);

  useEffect(() => {
    if (!visible) {
      stopDiscovery().catch(() => {});
      return undefined;
    }
    if (!isHosting && !isClientConnected) {
      runDiscoveryScan();
    } else {
      getNetworkState().then(setNetState).catch(() => {});
    }
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && visible) {
        if (!isHosting && !isClientConnected) {
          runDiscoveryScan();
        } else {
          getNetworkState().then(setNetState).catch(() => {});
        }
      }
    });
    return () => {
      sub.remove();
      stopDiscovery().catch(() => {});
    };
  }, [visible, isHosting, isClientConnected, runDiscoveryScan, stopDiscovery, getNetworkState]);

  const handleHostStart = async () => {
    setBusy(true);
    try {
      const info = await getNetworkState();
      setNetState(info);
      await startHosting();
    } catch (err) {
      Alert.alert('Host Error', err.message || 'Unable to start Hotspot Host server.');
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
      Alert.alert(
        'Select or Enter Host',
        'Connect to the Host Hotspot Wi-Fi first, then tap a discovered Host or enter the Host IP shown on the Host phone.'
      );
      return;
    }
    if (pinInput.trim().length < 4) {
      Alert.alert('Pairing PIN', 'Enter the 6-digit PIN shown on the Host device.');
      return;
    }
    setBusy(true);
    try {
      await joinHost({ hostAddress: targetAddr, pairingPin: pinInput.trim() });
    } catch (err) {
      Alert.alert(
        'Connection Failed',
        err.message || 'Verify this phone is connected to the Host Hotspot Wi-Fi and Host Session is active.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleKickRosterDevice = (dev) => {
    const match = connectedPeers.find(
      (p) => (p.deviceId && p.deviceId === dev.deviceId) || p.name === dev.name
    );
    if (match?.address) {
      kickPeer(match.address);
    }
  };

  const sessionActive = isHosting || isClientConnected;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <View style={styles.wifiBadge}>
              <Ionicons name="wifi" size={18} color={COLORS.bg} />
            </View>
            <View>
              <Text style={styles.overline}>MASTER CLOCK LAN SYNC</Text>
              <Text style={styles.title}>Hotspot & Wi-Fi Sync</Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {sessionActive && (
              <TouchableOpacity
                style={[styles.telemetryBtn, telemetryOverlayOpen && styles.telemetryBtnActive]}
                onPress={() => setTelemetryOverlayOpen((p) => !p)}
              >
                <Ionicons
                  name="pulse"
                  size={15}
                  color={telemetryOverlayOpen ? COLORS.bg : COLORS.syncAccent}
                />
                <Text
                  style={[
                    styles.telemetryBtnText,
                    telemetryOverlayOpen && { color: COLORS.bg },
                  ]}
                >
                  Telemetry
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={19} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.securityBanner}>
            <Ionicons name="shield-checkmark" size={18} color={COLORS.syncAccent} />
            <Text style={styles.securityText}>
              Timeline-scheduled cache sync over private Hotspot LAN: 100% pre-cached playback, NTP clock lock, & HMAC-SHA256 packets.
            </Text>
          </View>

          {extraEvent?.securityAlert ? (
            <View style={styles.alertBox}>
              <Ionicons name="warning" size={16} color={COLORS.danger} />
              <Text style={styles.alertText}>{extraEvent.securityAlert}</Text>
            </View>
          ) : null}

          {netState && netState.locationEnabled === false && !sessionActive && (
            <View style={styles.alertBox}>
              <Ionicons name="location-outline" size={16} color={COLORS.danger} />
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.alertText}>
                  Location Services may be needed by Android for Wi-Fi local discovery. Turn Location ON if auto-discovery misses the Host.
                </Text>
                <TouchableOpacity
                  style={styles.inlineActionBtn}
                  onPress={() => openLocationSettings().catch(() => {})}
                >
                  <Text style={styles.inlineActionText}>Location Settings</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {scanError ? (
            <View style={styles.alertBox}>
              <Ionicons name="alert-circle-outline" size={16} color={COLORS.danger} />
              <Text style={styles.alertText}>{scanError}</Text>
            </View>
          ) : null}

          {isHosting ? (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Hosting Hotspot Session</Text>
                <TouchableOpacity
                  style={styles.telemetryInlineChip}
                  onPress={() => setTelemetryOverlayOpen(true)}
                >
                  <Ionicons name="analytics-outline" size={14} color={COLORS.syncAccent} />
                  <Text style={styles.telemetryInlineText}>Live Telemetry HUD</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.credsBox}>
                <View style={styles.credCol}>
                  <Text style={styles.credLabel}>SESSION ID</Text>
                  <Text style={styles.credValue}>{credentials.sessionId}</Text>
                </View>
                <View style={styles.credCol}>
                  <Text style={styles.credLabel}>PAIRING PIN</Text>
                  <Text style={[styles.credValue, { color: COLORS.syncAccent }]}>
                    {credentials.pairingPin}
                  </Text>
                </View>
              </View>

              <View style={styles.hostEndpointBox}>
                <Text style={styles.credLabel}>HOST ENDPOINT</Text>
                <Text style={styles.hostEndpointText}>
                  {hostEndpoint || 'Enable Personal Hotspot to expose local LAN IP'}
                </Text>
              </View>

              <Text style={styles.hint}>
                {netState?.hotspotActive
                  ? 'Hotspot active! Friends connected to your Wi-Fi will see this Host cleanly.'
                  : '1. Turn ON Personal Hotspot so listeners join your Wi-Fi.\n2. Share the Pairing PIN & approve requests below.'}
              </Text>

              <TouchableOpacity
                style={styles.joinBtn}
                onPress={() => openHotspotSettings().catch(() => {})}
              >
                <Text style={styles.joinBtnText}>Open Personal Hotspot Settings</Text>
              </TouchableOpacity>

              <SessionNowPlayingCard nowPlaying={nowPlaying} fallbackTrack={currentTrack} />

              <DeviceReadinessList
                sessionDevices={sessionDevices}
                localDeviceId={credentials.localDeviceId}
                readySummary={readySummary}
                onKickPeer={handleKickRosterDevice}
              />

              {readySummary?.hostReady && !readySummary?.allReady && connectedPeers.length > 0 && (
                <TouchableOpacity style={styles.primaryBtn} onPress={forceStartReadySession}>
                  <Ionicons name="play" size={16} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Start Playback Now with Ready Devices</Text>
                </TouchableOpacity>
              )}

              {pendingPeers.length > 0 && (
                <View style={styles.subBlock}>
                  <Text style={styles.subTitle}>Pending Host Approvals ({pendingPeers.length})</Text>
                  {pendingPeers.map((peer) => (
                    <View key={peer.address} style={styles.peerRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.peerName}>{peer.deviceName}</Text>
                        <Text style={styles.peerSub}>{peer.address}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.approveBtn}
                        onPress={() => approvePeer(peer.address)}
                      >
                        <Text style={styles.approveText}>Approve</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.rejectBtn}
                        onPress={() => rejectPeer(peer.address)}
                      >
                        <Text style={styles.rejectText}>Block</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              <TouchableOpacity style={styles.stopBtn} onPress={stopSession}>
                <Text style={styles.stopText}>End Host Session</Text>
              </TouchableOpacity>
            </View>
          ) : isClientConnected ? (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.cardTitle}>Synced over Hotspot Wi-Fi</Text>
                  <Text style={styles.peerSub}>
                    RTT {rttMs} ms • Offset {formatSignedMs(syncDiagnostics?.clockOffsetMs)} • Drift {formatSignedMs(syncDiagnostics?.lastDriftMs)}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.telemetryInlineChip}
                  onPress={() => setTelemetryOverlayOpen(true)}
                >
                  <Ionicons name="pulse" size={14} color={COLORS.syncAccent} />
                  <Text style={styles.telemetryInlineText}>Telemetry HUD</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.hint}>
                Session {credentials.sessionId} ({hostEndpoint}) • Master timeline sync active.
              </Text>

              <SessionNowPlayingCard nowPlaying={nowPlaying} fallbackTrack={currentTrack} />

              <DeviceReadinessList
                sessionDevices={sessionDevices}
                localDeviceId={credentials.localDeviceId}
                readySummary={readySummary}
              />

              <TouchableOpacity style={styles.stopBtn} onPress={stopSession}>
                <Text style={styles.stopText}>Leave Session</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>1. Host a Hotspot Session</Text>
                <Text style={styles.hint}>
                  Turn on Personal Hotspot so listeners join over fast local Wi-Fi with shared internet for instant pre-caching.
                </Text>
                <View style={styles.twoBtnRow}>
                  <TouchableOpacity
                    style={[styles.joinBtn, { flex: 1 }]}
                    onPress={() => openHotspotSettings().catch(() => {})}
                  >
                    <Text style={styles.joinBtnText}>Hotspot Settings</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { flex: 1 }]}
                    onPress={handleHostStart}
                    disabled={busy}
                  >
                    {busy ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="radio" size={17} color="#FFFFFF" />
                        <Text style={styles.primaryBtnText}>Start as Host</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.cardTitle}>2. Join Host over Wi-Fi</Text>
                    {(loadingNet || isScanning) && (
                      <ActivityIndicator size="small" color={COLORS.syncAccent} />
                    )}
                  </View>
                  <TouchableOpacity
                    style={styles.scanChip}
                    onPress={isScanning ? () => stopDiscovery().catch(() => {}) : runDiscoveryScan}
                  >
                    <Ionicons
                      name={isScanning ? 'stop-circle-outline' : 'scan-outline'}
                      size={15}
                      color={COLORS.syncAccent}
                    />
                    <Text style={styles.scanChipText}>
                      {isScanning ? 'Stop Scan' : 'Scan Wi-Fi'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.hint}>
                  Connect Wi-Fi to Host’s Hotspot:{' '}
                  {netState?.wifiConnected
                    ? `Connected (${netState.localIp || 'LAN'})`
                    : 'Not connected to Wi-Fi yet.'}
                </Text>

                <TouchableOpacity
                  style={styles.secondaryActionBtn}
                  onPress={() => openWifiSettings().catch(() => {})}
                >
                  <Ionicons name="wifi-outline" size={16} color={COLORS.syncAccent} />
                  <Text style={styles.secondaryActionText}>Open Wi-Fi Settings</Text>
                </TouchableOpacity>

                {discoveredHosts.length === 0 ? (
                  <Text style={styles.muted}>
                    {isScanning
                      ? 'Scanning local Hotspot subnet for active AirBeats Hosts...'
                      : 'No Hosts detected on Wi-Fi yet. Verify Wi-Fi connection or enter Host IP below.'}
                  </Text>
                ) : (
                  <View style={styles.deviceList}>
                    {discoveredHosts.map((host) => {
                      const active = selectedAddress === host.address || manualHostIp === host.address;
                      const badgeText = host.beaconVerified
                        ? `Host${host.sessionId ? ` • ${host.sessionId}` : ''}`
                        : 'Gateway IP';

                      return (
                        <TouchableOpacity
                          key={host.address}
                          style={[styles.deviceItem, active && styles.deviceItemActive]}
                          onPress={() => handleSelectHost(host)}
                        >
                          <Ionicons
                            name={host.beaconVerified ? 'radio' : 'wifi'}
                            size={18}
                            color={active || host.beaconVerified ? COLORS.syncAccent : COLORS.textMuted}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.peerName}>{host.hostName}</Text>
                            <Text style={styles.peerSub}>{host.address}</Text>
                          </View>
                          <View
                            style={[styles.badgePill, host.beaconVerified && styles.badgeHost]}
                          >
                            <Text style={styles.badgeText}>{badgeText}</Text>
                          </View>
                          {active && (
                            <Ionicons name="checkmark-circle" size={18} color={COLORS.syncAccent} />
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}

                <TextInput
                  style={styles.input}
                  placeholder="Host IP (auto-filled, or e.g. 192.168.43.1)"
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
                  placeholder="Enter 6-digit Host Pairing PIN"
                  placeholderTextColor={COLORS.textSubtle}
                  keyboardType="number-pad"
                  maxLength={6}
                  value={pinInput}
                  onChangeText={setPinInput}
                />

                <TouchableOpacity
                  style={styles.joinBtn}
                  onPress={handleJoinHost}
                  disabled={busy}
                >
                  {busy ? (
                    <ActivityIndicator color={COLORS.syncAccent} />
                  ) : (
                    <Text style={styles.joinBtnText}>Request Authenticated Join</Text>
                  )}
                </TouchableOpacity>
              </View>
            </>
          )}
        </ScrollView>

        <LiveTelemetryOverlay
          visible={telemetryOverlayOpen && sessionActive}
          onClose={() => setTelemetryOverlayOpen(false)}
          diag={syncDiagnostics}
          isHosting={isHosting}
          sessionDevices={sessionDevices}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wifiBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.syncAccent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overline: { color: COLORS.syncAccent, fontSize: 9, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: COLORS.text, fontSize: 18, fontWeight: '900' },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  telemetryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.syncMuted,
    borderColor: COLORS.syncBorder,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  telemetryBtnActive: {
    backgroundColor: COLORS.syncAccent,
    borderColor: COLORS.syncAccent,
  },
  telemetryBtnText: { color: COLORS.syncAccent, fontSize: 11.5, fontWeight: '800' },
  telemetryInlineChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.syncMuted,
    borderWidth: 1,
    borderColor: COLORS.syncBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  telemetryInlineText: { color: COLORS.syncAccent, fontSize: 11, fontWeight: '800' },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  securityBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.syncMuted,
    borderColor: COLORS.syncBorder,
    borderWidth: 1,
    borderRadius: RADII.card,
    padding: 12,
  },
  securityText: { flex: 1, color: COLORS.text, fontSize: 12, lineHeight: 17 },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerMuted,
    borderRadius: RADII.tile,
    padding: 11,
  },
  alertText: { flex: 1, color: COLORS.danger, fontSize: 12.5, fontWeight: '600' },
  inlineActionBtn: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 77, 94, 0.24)',
    borderRadius: RADII.xs,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  inlineActionText: { color: COLORS.text, fontSize: 11.5, fontWeight: '700' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.sheet,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 12,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  twoBtnRow: { flexDirection: 'row', gap: 10 },
  scanChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  scanChipText: { color: COLORS.syncAccent, fontSize: 12, fontWeight: '800' },
  cardTitle: { color: COLORS.text, fontSize: 16.5, fontWeight: '800' },
  hint: { color: COLORS.textMuted, fontSize: 12.5, lineHeight: 18 },
  muted: { color: COLORS.textSubtle, fontSize: 12.5, lineHeight: 18 },
  credsBox: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 12,
    gap: 12,
  },
  credCol: { flex: 1 },
  credLabel: { color: COLORS.textSubtle, fontSize: 9.5, fontWeight: '800', letterSpacing: 1 },
  credValue: { color: COLORS.text, fontSize: 18, fontWeight: '900', marginTop: 2 },
  hostEndpointBox: {
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  hostEndpointText: { color: COLORS.syncAccent, fontSize: 14, fontWeight: '800', marginTop: 2 },
  nowPlayingCard: {
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.card,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  nowPlayingOverline: {
    color: COLORS.syncAccent,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  nowPlayingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nowPlayingArt: { width: 46, height: 46, borderRadius: RADII.xs },
  nowPlayingArtFallback: {
    width: 46,
    height: 46,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nowPlayingTitle: { color: COLORS.text, fontSize: 14, fontWeight: '800' },
  nowPlayingArtist: { color: COLORS.textMuted, fontSize: 12, marginTop: 1 },
  stateChip: {
    backgroundColor: COLORS.syncMuted,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  stateChipText: { color: COLORS.syncAccent, fontSize: 10.5, fontWeight: '800' },
  subBlock: { gap: 8, marginTop: 2 },
  subTitle: { color: COLORS.text, fontSize: 13.5, fontWeight: '800' },
  allReadyBadge: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  readyDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.syncAccent },
  allReadyTag: { color: COLORS.syncAccent, fontSize: 11.5, fontWeight: '800' },
  rosterCard: {
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
    gap: 8,
  },
  rosterTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  readyPill: {
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  readyPillReady: { backgroundColor: COLORS.syncMuted },
  readyPillDownloading: { backgroundColor: 'rgba(255, 184, 77, 0.16)' },
  readyPillError: { backgroundColor: COLORS.dangerMuted },
  readyPillText: { color: COLORS.textMuted, fontSize: 10.5, fontWeight: '800' },
  progressTrack: {
    height: 4,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: { height: 4, backgroundColor: COLORS.syncAccent, borderRadius: 2 },
  peerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.tile,
    padding: 10,
    gap: 8,
  },
  peerName: { color: COLORS.text, fontSize: 13.5, fontWeight: '700' },
  peerSub: { color: COLORS.textMuted, fontSize: 11 },
  badgePill: {
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  badgeHost: { backgroundColor: COLORS.syncMuted },
  badgeText: { color: COLORS.text, fontSize: 10.5, fontWeight: '700' },
  approveBtn: {
    backgroundColor: COLORS.syncAccent,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  approveText: { color: COLORS.bg, fontSize: 12, fontWeight: '800' },
  rejectBtn: {
    backgroundColor: COLORS.dangerMuted,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  rejectText: { color: COLORS.danger, fontSize: 11, fontWeight: '800' },
  deviceList: { gap: 8 },
  deviceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgDeep,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADII.tile,
    padding: 11,
    gap: 10,
  },
  deviceItemActive: {
    borderColor: COLORS.syncBorder,
    backgroundColor: COLORS.syncMuted,
  },
  input: {
    backgroundColor: COLORS.bgDeep,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.tile,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: COLORS.text,
    fontSize: 14.5,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: RADII.pill,
    paddingVertical: 12,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.pill,
    paddingVertical: 10,
  },
  secondaryActionText: { color: COLORS.syncAccent, fontWeight: '800', fontSize: 13 },
  joinBtn: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.syncBorder,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingVertical: 12,
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  joinBtnText: { color: COLORS.syncAccent, fontWeight: '800', fontSize: 13.5 },
  stopBtn: {
    backgroundColor: COLORS.dangerMuted,
    borderRadius: RADII.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  stopText: { color: COLORS.danger, fontWeight: '800', fontSize: 14 },
  telemetryOverlayBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(5, 7, 12, 0.88)',
    justifyContent: 'center',
    padding: 16,
  },
  telemetryOverlayCard: {
    maxHeight: '88%',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.sheet,
    borderWidth: 1,
    borderColor: COLORS.syncBorder,
    padding: 16,
    gap: 12,
  },
  telemetryPulseDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.syncAccent,
  },
  telemetryOverlayTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  telemetryCloseChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  telemetryCloseText: { color: COLORS.text, fontSize: 11.5, fontWeight: '700' },
  telemetryMetricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  telemetryBox: {
    minWidth: '47%',
    flexGrow: 1,
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  telemetryVal: {
    color: COLORS.text,
    fontSize: 13.5,
    fontWeight: '800',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  telemetrySubMeta: {
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.xs,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  telemetryMetaText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
  telemetrySectionHeader: {
    color: COLORS.syncAccent,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  telemetryList: { maxHeight: 240 },
  telemetryDeviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  telemetryDevName: { color: COLORS.text, fontSize: 12.5, fontWeight: '800' },
  telemetryDevStats: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    marginTop: 1,
  },
  telemetryStatePill: {
    backgroundColor: COLORS.syncMuted,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  telemetryStateText: { color: COLORS.syncAccent, fontSize: 10, fontWeight: '800' },
  telemetryLogLine: { color: COLORS.textMuted, fontSize: 11, lineHeight: 16 },
});
