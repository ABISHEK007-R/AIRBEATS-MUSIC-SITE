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
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AirBeatsLogo } from '../../components/AirBeatsLogo';
import { HotspotSyncModal } from '../../components/HotspotSyncModal';
import { useAuth } from '../../context/AuthContext';
import { useGroupSync } from '../../context/GroupSyncContext';
import { useLibrary } from '../../context/LibraryContext';
import { libraryBackupManager } from '../../services/libraryBackupManager';
import { COLORS, RADII } from '../../theme/colors';

function formatBytes(bytes) {
  const mb = (Number(bytes) || 0) / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export function ProfileScreen() {
  const { user, isAdmin, login, logout, setAdminPreviewListenerMode } = useAuth();
  const { isHosting, isClientConnected, connectedPeers } = useGroupSync();
  const { playlists, favorites, refreshAll } = useLibrary();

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
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.pageHeader}>
          <Text style={styles.overline}>AIRBEATS PREFERENCES</Text>
          <Text style={styles.title}>Settings</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.profileTop}>
            <AirBeatsLogo size={50} elevated />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{user?.displayName || 'AirBeats Listener'}</Text>
              <Text style={styles.meta}>Studio Noir Edition • v1.1.0</Text>
            </View>
          </View>
        </View>

        <View style={[styles.card, { borderColor: COLORS.syncBorder }]}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="wifi" size={20} color={COLORS.syncAccent} />
            <Text style={styles.cardHeading}>Hotspot & Wi-Fi Group Sync</Text>
          </View>
          <Text style={styles.shieldItem}>
            {isHosting
              ? `Hosting master clock session (${connectedPeers.length} connected)`
              : isClientConnected
              ? 'Synced to Host Hotspot Wi-Fi session'
              : 'Host turns on Personal Hotspot; listeners join over Wi-Fi with 100% pre-caching, live telemetry HUD, and HMAC security.'}
          </Text>
          <TouchableOpacity style={styles.syncBtn} onPress={() => setSyncModalOpen(true)}>
            <Ionicons name="wifi" size={16} color={COLORS.bg} />
            <Text style={styles.syncBtnText}>Open Hotspot Sync & Telemetry</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="download-outline" size={20} color={COLORS.primaryGlow} />
            <Text style={styles.cardHeading}>App Updates & Data Merger</Text>
          </View>
          <Text style={styles.shieldItem}>
            Scan Downloads for newer AirBeats APKs and preserve/merge your playlists ({playlists.length}) and favorites ({favorites.length}) across updates.
          </Text>

          <View style={styles.btnGrid}>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={handleScanDownloads}
              disabled={scanningApks}
            >
              {scanningApks ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="folder-open-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.actionBtnText}>Scan Downloads for APKs</Text>
                </>
              )}
            </TouchableOpacity>

            <View style={styles.twoCol}>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={handleExportBackup}
                disabled={backingUp}
              >
                <Text style={styles.secondaryBtnText}>Export Backup</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={handleMergeBackup}
                disabled={backingUp}
              >
                <Text style={styles.secondaryBtnText}>Merge Backup</Text>
              </TouchableOpacity>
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
                  <TouchableOpacity
                    key={apk.path}
                    style={styles.apkRow}
                    onPress={() => handleInstallApk(apk)}
                  >
                    <Ionicons name="logo-android" size={22} color={COLORS.primaryGlow} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.apkName} numberOfLines={1}>
                        {apk.name}
                      </Text>
                      <Text style={styles.apkMeta}>{formatBytes(apk.sizeBytes)}</Text>
                    </View>
                    <Text style={styles.installLabel}>Install & Merge</Text>
                  </TouchableOpacity>
                ))
              )}
            </View>
          )}
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="shield-checkmark" size={20} color={COLORS.syncAccent} />
            <Text style={styles.cardHeading}>Security & Architecture</Text>
          </View>
          <Text style={styles.shieldItem}>• HTTPS-only trusted audio & artwork CDNs</Text>
          <Text style={styles.shieldItem}>• Executable & script payloads blocked</Text>
          <Text style={styles.shieldItem}>• HMAC-SHA256 signed LAN sync & anti-replay</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="information-circle" size={20} color={COLORS.primaryGlow} />
            <Text style={styles.cardHeading}>Educational Notice</Text>
          </View>
          <Text style={[styles.shieldItem, { color: COLORS.text, fontWeight: '700' }]}>
            Disclaimer: AirBeats is created for educational purposes only.
          </Text>
        </View>

        {isAdmin ? (
          <>
            <TouchableOpacity
              style={styles.adminBtn}
              onPress={() => setAdminPreviewListenerMode(false)}
            >
              <Text style={styles.adminBtnText}>Return to Admin Console</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
              <Text style={styles.logoutText}>Sign Out of Admin</Text>
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            style={styles.operatorBtn}
            onPress={() => setAdminModalOpen(true)}
          >
            <Text style={styles.operatorBtnText}>Operator / Admin Sign-In (Optional)</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <HotspotSyncModal visible={syncModalOpen} onClose={() => setSyncModalOpen(false)} />

      <Modal visible={adminModalOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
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
              <TouchableOpacity style={styles.confirmBtn} onPress={handleAdminSignIn} disabled={submitting}>
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.confirmBtnText}>Sign In</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { padding: 16, gap: 14, paddingBottom: 30 },
  pageHeader: { paddingHorizontal: 2 },
  overline: { color: COLORS.primaryGlow, fontSize: 9.5, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: COLORS.text, fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderSubtle,
    borderWidth: 1,
    borderRadius: RADII.sheet,
    padding: 16,
    gap: 10,
  },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  name: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  meta: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 2 },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardHeading: { color: COLORS.text, fontSize: 15.5, fontWeight: '800' },
  shieldItem: { color: COLORS.textMuted, fontSize: 13, lineHeight: 19 },
  btnGrid: { gap: 8, marginTop: 2 },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.syncAccent,
    borderRadius: RADII.pill,
    paddingVertical: 12,
  },
  syncBtnText: { color: COLORS.bg, fontWeight: '800', fontSize: 13.5 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    borderRadius: RADII.pill,
    paddingVertical: 12,
  },
  actionBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 },
  twoCol: { flexDirection: 'row', gap: 8 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.pill,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryBtnText: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  linkBtn: { paddingVertical: 6, alignItems: 'center' },
  linkText: { color: COLORS.primaryGlow, fontSize: 12.5, fontWeight: '700' },
  apkList: { gap: 8, marginTop: 4 },
  emptyApk: { color: COLORS.textSubtle, fontSize: 12.5 },
  apkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    padding: 11,
  },
  apkName: { color: COLORS.text, fontSize: 13.5, fontWeight: '700' },
  apkMeta: { color: COLORS.textMuted, fontSize: 11.5 },
  installLabel: { color: COLORS.primaryGlow, fontSize: 12, fontWeight: '800' },
  operatorBtn: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderSubtle,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
  operatorBtnText: { color: COLORS.textMuted, fontWeight: '700', fontSize: 13 },
  adminBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderColor: COLORS.adminAccent,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
  adminBtnText: { color: COLORS.adminAccent, fontWeight: '800' },
  logoutBtn: { paddingVertical: 10, alignItems: 'center' },
  logoutText: { color: COLORS.danger, fontWeight: '700' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.78)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.sheet,
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  input: {
    backgroundColor: COLORS.bgDeep,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.tile,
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
  cancelText: { color: COLORS.textMuted, fontWeight: '700' },
  confirmBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADII.pill,
  },
  confirmBtnText: { color: '#FFFFFF', fontWeight: '800' },
});
