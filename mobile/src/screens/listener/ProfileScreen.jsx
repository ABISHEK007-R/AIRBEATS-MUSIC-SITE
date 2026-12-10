import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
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
  AcrylicCard,
  FluidPressable,
  LivingAmbientBackdrop,
} from '../../components/LivingFlowUI';
import { useAuth } from '../../context/AuthContext';
import { useDownloads } from '../../context/DownloadContext';
import { useGroupSync } from '../../context/GroupSyncContext';
import { useLibrary } from '../../context/LibraryContext';
import { usePlayer } from '../../context/PlayerContext';
import { useTheme } from '../../context/ThemeContext';
import { libraryBackupManager } from '../../services/libraryBackupManager';
import { COLORS, RADII } from '../../theme/colors';

function formatBytes(bytes) {
  const mb = (Number(bytes) || 0) / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export function ProfileScreen() {
  const { colors, themes, selectedThemeId, activePreset, selectTheme, setPickerVisible } = useTheme();
  const { user, isAdmin, login, logout, setAdminPreviewListenerMode } = useAuth();
  const { downloadStats, isOffline, isSlowConnection } = useDownloads();
  const { isHosting, isClientConnected, connectedPeers } = useGroupSync();
  const { playlists, favorites, refreshAll } = useLibrary();
  const { currentTrack } = usePlayer();
  const appVersion = Constants.expoConfig?.version || '1.6.0';

  const [syncModalOpen, setSyncModalOpen] = useState(false);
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
      <LivingAmbientBackdrop variant="blue" />
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingBottom: currentTrack ? 156 : 94 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View>
          <Text style={[styles.title, { color: colors.text }]}>Settings</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            Theme, offline tools & sync preferences
          </Text>
        </View>

        <AcrylicCard elevated style={styles.card}>
          <View style={styles.profileTop}>
            <AirBeatsLogo size={48} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: colors.text }]}>
                {user?.displayName || 'AirBeats Listener'}
              </Text>
              <Text style={[styles.meta, { color: colors.primaryGlow }]}>
                AirBeats v{appVersion} • {activePreset.name}
              </Text>
            </View>
          </View>
          <View style={[styles.statsStrip, { borderTopColor: colors.borderSubtle }]}>
            <Text style={[styles.statsStripText, { color: colors.textMuted }]}>
              {downloadStats.completedCount} offline songs ({formatBytes(downloadStats.totalBytes)}) •{' '}
              {playlists.length} playlists • {favorites.length} favorites
            </Text>
            {(isOffline || isSlowConnection) && (
              <Text style={[styles.statsStripText, { color: colors.gold, marginTop: 2 }]}>
                {isOffline ? 'Offline Mode Active' : 'Slow-Connection Adaptive Mode'}
              </Text>
            )}
          </View>
        </AcrylicCard>

        <AcrylicCard style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="color-palette-outline" size={19} color={colors.primaryGlow} />
            <Text style={[styles.cardHeading, { color: colors.text }]}>Color Theme</Text>
            <TouchableOpacity style={{ marginLeft: 'auto' }} onPress={() => setPickerVisible(true)}>
              <Text style={[styles.linkText, { color: colors.primaryGlow }]}>All Themes</Text>
            </TouchableOpacity>
          </View>
          <Text style={[styles.shieldItem, { color: colors.textMuted }]}>
            Tap a color to personalize your player immediately, or use Adaptive to match your selected state.
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.swatchRow}>
            {themes.map((t) => {
              const active = t.id === selectedThemeId;
              return (
                <FluidPressable
                  key={t.id}
                  style={[
                    styles.swatchChip,
                    {
                      backgroundColor: active ? colors.surfaceElevated : colors.bgDeep,
                      borderColor: active ? t.swatch : colors.borderSubtle,
                    },
                  ]}
                  onPress={() => selectTheme(t.id)}
                >
                  <View style={[styles.swatchDot, { backgroundColor: t.swatch }]} />
                  <Text
                    style={[
                      styles.swatchLabel,
                      { color: active ? colors.text : colors.textMuted },
                    ]}
                  >
                    {t.name}
                  </Text>
                </FluidPressable>
              );
            })}
          </ScrollView>
        </AcrylicCard>

        <AcrylicCard
          accentColor={isHosting || isClientConnected ? COLORS.syncBorder : null}
          style={styles.card}
        >
          <View style={styles.cardHeaderRow}>
            <Ionicons name="radio" size={19} color={COLORS.syncAccent} />
            <Text style={styles.cardHeading}>Hotspot & Wi-Fi Sync</Text>
          </View>
          <Text style={styles.shieldItem}>
            {isHosting
              ? `Hosting master clock session (${connectedPeers.length} connected, keep-alive active)`
              : isClientConnected
              ? 'Synced to Host Hotspot Wi-Fi session (keep-alive active)'
              : 'Launch Master Clock playback: starts at 30% buffered and keeps active across backgrounding.'}
          </Text>
          <FluidPressable style={styles.syncBtn} onPress={() => setSyncModalOpen(true)}>
            <Text style={styles.syncBtnText}>Open Sync Studio</Text>
          </FluidPressable>
        </AcrylicCard>

        <AcrylicCard style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="download-outline" size={19} color={COLORS.primaryGlow} />
            <Text style={styles.cardHeading}>App Updates & Data Merger</Text>
          </View>
          <Text style={styles.shieldItem}>
            Scan Downloads for newer AirBeats APKs and preserve your playlists ({playlists.length}) and favorites ({favorites.length}).
          </Text>

          <View style={styles.btnGrid}>
            <FluidPressable
              style={styles.actionBtn}
              onPress={handleScanDownloads}
              disabled={scanningApks}
            >
              {scanningApks ? (
                <ActivityIndicator size="small" color={COLORS.ctaText} />
              ) : (
                <>
                  <Ionicons name="folder-open-outline" size={16} color={COLORS.ctaText} />
                  <Text style={styles.actionBtnText}>Scan Downloads for APKs</Text>
                </>
              )}
            </FluidPressable>

            <View style={styles.twoCol}>
              <FluidPressable
                style={styles.secondaryBtn}
                onPress={handleExportBackup}
                disabled={backingUp}
              >
                <Text style={styles.secondaryBtnText}>Export Backup</Text>
              </FluidPressable>
              <FluidPressable
                style={styles.secondaryBtn}
                onPress={handleMergeBackup}
                disabled={backingUp}
              >
                <Text style={styles.secondaryBtnText}>Merge Backup</Text>
              </FluidPressable>
            </View>

            <TouchableOpacity
              style={styles.linkBtn}
              onPress={() => libraryBackupManager.openDownloadsFolder().catch(() => {})}
            >
              <Text style={styles.linkText}>Open Android Downloads Folder</Text>
            </TouchableOpacity>
          </View>

          {scannedOnce && (
            <View style={styles.apkList}>
              {apkUpdates.length === 0 ? (
                <Text style={styles.emptyApk}>
                  No AirBeats APK files found inside Downloads yet.
                </Text>
              ) : (
                apkUpdates.map((apk) => (
                  <FluidPressable
                    key={apk.path}
                    style={styles.apkRow}
                    onPress={() => handleInstallApk(apk)}
                  >
                    <Ionicons name="logo-android" size={22} color={COLORS.syncAccent} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.apkName} numberOfLines={1}>
                        {apk.name}
                      </Text>
                      <Text style={styles.apkMeta}>{formatBytes(apk.sizeBytes)}</Text>
                    </View>
                    <Text style={styles.installLabel}>Install & Merge</Text>
                  </FluidPressable>
                ))
              )}
            </View>
          )}
        </AcrylicCard>

        <AcrylicCard style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="shield-checkmark" size={19} color={COLORS.syncAccent} />
            <Text style={styles.cardHeading}>Security & Privacy</Text>
          </View>
          <Text style={styles.shieldItem}>• HTTPS-only trusted audio & artwork CDNs</Text>
          <Text style={styles.shieldItem}>• Executable & script payloads blocked</Text>
          <Text style={styles.shieldItem}>• HMAC-SHA256 signed LAN sync & anti-replay</Text>
        </AcrylicCard>

        <AcrylicCard elevated style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="sparkles" size={18} color={COLORS.primaryGlow} />
            <Text style={styles.cardHeading}>Creator Credit</Text>
          </View>
          <View style={styles.creatorRow}>
            <Text style={styles.creatorLabel}>Created & Engineered By</Text>
            <View style={styles.creatorBadge}>
              <Text style={styles.creatorName}>ITACHIAK</Text>
            </View>
          </View>
        </AcrylicCard>

        <AcrylicCard style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="information-circle" size={19} color={COLORS.textMuted} />
            <Text style={styles.cardHeading}>Educational Notice</Text>
          </View>
          <Text style={[styles.shieldItem, { color: COLORS.text, fontWeight: '600' }]}>
            Disclaimer: AirBeats is created for educational purposes only.
          </Text>
        </AcrylicCard>

        {isAdmin ? (
          <>
            <FluidPressable
              style={styles.adminBtn}
              onPress={() => setAdminPreviewListenerMode(false)}
            >
              <Text style={styles.adminBtnText}>Return to Admin Console</Text>
            </FluidPressable>
            <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
              <Text style={styles.logoutText}>Sign Out of Admin</Text>
            </TouchableOpacity>
          </>
        ) : (
          <FluidPressable
            style={styles.operatorBtn}
            onPress={() => setAdminModalOpen(true)}
          >
            <Text style={styles.operatorBtnText}>Operator / Admin Sign-In (Optional)</Text>
          </FluidPressable>
        )}
      </ScrollView>

      <HotspotSyncModal visible={syncModalOpen} onClose={() => setSyncModalOpen(false)} />

      <Modal visible={adminModalOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <AcrylicCard elevated style={styles.modalCard}>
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
              <FluidPressable style={styles.confirmBtn} onPress={handleAdminSignIn} disabled={submitting}>
                {submitting ? (
                  <ActivityIndicator color={COLORS.ctaText} />
                ) : (
                  <Text style={styles.confirmBtnText}>Sign In</Text>
                )}
              </FluidPressable>
            </View>
          </AcrylicCard>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { paddingHorizontal: 16, paddingTop: 10, gap: 14 },
  subtitle: { fontSize: 12.5, marginTop: 2 },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  swatchRow: { gap: 8, paddingTop: 4 },
  swatchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  swatchDot: { width: 12, height: 12, borderRadius: 6 },
  swatchLabel: { fontSize: 12.5, fontWeight: '700' },
  card: {
    padding: 16,
    gap: 10,
  },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  statsStrip: {
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: 10,
  },
  statsStripText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  name: { color: COLORS.text, fontSize: 17.5, fontWeight: '700' },
  meta: { color: COLORS.primaryGlow, fontSize: 12.5, fontWeight: '600', marginTop: 2 },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardHeading: { color: COLORS.text, fontSize: 15.5, fontWeight: '700' },
  shieldItem: { color: COLORS.textMuted, fontSize: 13, lineHeight: 19 },
  creatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgDeep,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  creatorLabel: { color: COLORS.textMuted, fontSize: 13, fontWeight: '600' },
  creatorBadge: {
    backgroundColor: COLORS.primaryMuted,
    borderWidth: 1,
    borderColor: COLORS.borderActive,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  creatorName: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  btnGrid: { gap: 8, marginTop: 2 },
  syncBtn: {
    backgroundColor: COLORS.syncAccent,
    borderRadius: RADII.pill,
    height: 45,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncBtnText: { color: COLORS.ctaText, fontWeight: '800', fontSize: 13.5 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.pill,
    height: 45,
  },
  actionBtnText: { color: COLORS.ctaText, fontWeight: '700', fontSize: 13.5 },
  twoCol: { flexDirection: 'row', gap: 8 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  linkBtn: { paddingVertical: 6, alignItems: 'center' },
  linkText: { color: COLORS.primaryGlow, fontSize: 12.5, fontWeight: '600' },
  apkList: { gap: 8, marginTop: 4 },
  emptyApk: { color: COLORS.textSubtle, fontSize: 12.5 },
  apkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 11,
  },
  apkName: { color: COLORS.text, fontSize: 13.5, fontWeight: '600' },
  apkMeta: { color: COLORS.textMuted, fontSize: 11.5 },
  installLabel: { color: COLORS.primaryGlow, fontSize: 12, fontWeight: '700' },
  operatorBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  operatorBtnText: { color: COLORS.textMuted, fontWeight: '600', fontSize: 13 },
  adminBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderRadius: RADII.pill,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminBtnText: { color: COLORS.adminAccent, fontWeight: '700' },
  logoutBtn: { paddingVertical: 10, alignItems: 'center' },
  logoutText: { color: COLORS.danger, fontWeight: '600' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(4, 6, 12, 0.78)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    borderRadius: RADII.sheet,
    padding: 20,
    gap: 12,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  input: {
    backgroundColor: COLORS.bgDeep,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 13,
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
    borderRadius: RADII.pill,
  },
  confirmBtnText: { color: COLORS.ctaText, fontWeight: '700' },
});
