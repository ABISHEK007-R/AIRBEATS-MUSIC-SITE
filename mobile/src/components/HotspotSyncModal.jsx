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
              <Ionicons name="musical-notes" size={20} color={COLORS.primary} />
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
          No track playing yet. Host can pick any song to cache & sync cleanly over Hotspot Wi-Fi.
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
          Session Devices ({readySummary?.readyCount || 0}/{readySummary?.totalCount || sessionDevices.length} Ready)
        </Text>
        {readySummary?.allReady && sessionDevices.length > 0 && (
          <Text style={styles.allReadyTag}>All Ready to Sync</Text>
        )}
      </View>

      {sessionDevices.length === 0 ? (
        <Text style={styles.muted}>Waiting for session participants...</Text>
      ) : (
        sessionDevices.map((dev, idx) => {
          const isSelf = localDeviceId && dev.deviceId === localDeviceId;
          const badge = getDeviceBadgeInfo(dev);
          const pct = Math.min(100, Math.max(0, Math.round(Number(dev.downloadPct) || 0)));

          return (
            <View key={`${dev.deviceId || dev.name}-${idx}`} style={styles.rosterCard}>
              <View style={styles.rosterTop}>
                <Ionicons
                  name={dev.role === 'HOST' ? 'wifi' : 'phone-portrait-outline'}
                  size={17}
                  color={dev.role === 'HOST' || badge.tone === 'ready' ? COLORS.primary : COLORS.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.peerName} numberOfLines={1}>
                    {dev.name} {isSelf ? '(You)' : ''}
                  </Text>
                  <Text style={styles.peerSub}>
                    {dev.role === 'HOST'
                      ? 'Hotspot Host'
                      : `Wi-Fi Listener${dev.rttMs ? ` • RTT ${dev.rttMs} ms` : ''}${Number.isFinite(dev.driftMs) && dev.readyState === 'PLAYING' ? ` • Drift ${dev.driftMs >= 0 ? '+' : ''}${dev.driftMs} ms` : ''}`}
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
                      badge.tone === 'ready' && { color: COLORS.primary },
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

function SyncDiagnosticsCard({ diag, isHosting }) {
  const [expanded, setExpanded] = useState(false);
  if (!diag) return null;

  const driftSign = diag.lastDriftMs >= 0 ? '+' : '';
  const offsetSign = diag.clockOffsetMs >= 0 ? '+' : '';
  const actionLabel = diag.lastDriftAction || 'IDLE';

  return (
    <View style={styles.diagBox}>
      <TouchableOpacity
        style={styles.rowBetween}
        onPress={() => setExpanded((prev) => !prev)}
        activeOpacity={0.75}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="pulse" size={15} color={COLORS.primary} />
          <Text style={styles.diagTitle}>Sync Diagnostics</Text>
        </View>
        <Text style={styles.diagToggle}>
          {actionLabel} {expanded ? '▲' : '▼'}
        </Text>
      </TouchableOpacity>

      <View style={styles.diagGrid}>
        {!isHosting ? (
          <>
            <View style={styles.diagMetric}>
              <Text style={styles.credLabel}>CLOCK OFFSET (θ)</Text>
              <Text style={styles.diagVal}>{offsetSign}{diag.clockOffsetMs || 0} ms</Text>
            </View>
            <View style={styles.diagMetric}>
              <Text style={styles.credLabel}>RTT (δ) / BEST</Text>
              <Text style={styles.diagVal}>{diag.rttMs || 0} / {diag.bestRttMs || 0} ms</Text>
            </View>
            <View style={styles.diagMetric}>
              <Text style={styles.credLabel}>DRIFT ({Number(diag.activeRate || 1).toFixed(3)}x)</Text>
              <Text style={styles.diagVal}>{driftSign}{diag.lastDriftMs || 0} ms</Text>
            </View>
          </>
        ) : (
          <View style={styles.diagMetric}>
            <Text style={styles.credLabel}>CLOCK MASTER</Text>
            <Text style={styles.diagVal}>Host Epoch Authority</Text>
          </View>
        )}
        <View style={styles.diagMetric}>
          <Text style={styles.credLabel}>SCHEDULE LEAD</Text>
          <Text style={styles.diagVal}>{diag.leadTimeMs || 0} ms</Text>
        </View>
      </View>

      {expanded && (
        <View style={styles.diagLogs}>
          {!isHosting && (
            <Text style={styles.diagLogLine}>
              Samples: {diag.acceptedSampleCount || 0}/{diag.sampleCount || 0} clean (dropped {diag.rejectedOutlierCount || 0} outliers • p75 RTT {diag.p75RttMs || 0} ms)
            </Text>
          )}
          {(diag.logs || []).length === 0 ? (
            <Text style={styles.diagLogLine}>No sync transitions logged yet.</Text>
          ) : (
            diag.logs.map((entry, i) => (
              <Text key={`${entry.ts}-${i}`} style={styles.diagLogLine}>
                [{entry.tag}] {entry.message}
              </Text>
            ))
          )}
        </View>
      )}
    </View>
  );
}

export function HotspotSyncModal({ visible, onClose }) {
  const { currentTrack } = usePlayer();
  const {
    status,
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

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Ionicons name="wifi" size={22} color={COLORS.primary} />
            <Text style={styles.title}>Hotspot & Wi-Fi Sync</Text>
          </View>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Ionicons name="close" size={20} color={COLORS.textMuted} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.securityBanner}>
            <Ionicons name="shield-checkmark" size={18} color={COLORS.primary} />
            <Text style={styles.securityText}>
              Local cache barrier sync over private Hotspot Wi-Fi: every phone caches audio to 100% first, locked with HMAC-SHA256 + Host approval.
            </Text>
          </View>

          {extraEvent?.securityAlert ? (
            <View style={styles.alertBox}>
              <Ionicons name="warning" size={16} color={COLORS.danger} />
              <Text style={styles.alertText}>{extraEvent.securityAlert}</Text>
            </View>
          ) : null}

          {netState && netState.locationEnabled === false && !isHosting && !isClientConnected && (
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
              <Text style={styles.cardTitle}>Hosting Hotspot Wi-Fi Session</Text>
              <View style={styles.credsBox}>
                <View style={styles.credCol}>
                  <Text style={styles.credLabel}>SESSION ID</Text>
                  <Text style={styles.credValue}>{credentials.sessionId}</Text>
                </View>
                <View style={styles.credCol}>
                  <Text style={styles.credLabel}>PAIRING PIN</Text>
                  <Text style={[styles.credValue, { color: COLORS.primary }]}>
                    {credentials.pairingPin}
                  </Text>
                </View>
              </View>

              <View style={styles.hostEndpointBox}>
                <Text style={styles.credLabel}>HOST ADDRESS</Text>
                <Text style={styles.hostEndpointText}>
                  {hostEndpoint || 'Enable Personal Hotspot to expose local LAN IP'}
                </Text>
              </View>

              <Text style={styles.hint}>
                {netState?.hotspotActive
                  ? 'Hotspot looks active! Friends connected to your Hotspot Wi-Fi will see this Host automatically.'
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

              <SyncDiagnosticsCard diag={syncDiagnostics} isHosting />

              {readySummary?.hostReady && !readySummary?.allReady && connectedPeers.length > 0 && (
                <TouchableOpacity style={styles.primaryBtn} onPress={forceStartReadySession}>
                  <Ionicons name="play" size={16} color={COLORS.bg} />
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
                <Text style={styles.cardTitle}>Connected over Wi-Fi</Text>
                <Text style={styles.peerSub}>RTT {rttMs} ms</Text>
              </View>
              <Text style={styles.hint}>
                Session: {credentials.sessionId} ({hostEndpoint}) • Audio plays from local cache using scheduled timestamps with zero Wi-Fi lag.
              </Text>

              <SessionNowPlayingCard nowPlaying={nowPlaying} fallbackTrack={currentTrack} />

              <DeviceReadinessList
                sessionDevices={sessionDevices}
                localDeviceId={credentials.localDeviceId}
                readySummary={readySummary}
              />

              <SyncDiagnosticsCard diag={syncDiagnostics} isHosting={false} />

              <TouchableOpacity style={styles.stopBtn} onPress={stopSession}>
                <Text style={styles.stopText}>Leave Session</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Host a Hotspot Session</Text>
                <Text style={styles.hint}>
                  Turn on your phone’s Personal Hotspot so listeners join over fast Wi-Fi with shared internet to pre-cache songs together.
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
                      <ActivityIndicator color={COLORS.bg} />
                    ) : (
                      <>
                        <Ionicons name="radio" size={17} color={COLORS.bg} />
                        <Text style={styles.primaryBtnText}>Start as Host</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.cardTitle}>Join Host over Wi-Fi</Text>
                    {(loadingNet || isScanning) && (
                      <ActivityIndicator size="small" color={COLORS.primary} />
                    )}
                  </View>
                  <TouchableOpacity
                    style={styles.scanChip}
                    onPress={isScanning ? () => stopDiscovery().catch(() => {}) : runDiscoveryScan}
                  >
                    <Ionicons
                      name={isScanning ? 'stop-circle-outline' : 'scan-outline'}
                      size={15}
                      color={COLORS.primary}
                    />
                    <Text style={styles.scanChipText}>
                      {isScanning ? 'Stop Scan' : 'Scan Wi-Fi'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.hint}>
                  1. Connect this phone’s Wi-Fi to the Host’s Hotspot.{' '}
                  {netState?.wifiConnected
                    ? `Connected (${netState.localIp || 'LAN'})`
                    : 'Not connected to Wi-Fi yet.'}
                </Text>

                <TouchableOpacity
                  style={styles.secondaryActionBtn}
                  onPress={() => openWifiSettings().catch(() => {})}
                >
                  <Ionicons name="wifi-outline" size={16} color={COLORS.primary} />
                  <Text style={styles.secondaryActionText}>Open Wi-Fi Settings</Text>
                </TouchableOpacity>

                {discoveredHosts.length === 0 ? (
                  <Text style={styles.muted}>
                    {isScanning
                      ? 'Scanning local Hotspot subnet for active AirBeats Hosts...'
                      : 'No Hosts detected on Wi-Fi yet. Ensure you are on the Host Hotspot Wi-Fi or enter Host IP below.'}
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
                            color={active || host.beaconVerified ? COLORS.primary : COLORS.textMuted}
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
                            <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} />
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
                  style={[styles.joinBtn, status === 'CONNECTING' && { opacity: 0.6 }]}
                  onPress={handleJoinHost}
                  disabled={busy || status === 'CONNECTING'}
                >
                  <Text style={styles.joinBtnText}>
                    {status === 'CONNECTING' ? 'Waiting for Host Approval...' : 'Request to Join'}
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </ScrollView>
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
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: COLORS.text, fontSize: 19, fontWeight: '800' },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 16, gap: 14 },
  securityBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.primaryMuted,
    padding: 12,
    borderRadius: RADII.tile,
  },
  securityText: { flex: 1, color: COLORS.text, fontSize: 12, lineHeight: 17 },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    padding: 12,
    borderRadius: RADII.tile,
  },
  alertText: { flex: 1, color: '#FCA5A5', fontSize: 12.5, lineHeight: 17 },
  inlineActionBtn: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.xs,
  },
  inlineActionText: { color: COLORS.bg, fontSize: 12, fontWeight: '700' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  cardTitle: { color: COLORS.text, fontSize: 16.5, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  twoBtnRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  scanChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryMuted,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  scanChipText: { color: COLORS.primary, fontSize: 12, fontWeight: '700' },
  hint: { color: COLORS.textMuted, fontSize: 13, lineHeight: 19 },
  muted: { color: COLORS.textSubtle, fontSize: 12.5 },
  credsBox: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    padding: 12,
    gap: 16,
  },
  credCol: { flex: 1 },
  credLabel: { color: COLORS.textSubtle, fontSize: 10.5, fontWeight: '700', letterSpacing: 1 },
  credValue: { color: COLORS.text, fontSize: 20, fontWeight: '800', marginTop: 2 },
  hostEndpointBox: {
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 2,
  },
  hostEndpointText: { color: COLORS.text, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  nowPlayingCard: {
    backgroundColor: COLORS.bgDeep,
    borderColor: COLORS.borderSubtle,
    borderWidth: 1,
    borderRadius: RADII.tile,
    padding: 12,
    gap: 8,
  },
  nowPlayingOverline: {
    color: COLORS.primary,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  nowPlayingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nowPlayingArt: { width: 42, height: 42, borderRadius: RADII.xs, backgroundColor: COLORS.surface },
  nowPlayingArtFallback: {
    width: 42,
    height: 42,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nowPlayingTitle: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  nowPlayingArtist: { color: COLORS.textMuted, fontSize: 12 },
  stateChip: {
    backgroundColor: COLORS.primaryMuted,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADII.xs,
  },
  stateChipText: { color: COLORS.primary, fontSize: 10.5, fontWeight: '700' },
  subBlock: { gap: 8, marginTop: 4 },
  subTitle: { color: COLORS.textMuted, fontSize: 12.5, fontWeight: '700' },
  allReadyTag: { color: COLORS.primary, fontSize: 11.5, fontWeight: '700' },
  rosterCard: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.tile,
    padding: 10,
    gap: 8,
  },
  rosterTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  readyPill: {
    backgroundColor: COLORS.bgDeep,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADII.xs,
  },
  readyPillReady: { backgroundColor: COLORS.primaryMuted },
  readyPillDownloading: { backgroundColor: 'rgba(56, 189, 248, 0.16)' },
  readyPillError: { backgroundColor: 'rgba(239, 68, 68, 0.16)' },
  readyPillText: { color: COLORS.text, fontSize: 11, fontWeight: '700' },
  progressTrack: {
    height: 4,
    backgroundColor: COLORS.bgDeep,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: 4,
    backgroundColor: COLORS.primary,
    borderRadius: 2,
  },
  peerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.tile,
    padding: 10,
    gap: 8,
  },
  peerName: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  peerSub: { color: COLORS.textMuted, fontSize: 11.5 },
  badgePill: {
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADII.xs,
  },
  badgeHost: { backgroundColor: COLORS.primaryMuted },
  badgeText: { color: COLORS.text, fontSize: 10.5, fontWeight: '700' },
  approveBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.xs,
  },
  approveText: { color: COLORS.bg, fontSize: 12, fontWeight: '700' },
  rejectBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADII.xs,
  },
  rejectText: { color: COLORS.danger, fontSize: 11.5, fontWeight: '700' },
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
    borderColor: COLORS.borderActive,
    backgroundColor: COLORS.primaryMuted,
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
    borderRadius: RADII.tile,
    paddingVertical: 12,
  },
  primaryBtnText: { color: COLORS.bg, fontWeight: '700', fontSize: 14 },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.tile,
    paddingVertical: 10,
  },
  secondaryActionText: { color: COLORS.primary, fontWeight: '700', fontSize: 13.5 },
  joinBtn: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.borderActive,
    borderWidth: 1,
    borderRadius: RADII.tile,
    paddingVertical: 12,
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  joinBtnText: { color: COLORS.primary, fontWeight: '700', fontSize: 14 },
  stopBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderRadius: RADII.tile,
    paddingVertical: 12,
    alignItems: 'center',
  },
  stopText: { color: COLORS.danger, fontWeight: '700', fontSize: 14 },
  diagBox: {
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  diagTitle: { color: COLORS.text, fontSize: 12.5, fontWeight: '700' },
  diagToggle: { color: COLORS.primary, fontSize: 11, fontWeight: '700' },
  diagGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  diagMetric: {
    minWidth: '45%',
    flexGrow: 1,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.xs,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 2,
  },
  diagVal: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  diagLogs: {
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: 8,
    gap: 4,
  },
  diagLogLine: { color: COLORS.textMuted, fontSize: 11 },
});
