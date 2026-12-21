import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AirBeatsLogo } from '../../components/AirBeatsLogo';
import { HotspotSyncModal } from '../../components/HotspotSyncModal';
import {
  GlassSurface,
  GlassPressable,
  GlassBackdrop,
} from '../../components/PureGlassUI';
import { SYNC_CONFIG } from '../../config/syncConfig';
import { useAuth } from '../../context/AuthContext';
import { useDownloads } from '../../context/DownloadContext';
import { useGroupSync } from '../../context/GroupSyncContext';
import { useLibrary } from '../../context/LibraryContext';
import { usePlayer } from '../../context/PlayerContext';
import { useTheme } from '../../context/ThemeContext';
import { libraryBackupManager } from '../../services/libraryBackupManager';
import { COLORS, MONO_FONT, RADII } from '../../theme/colors';

function formatBytes(bytes) {
  const mb = (Number(bytes) || 0) / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export function ProfileScreen() {
  const { colors, themes, selectedThemeId, activePreset, selectTheme, setPickerVisible } = useTheme();
  const { user, isAdmin, login, logout, setAdminPreviewListenerMode } = useAuth();
  const {
    downloadStats,
    isOffline,
    isSlowConnection,
    manualLowBandwidthMode,
    loopbackProxyStatus,
    downstreamKbps,
    setLowBandwidthMode,
    verifyLoopbackProxy,
  } = useDownloads();
  const {
    isHosting,
    isClientConnected,
    connectedPeers,
    syncDiagnostics,
    setManualLatencyOffsetMs,
  } = useGroupSync();
  const { playlists, favorites, refreshAll } = useLibrary();
  const { currentTrack } = usePlayer();
  const appVersion = Constants.expoConfig?.version || '2.2.0';

  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [calSliderWidth, setCalSliderWidth] = useState(240);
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
  const handleSettingsCalibrationX = (x) => {
    const ratio = Math.min(1, Math.max(0, x / Math.max(120, calSliderWidth)));
    const nextMs = Math.round(
      SYNC_CONFIG.manualOffsetMinMs +
        ratio * (SYNC_CONFIG.manualOffsetMaxMs - SYNC_CONFIG.manualOffsetMinMs)
    );
    setManualLatencyOffsetMs(nextMs).catch(() => {});
  };
  const [apkUpdates, setApkUpdates] = useState([]);
  const [scanningApks, setScanningApks] = useState(false);
  const [scannedOnce, setScannedOnce] = useState(false);
  const [backingUp, setBackingUp] = useState(false);

  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleScanDownloads = async () => {
    setScanningApks(true);
    try {
      const [foundApks, mergeStats] = await Promise.all([
        libraryBackupManager.scanDownloadApks(),
        libraryBackupManager.scanAndMergeDownloadsBackup().catch(() => null),
      ]);
      setApkUpdates(foundApks);
      setScannedOnce(true);
      if (mergeStats?.found && (mergeStats.mergedPlaylists > 0 || mergeStats.mergedFavorites > 0)) {
        await refreshAll();
        Alert.alert(
          'Library Merged',
          `Merged ${mergeStats.mergedPlaylists} playlists and ${mergeStats.mergedFavorites} favorite songs from Downloads backup.`
        );
      }
    } catch (err) {
      Alert.alert('Scan Notice', err.message || 'Unable to scan Downloads right now.');
    } finally {
      setScanningApks(false);
    }
  };

  const handleInstallApk = (apk) => {
    Alert.alert(
      'Install Update & Preserve Data',
      `AirBeats will back up and merge your ${playlists.length} playlists and ${favorites.length} favorite songs before launching Android installer for "${apk.name}".`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Backup & Install',
          onPress: async () => {
            try {
              await libraryBackupManager.prepareAndInstallApk(apk.path);
            } catch (err) {
              Alert.alert('Installer Notice', err.message || 'Unable to launch APK installer.');
            }
          },
        },
      ]
    );
  };

  const handleExportBackup = async () => {
    setBackingUp(true);
    try {
      const res = await libraryBackupManager.exportBackupToDownloads();
      Alert.alert(
        'Backup Saved',
        `Saved ${res.playlistCount} playlists and ${res.favoriteCount} favorites to ${res.path}.`
      );
    } catch (err) {
      Alert.alert('Backup Failed', err.message || 'Unable to write backup.');
    } finally {
      setBackingUp(false);
    }
  };

  const handleMergeBackup = async () => {
    setBackingUp(true);
    try {
      const stats = await libraryBackupManager.scanAndMergeDownloadsBackup();
      if (!stats.found) {
        Alert.alert('No Backup Found', 'No saved AirBeats backup found in Downloads/AirBeats yet.');
      } else {
        await refreshAll();
        Alert.alert(
          'Merge Complete',
          `Merged ${stats.mergedPlaylists} playlists and ${stats.mergedFavorites} favorite songs safely.`
        );
      }
    } catch (err) {
      Alert.alert('Merge Notice', err.message || 'Unable to merge backup.');
    } finally {
      setBackingUp(false);
    }
  };

  const handleAdminSignIn = async () => {
    if (!identifier.trim() || !password) {
      Alert.alert('Missing Details', 'Enter administrator credentials.');
      return;
    }
    setSubmitting(true);
    try {
      await login(identifier.trim(), password);
      setAdminModalOpen(false);
      setIdentifier('');
      setPassword('');
    } catch (err) {
      Alert.alert('Sign In Failed', err.response?.data?.message || 'Unable to authenticate.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top', 'left', 'right']}>
      <GlassBackdrop />
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingBottom: currentTrack ? 176 : 104 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.headerStrip, { borderBottomColor: colors.glassBorderSubtle }]}>
          <Text style={[styles.title, { color: colors.text }]}>Settings</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            SYSTEM PREFERENCES // CONSOLE v{appVersion}
          </Text>
        </View>

        <GlassSurface elevated leftAccentColor={colors.primaryGlow} style={styles.card}>
          <View style={styles.profileTop}>
            <AirBeatsLogo size={44} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: colors.text }]}>
                {user?.displayName || 'AirBeats Listener'}
              </Text>
              <Text style={[styles.meta, { color: colors.primaryGlow }]}>
                v{appVersion} • {activePreset.name}
              </Text>
            </View>
          </View>
          <View style={[styles.statsMatrix, { borderTopColor: colors.glassBorderSubtle }]}>
            <View style={styles.statCell}>
              <Text style={[styles.statVal, { color: colors.text }]}>{downloadStats.completedCount}</Text>
              <Text style={[styles.statKey, { color: colors.textSubtle }]}>OFFLINE</Text>
            </View>
            <View style={[styles.statCell, styles.statDivider, { borderColor: colors.glassBorderSubtle }]}>
              <Text style={[styles.statVal, { color: colors.text }]}>{playlists.length}</Text>
              <Text style={[styles.statKey, { color: colors.textSubtle }]}>PLAYLISTS</Text>
            </View>
            <View style={styles.statCell}>
              <Text style={[styles.statVal, { color: colors.text }]}>{favorites.length}</Text>
              <Text style={[styles.statKey, { color: colors.textSubtle }]}>SAVED</Text>
            </View>
          </View>
          {(isOffline || isSlowConnection) && (
            <Text style={[styles.statsStripText, { color: colors.gold }]}>
              {isOffline ? 'OFFLINE MODE ACTIVE' : 'SLOW-CONNECTION ADAPTIVE MODE'}
            </Text>
          )}
        </GlassSurface>

        <GlassSurface style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="color-palette-outline" size={18} color={colors.primaryGlow} />
            <Text style={[styles.cardHeading, { color: colors.text }]}>Adaptive Theme</Text>
            <TouchableOpacity style={{ marginLeft: 'auto' }} onPress={() => setPickerVisible(true)}>
              <Text style={[styles.linkText, { color: colors.primaryGlow }]}>ALL THEMES</Text>
            </TouchableOpacity>
          </View>
          <Text style={[styles.shieldItem, { color: colors.textMuted }]}>
            Color Theme: pick a swatch or keep Adaptive to automatically match your selected state.
          </Text>
          <View style={styles.swatchGrid}>
            {themes.map((t) => {
              const active = t.id === selectedThemeId;
              const shortName =
                t.id === 'adaptive'
                  ? 'Auto'
                  : t.id === 'ocean'
                    ? 'Cyan'
                    : t.id === 'emerald'
                      ? 'Emerald'
                      : t.id === 'ochre'
                        ? 'Amber'
                        : t.id === 'violet'
                          ? 'Violet'
                          : t.id === 'rose'
                            ? 'Rose'
                            : t.name.split(' ')[0];
              return (
                <GlassPressable
                  key={t.id}
                  style={styles.swatchTile}
                  onPress={() => selectTheme(t.id)}
                >
                  <View
                    style={[
                      styles.swatchDot,
                      {
                        backgroundColor: t.swatch,
                        borderColor: active ? colors.text : colors.glassBorder,
                        borderWidth: active ? 2 : 1,
                      },
                    ]}
                  />
                  <Text
                    style={[
                      styles.swatchLabel,
                      { color: active ? colors.text : colors.textMuted },
                    ]}
                    numberOfLines={1}
                  >
                    {shortName}
                  </Text>
                </GlassPressable>
              );
            })}
          </View>
        </GlassSurface>

        <GlassSurface style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="options-outline" size={18} color={colors.primaryGlow} />
            <Text style={[styles.cardHeading, { color: colors.text }]}>Playback & Optimization</Text>
          </View>

          <View style={[styles.optRow, { borderBottomColor: colors.glassBorderSubtle }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.optLabel, { color: colors.text }]}>Low-Bandwidth Mode</Text>
              <Text style={[styles.optSub, { color: colors.textMuted }]}>
                {manualLowBandwidthMode
                  ? 'Forced low-kbps adaptive fetching & compact artwork'
                  : isSlowConnection
                    ? `Auto-detected slow link (${downstreamKbps || '<450'} kbps)`
                    : 'Reduces data & skips remote prefetching on slow kbps links'}
              </Text>
            </View>
            <Switch
              value={Boolean(manualLowBandwidthMode)}
              onValueChange={(val) => setLowBandwidthMode(val).catch(() => {})}
              trackColor={{ false: colors.surfaceElevated, true: colors.syncMuted }}
              thumbColor={manualLowBandwidthMode ? colors.syncAccent : colors.textMuted}
            />
          </View>

          <View style={[styles.optRow, { borderBottomColor: colors.glassBorderSubtle }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.optLabel, { color: colors.text }]}>Loopback Proxy (127.0.0.1)</Text>
              <Text style={[styles.optSub, { color: colors.syncAccent }]}>
                {loopbackProxyStatus?.verified ? 'Verified • ' : ''}
                {loopbackProxyStatus?.detail || '127.0.0.1 cleartext allowed for local stream proxy'}
              </Text>
            </View>
            <Switch
              value={Boolean(loopbackProxyStatus?.verified)}
              onValueChange={() => verifyLoopbackProxy().catch(() => {})}
              trackColor={{ false: colors.surfaceElevated, true: colors.syncMuted }}
              thumbColor={loopbackProxyStatus?.verified ? colors.syncAccent : colors.textMuted}
            />
          </View>

          <View style={styles.calRowWrap}>
            <View style={styles.calTopRow}>
              <Text style={[styles.optLabel, { color: colors.text }]}>Audio Latency Calibration</Text>
              <Text style={[styles.calValueText, { color: colors.primaryGlow }]}>
                {manualOffsetMs > 0 ? `+${manualOffsetMs}ms` : `${manualOffsetMs}ms`}
              </Text>
            </View>
            <View
              style={[styles.calTrack, { backgroundColor: colors.surfaceElevated }]}
              onLayout={(e) => setCalSliderWidth(e.nativeEvent.layout.width || 240)}
              onStartShouldSetResponder={() => true}
              onMoveShouldSetResponder={() => true}
              onResponderTerminationRequest={() => false}
              onResponderGrant={(e) => handleSettingsCalibrationX(e.nativeEvent.locationX)}
              onResponderMove={(e) => handleSettingsCalibrationX(e.nativeEvent.locationX)}
            >
              <View
                style={[
                  styles.calFill,
                  { width: `${manualOffsetPct}%`, backgroundColor: colors.syncAccent },
                ]}
              />
              <View
                style={[
                  styles.calThumb,
                  { left: `${manualOffsetPct}%`, backgroundColor: colors.text },
                ]}
              />
            </View>
            <View style={styles.calNudgeRow}>
              {[-10, -5, 0, 5, 10].map((d) => (
                <GlassPressable
                  key={`set-cal-${d}`}
                  style={[styles.calChip, { backgroundColor: colors.bgDeep, borderColor: colors.glassBorder }]}
                  onPress={() =>
                    setManualLatencyOffsetMs(d === 0 ? 0 : manualOffsetMs + d).catch(() => {})
                  }
                >
                  <Text style={[styles.calChipText, { color: colors.text }]}>
                    {d === 0 ? 'Reset 0' : `${d > 0 ? '+' : ''}${d}ms`}
                  </Text>
                </GlassPressable>
              ))}
            </View>
          </View>
        </GlassSurface>

        <GlassSurface
          accentColor={isHosting || isClientConnected ? colors.syncBorder : null}
          style={styles.card}
        >
          <View style={styles.cardHeaderRow}>
            <Ionicons name="radio" size={19} color={colors.syncAccent} />
            <Text style={[styles.cardHeading, { color: colors.text }]}>Hotspot & Wi-Fi Sync</Text>
          </View>
          <Text style={[styles.shieldItem, { color: colors.textMuted }]}>
            {isHosting
              ? `Hosting master clock session (${connectedPeers.length} connected, keep-alive active)`
              : isClientConnected
              ? 'Synced to Host Hotspot Wi-Fi session (keep-alive active)'
              : 'Launch Master Clock playback: starts at 30% buffered and keeps active across backgrounding.'}
          </Text>
          <GlassPressable
            style={[styles.syncBtn, { backgroundColor: colors.syncAccent }]}
            onPress={() => setSyncModalOpen(true)}
          >
            <Text style={[styles.syncBtnText, { color: colors.ctaText }]}>Open Sync Studio</Text>
          </GlassPressable>
        </GlassSurface>

        <GlassSurface style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="download-outline" size={19} color={colors.primaryGlow} />
            <Text style={[styles.cardHeading, { color: colors.text }]}>App Updates & Data Merger</Text>
          </View>
          <Text style={[styles.shieldItem, { color: colors.textMuted }]}>
            Scan Downloads for newer AirBeats APKs and preserve your playlists ({playlists.length}) and favorites ({favorites.length}).
          </Text>

          <View style={styles.btnGrid}>
            <GlassPressable
              style={[styles.actionBtn, { backgroundColor: colors.ctaBg }]}
              onPress={handleScanDownloads}
              disabled={scanningApks}
            >
              {scanningApks ? (
                <ActivityIndicator size="small" color={colors.ctaText} />
              ) : (
                <>
                  <Ionicons name="folder-open-outline" size={16} color={colors.ctaText} />
                  <Text style={[styles.actionBtnText, { color: colors.ctaText }]}>Scan Downloads for APKs</Text>
                </>
              )}
            </GlassPressable>

            <View style={styles.twoCol}>
              <GlassPressable
                style={[styles.secondaryBtn, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
                onPress={handleExportBackup}
                disabled={backingUp}
              >
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Export Backup</Text>
              </GlassPressable>
              <GlassPressable
                style={[styles.secondaryBtn, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
                onPress={handleMergeBackup}
                disabled={backingUp}
              >
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Merge Backup</Text>
              </GlassPressable>
            </View>

            <TouchableOpacity
              style={styles.linkBtn}
              onPress={() => libraryBackupManager.openDownloadsFolder().catch(() => {})}
            >
              <Text style={[styles.linkText, { color: colors.primaryGlow }]}>Open Android Downloads Folder</Text>
            </TouchableOpacity>
          </View>

          {scannedOnce && (
            <View style={styles.apkList}>
              {apkUpdates.length === 0 ? (
                <Text style={[styles.emptyApk, { color: colors.textSubtle }]}>
                  No AirBeats APK files found inside Downloads yet.
                </Text>
              ) : (
                apkUpdates.map((apk) => (
                  <GlassPressable
                    key={apk.path}
                    style={[styles.apkRow, { backgroundColor: colors.bgDeep, borderColor: colors.borderSubtle }]}
                    onPress={() => handleInstallApk(apk)}
                  >
                    <Ionicons name="logo-android" size={22} color={colors.syncAccent} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.apkName, { color: colors.text }]} numberOfLines={1}>
                        {apk.name}
                      </Text>
                      <Text style={[styles.apkMeta, { color: colors.textMuted }]}>{formatBytes(apk.sizeBytes)}</Text>
                    </View>
                    <Text style={[styles.installLabel, { color: colors.primaryGlow }]}>Install & Merge</Text>
                  </GlassPressable>
                ))
              )}
            </View>
          )}
        </GlassSurface>

        <GlassSurface style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="shield-checkmark" size={19} color={colors.syncAccent} />
            <Text style={[styles.cardHeading, { color: colors.text }]}>Security & Privacy</Text>
          </View>
          <Text style={[styles.shieldItem, { color: colors.textMuted }]}>• HTTPS-only trusted audio & artwork CDNs</Text>
          <Text style={[styles.shieldItem, { color: colors.textMuted }]}>• Executable & script payloads blocked</Text>
          <Text style={[styles.shieldItem, { color: colors.textMuted }]}>• HMAC-SHA256 signed LAN sync & anti-replay</Text>
        </GlassSurface>

        <GlassSurface elevated style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="sparkles" size={18} color={colors.primaryGlow} />
            <Text style={[styles.cardHeading, { color: colors.text }]}>Credits & Legal</Text>
          </View>
          <View style={[styles.creatorRow, { backgroundColor: colors.bgDeep, borderColor: colors.borderSubtle }]}>
            <Text style={[styles.creatorLabel, { color: colors.textMuted }]}>CREATOR</Text>
            <View style={[styles.creatorBadge, { backgroundColor: colors.primaryMuted, borderColor: colors.borderActive }]}>
              <Text style={[styles.creatorName, { color: colors.text }]}>ITACHIAK</Text>
            </View>
          </View>
          <Text style={[styles.shieldItem, { color: colors.text, fontWeight: '600' }]}>
            Disclaimer: AirBeats is created for educational purposes only.
          </Text>
        </GlassSurface>

        {isAdmin ? (
          <>
            <GlassPressable
              style={styles.adminBtn}
              onPress={() => setAdminPreviewListenerMode(false)}
            >
              <Text style={styles.adminBtnText}>Return to Admin Console</Text>
            </GlassPressable>
            <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
              <Text style={styles.logoutText}>Sign Out of Admin</Text>
            </TouchableOpacity>
          </>
        ) : (
          <GlassPressable
            style={styles.operatorBtn}
            onPress={() => setAdminModalOpen(true)}
          >
            <Text style={styles.operatorBtnText}>Operator / Admin Sign-In (Optional)</Text>
          </GlassPressable>
        )}
      </ScrollView>

      <HotspotSyncModal visible={syncModalOpen} onClose={() => setSyncModalOpen(false)} />

      <Modal visible={adminModalOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <GlassSurface elevated style={styles.modalCard}>
            <Text style={styles.modalTitle}>Admin Sign-In</Text>
            <TextInput
              style={styles.input}
              placeholder="Admin email or username"
              placeholderTextColor={COLORS.textSubtle}
              autoCapitalize="none"
              value={identifier}
              onChangeText={setIdentifier}
            />
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor={COLORS.textSubtle}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setAdminModalOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <GlassPressable style={styles.confirmBtn} onPress={handleAdminSignIn} disabled={submitting}>
                {submitting ? (
                  <ActivityIndicator color={COLORS.ctaText} />
                ) : (
                  <Text style={styles.confirmBtnText}>Sign In</Text>
                )}
              </GlassPressable>
            </View>
          </GlassSurface>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { paddingHorizontal: 14, paddingTop: 10, gap: 12 },
  headerStrip: {
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 2,
  },
  subtitle: { fontFamily: MONO_FONT, fontSize: 10.5 },
  title: { fontSize: 21, fontWeight: '900', letterSpacing: -0.4 },
  swatchGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    paddingTop: 4,
  },
  swatchTile: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
    paddingVertical: 2,
  },
  swatchDot: {
    width: '100%',
    height: 36,
    borderRadius: RADII.tile,
  },
  swatchLabel: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '700',
  },
  card: {
    paddingVertical: 14,
    paddingRight: 14,
    paddingLeft: 17,
    gap: 10,
  },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  statsMatrix: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 10,
  },
  statCell: { flex: 1, alignItems: 'center', gap: 2 },
  statDivider: { borderLeftWidth: 1, borderRightWidth: 1 },
  statVal: { fontFamily: MONO_FONT, fontSize: 16, fontWeight: '900' },
  statKey: { fontFamily: MONO_FONT, fontSize: 9.5, fontWeight: '700', letterSpacing: 0.6 },
  statsStripText: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700' },
  name: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  meta: { fontFamily: MONO_FONT, color: COLORS.primaryGlow, fontSize: 11, fontWeight: '700', marginTop: 2 },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardHeading: { color: COLORS.text, fontSize: 14.5, fontWeight: '800', letterSpacing: 0.2 },
  shieldItem: { color: COLORS.textMuted, fontSize: 12.5, lineHeight: 18.5 },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  optLabel: { fontSize: 13.5, fontWeight: '700' },
  optSub: { fontSize: 11, lineHeight: 15 },
  calRowWrap: { paddingTop: 6, gap: 9 },
  calTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  calValueText: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '800',
  },
  calTrack: {
    height: 7,
    borderRadius: RADII.xs,
    justifyContent: 'center',
    position: 'relative',
  },
  calFill: {
    height: '100%',
    borderRadius: RADII.xs,
  },
  calThumb: {
    position: 'absolute',
    marginLeft: -6,
    width: 12,
    height: 16,
    borderRadius: RADII.xs,
  },
  calNudgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  calChip: {
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  calChipText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
  },
  creatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  creatorLabel: { color: COLORS.textMuted, fontSize: 12.5, fontWeight: '600' },
  creatorBadge: {
    backgroundColor: COLORS.primaryMuted,
    borderWidth: 1,
    borderColor: COLORS.borderActive,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.control,
  },
  creatorName: {
    fontFamily: MONO_FONT,
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1.6,
  },
  btnGrid: { gap: 8, marginTop: 2 },
  syncBtn: {
    backgroundColor: COLORS.syncAccent,
    borderRadius: RADII.control,
    height: 41,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncBtnText: { fontFamily: MONO_FONT, color: COLORS.ctaText, fontWeight: '800', fontSize: 12 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.control,
    height: 41,
  },
  actionBtnText: { fontFamily: MONO_FONT, color: COLORS.ctaText, fontWeight: '800', fontSize: 12 },
  twoCol: { flexDirection: 'row', gap: 7 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.control,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: COLORS.text, fontSize: 12.5, fontWeight: '700' },
  linkBtn: { paddingVertical: 5, alignItems: 'center' },
  linkText: { fontFamily: MONO_FONT, color: COLORS.primaryGlow, fontSize: 11, fontWeight: '700' },
  apkList: { gap: 7, marginTop: 4 },
  emptyApk: { color: COLORS.textSubtle, fontSize: 12.5 },
  apkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
  },
  apkName: { color: COLORS.text, fontSize: 13.5, fontWeight: '600' },
  apkMeta: { fontFamily: MONO_FONT, color: COLORS.textMuted, fontSize: 11 },
  installLabel: { fontFamily: MONO_FONT, color: COLORS.primaryGlow, fontSize: 11.5, fontWeight: '800' },
  operatorBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.control,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  operatorBtnText: { fontFamily: MONO_FONT, color: COLORS.textMuted, fontWeight: '700', fontSize: 11.5 },
  adminBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderRadius: RADII.control,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminBtnText: { fontFamily: MONO_FONT, color: COLORS.adminAccent, fontWeight: '800', fontSize: 12 },
  logoutBtn: { paddingVertical: 10, alignItems: 'center' },
  logoutText: { color: COLORS.danger, fontWeight: '700' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(4, 6, 12, 0.82)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: RADII.card,
    padding: 18,
    gap: 12,
  },
  modalTitle: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  input: {
    backgroundColor: COLORS.bgDeep,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.control,
    padding: 12,
    color: COLORS.text,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 18,
    marginTop: 6,
  },
  cancelText: { color: COLORS.textMuted, fontWeight: '600' },
  confirmBtn: {
    backgroundColor: COLORS.ctaBg,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADII.control,
  },
  confirmBtnText: { fontFamily: MONO_FONT, color: COLORS.ctaText, fontWeight: '800', fontSize: 12 },
});
