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
import { useBluetoothSync } from '../context/BluetoothSyncContext';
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
  const display = nowPlaying || (fallbackTrack ? {
    title: fallbackTrack.title,
    artistName: fallbackTrack.artistName,
    albumArtUrl: fallbackTrack.albumArtUrl,
    stateLabel: 'SYNCED',
  } : null);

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
          No track playing yet. Host can pick any song to cache & sync cleanly across all phones.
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
          <Text style={styles.allReadyTag}>All Synced</Text>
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
                  name={dev.role === 'HOST' ? 'radio' : 'phone-portrait-outline'}
                  size={17}
                  color={dev.role === 'HOST' || badge.tone === 'ready' ? COLORS.primary : COLORS.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.peerName} numberOfLines={1}>
                    {dev.name} {isSelf ? '(You)' : ''}
                  </Text>
                  <Text style={styles.peerSub}>
                    {dev.role === 'HOST' ? 'Host Controller' : 'Listener'}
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
                  <TouchableOpacity
                    style={styles.rejectBtn}
                    onPress={() => onKickPeer(dev)}
                  >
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

export function BluetoothSyncModal({ visible, onClose }) {
  const { currentTrack } = usePlayer();
  const {
    status,
    isHosting,
    isClientConnected,
    credentials,
    connectedPeers,
    pendingPeers,
    discoveredDevices,
    isScanning,
    sessionDevices,
    nowPlaying,
    readySummary,
    rttMs,
    extraEvent,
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
  } = useBluetoothSync();

  const [selectedAddress, setSelectedAddress] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [scanError, setScanError] = useState('');
  const [btStatus, setBtStatus] = useState(null);
  const [busy, setBusy] = useState(false);

  const runNearbyScan = useCallback(async () => {
    setLoadingDevices(true);
    setScanError('');
    try {
      const info = await getDeviceStatus();
      setBtStatus(info);
      if (!info?.enabled) {
        return;
      }
      await listPairedDevices().catch(() => {});
      await startDiscovery();
    } catch (err) {
      setScanError(err.message || 'Unable to scan nearby Bluetooth devices.');
    } finally {
      setLoadingDevices(false);
    }
  }, [getDeviceStatus, listPairedDevices, startDiscovery]);

  useEffect(() => {
    if (!visible) {
      stopDiscovery().catch(() => {});
      return undefined;
    }
    if (!isHosting && !isClientConnected) {
      runNearbyScan();
    } else {
      getDeviceStatus().then(setBtStatus).catch(() => {});
    }
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && visible && !isHosting && !isClientConnected) {
        runNearbyScan();
      }
    });
    return () => {
      sub.remove();
      stopDiscovery().catch(() => {});
    };
  }, [visible, isHosting, isClientConnected, runNearbyScan, stopDiscovery, getDeviceStatus]);

  useEffect(() => {
    if (visible && extraEvent?.btStateChanged && !isHosting && !isClientConnected) {
      runNearbyScan();
    }
  }, [visible, extraEvent?.btStateChanged, isHosting, isClientConnected, runNearbyScan]);

  const handleHostStart = async () => {
    setBusy(true);
    try {
      await startHosting();
    } catch (err) {
      Alert.alert('Host Error', err.message || 'Unable to start Bluetooth session.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinHost = async () => {
    if (!selectedAddress) {
      Alert.alert('Select Host', 'Tap a nearby or paired Bluetooth host device first.');
      return;
    }
    const chosen = discoveredDevices.find((d) => d.address === selectedAddress);
    let targetAddress = selectedAddress;

    if (chosen && chosen.connectable === false) {
      const classicMatch = discoveredDevices.find(
        (d) =>
          d.connectable &&
          d.address !== chosen.address &&
          d.name.toLowerCase() === chosen.name.toLowerCase()
      );
      if (classicMatch) {
        targetAddress = classicMatch.address;
      } else {
        Alert.alert(
          'Make Host Visible',
          `"${chosen.name}" was spotted over BLE. Tap "Make Host Visible" on the Host phone (or pair it once in Bluetooth Settings) and re-scan so Classic RFCOMM can connect.`
        );
        return;
      }
    }

    if (pinInput.trim().length < 4) {
      Alert.alert('Pairing PIN', 'Enter the 6-digit PIN shown on the Host device.');
      return;
    }
    setBusy(true);
    try {
      await joinHost({ hostAddress: targetAddress, pairingPin: pinInput.trim() });
    } catch (err) {
      Alert.alert('Connection Failed', err.message || 'Make sure the Host started the session first.');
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
            <Ionicons name="bluetooth" size={22} color={COLORS.primary} />
            <Text style={styles.title}>Bluetooth Group Sync</Text>
          </View>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Ionicons name="close" size={20} color={COLORS.textMuted} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.securityBanner}>
            <Ionicons name="shield-checkmark" size={18} color={COLORS.primary} />
            <Text style={styles.securityText}>
              Local cache barrier sync: every device caches the song locally first (`0%–100%`), then plays together over HMAC-SHA256 authenticated Bluetooth links.
            </Text>
          </View>

          {extraEvent?.securityAlert ? (
            <View style={styles.alertBox}>
              <Ionicons name="warning" size={16} color={COLORS.danger} />
              <Text style={styles.alertText}>{extraEvent.securityAlert}</Text>
            </View>
          ) : null}

          {btStatus && !btStatus.enabled && (
            <View style={styles.alertBox}>
              <Ionicons name="bluetooth-outline" size={16} color={COLORS.danger} />
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.alertText}>
                  Bluetooth is turned off. Turn on Bluetooth to host or discover nearby devices.
                </Text>
                <TouchableOpacity
                  style={styles.inlineActionBtn}
                  onPress={() => promptEnableBluetooth().catch(() => {})}
                >
                  <Text style={styles.inlineActionText}>Turn On Bluetooth</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {btStatus && btStatus.enabled && btStatus.locationEnabled === false && !isHosting && !isClientConnected && (
            <View style={styles.alertBox}>
              <Ionicons name="location-outline" size={16} color={COLORS.danger} />
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.alertText}>
                  Location is turned off. Android requires Location Services ON to discover nearby active Bluetooth devices.
                </Text>
                <TouchableOpacity
                  style={styles.inlineActionBtn}
                  onPress={() => openLocationSettings().catch(() => {})}
                >
                  <Text style={styles.inlineActionText}>Enable Location</Text>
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
              <Text style={styles.cardTitle}>Hosting Synced Session</Text>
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

              <SessionNowPlayingCard nowPlaying={nowPlaying} fallbackTrack={currentTrack} />

              <DeviceReadinessList
                sessionDevices={sessionDevices}
                localDeviceId={credentials.localDeviceId}
                readySummary={readySummary}
                onKickPeer={handleKickRosterDevice}
              />

              {readySummary?.hostReady && !readySummary?.allReady && connectedPeers.length > 0 && (
                <TouchableOpacity style={styles.primaryBtn} onPress={forceStartReadySession}>
                  <Ionicons name="play" size={16} color={COLORS.bg} />
                  <Text style={styles.primaryBtnText}>Start Playback Now with Ready Devices</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.joinBtn}
                onPress={() => requestHostDiscoverable(300).catch(() => {})}
              >
                <Text style={styles.joinBtnText}>Make Host Visible to Nearby Phones (5 min)</Text>
              </TouchableOpacity>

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
                <Text style={styles.cardTitle}>Connected to Host Session</Text>
                <Text style={styles.peerSub}>RTT {rttMs} ms</Text>
              </View>
              <Text style={styles.hint}>
                Session: {credentials.sessionId} • Playing from verified temporary local cache so internet drops cannot desync playback.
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
                <Text style={styles.cardTitle}>Host a Group Session</Text>
                <Text style={styles.hint}>
                  Create a secured Bluetooth session so every connected phone caches tracks locally to 100% before aligned playback starts.
                </Text>
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={handleHostStart}
                  disabled={busy}
                >
                  {busy ? (
                    <ActivityIndicator color={COLORS.bg} />
                  ) : (
                    <>
                      <Ionicons name="radio" size={18} color={COLORS.bg} />
                      <Text style={styles.primaryBtnText}>Start as Host</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>

              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.cardTitle}>Nearby & Paired Devices</Text>
                    {(loadingDevices || isScanning) && (
                      <ActivityIndicator size="small" color={COLORS.primary} />
                    )}
                  </View>
                  <TouchableOpacity
                    style={styles.scanChip}
                    onPress={isScanning ? () => stopDiscovery().catch(() => {}) : runNearbyScan}
                  >
                    <Ionicons
                      name={isScanning ? 'stop-circle-outline' : 'scan-outline'}
                      size={15}
                      color={COLORS.primary}
                    />
                    <Text style={styles.scanChipText}>
                      {isScanning ? 'Stop Scan' : 'Scan Nearby'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {discoveredDevices.length === 0 ? (
                  <Text style={styles.muted}>
                    {isScanning
                      ? 'Scanning nearby active Bluetooth & BLE devices...'
                      : 'No active nearby or paired Bluetooth devices found yet. Ensure Bluetooth is ON and tap Scan Nearby.'}
                  </Text>
                ) : (
                  <View style={styles.deviceList}>
                    {discoveredDevices.map((dev) => {
                      const active = selectedAddress === dev.address;
                      const badgeText = dev.isAirBeatsHost
                        ? 'AirBeats Host'
                        : dev.paired
                        ? 'Paired'
                        : dev.transport === 'BLE'
                        ? 'BLE Nearby'
                        : 'Nearby Active';

                      return (
                        <TouchableOpacity
                          key={dev.address}
                          style={[styles.deviceItem, active && styles.deviceItemActive]}
                          onPress={() => setSelectedAddress(dev.address)}
                        >
                          <Ionicons
                            name={dev.isAirBeatsHost ? 'radio' : 'phone-portrait-outline'}
                            size={18}
                            color={active || dev.isAirBeatsHost ? COLORS.primary : COLORS.textMuted}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.peerName}>{dev.name}</Text>
                            <Text style={styles.peerSub}>
                              {dev.address} • {dev.rssi} dBm
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.badgePill,
                              dev.isAirBeatsHost && styles.badgeHost,
                            ]}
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
  readyPillReady: {
    backgroundColor: COLORS.primaryMuted,
  },
  readyPillDownloading: {
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
  },
  readyPillError: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
  },
  readyPillText: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '700',
  },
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
  badgeHost: {
    backgroundColor: COLORS.primaryMuted,
  },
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
    fontSize: 15,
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
  primaryBtnText: { color: COLORS.bg, fontWeight: '700', fontSize: 14.5 },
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
});

