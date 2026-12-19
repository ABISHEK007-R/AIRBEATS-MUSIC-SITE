import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { playlistApi } from '../../api/playlistApi';
import {
  GlassSurface,
  GlassPressable,
  GlassBackdrop,
} from '../../components/PureGlassUI';
import { PlaylistThumbnail } from '../../components/PlaylistThumbnail';
import { TrackRow } from '../../components/TrackRow';
import { useDownloads } from '../../context/DownloadContext';
import { useLibrary } from '../../context/LibraryContext';
import { usePlayer } from '../../context/PlayerContext';
import { useTheme } from '../../context/ThemeContext';
import { COLORS, MONO_FONT, RADII } from '../../theme/colors';

export function PlaylistDetailScreen({ route, navigation }) {
  const { publicId } = route.params;
  const { colors } = useTheme();
  const { currentTrack, playTrack } = usePlayer();
  const { isFavorite, toggleFavorite, renamePlaylist, deletePlaylist, removeTrackFromPlaylist } =
    useLibrary();
  const { isOffline, isDownloaded, getMissingPlaylistInfo, downloadMissingPlaylist } = useDownloads();

  const [playlist, setPlaylist] = useState(null);
  const [loading, setLoading] = useState(true);
  const [renameOpen, setRenameOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');

  const loadPlaylist = useCallback(async () => {
    try {
      const data = await playlistApi.getPlaylist(publicId);
      setPlaylist(data);
    } catch {
      Alert.alert('Notice', 'Unable to load playlist.');
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  }, [publicId, navigation]);

  useEffect(() => {
    loadPlaylist();
  }, [loadPlaylist]);

  const handleOpenRename = () => {
    setDraftName(playlist?.name || '');
    setDraftDesc(playlist?.description || '');
    setRenameOpen(true);
  };

  const handleSaveRename = async () => {
    if (!draftName.trim()) return;
    try {
      const updated = await renamePlaylist(publicId, {
        name: draftName.trim(),
        description: draftDesc.trim() || null,
      });
      setPlaylist(updated);
      setRenameOpen(false);
    } catch (err) {
      Alert.alert('Notice', err.response?.data?.message || err.message || 'Unable to rename playlist.');
    }
  };

  const handleRemoveTrack = async (track) => {
    try {
      const updated = await removeTrackFromPlaylist(publicId, track.id);
      setPlaylist(updated);
    } catch {
      Alert.alert('Notice', 'Unable to remove track.');
    }
  };

  const handleDeletePlaylist = () => {
    Alert.alert('Delete Playlist', `Delete "${playlist?.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deletePlaylist(publicId);
          navigation.goBack();
        },
      },
    ]);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center} edges={['left', 'right']}>
        <ActivityIndicator color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  const tracks = (playlist?.tracks || []).map((item) => item.track).filter(Boolean);
  const downloadedPlaylistTracks = tracks.filter((t) => isDownloaded(t));
  const missingInfo = getMissingPlaylistInfo(playlist);
  const missingCount = missingInfo.missingTracks.length;
  const activeBatchCount = missingInfo.alreadyActiveCount;

  const handlePlayPlaylist = () => {
    if (tracks.length === 0) return;
    if (isOffline) {
      if (downloadedPlaylistTracks.length === 0) {
        Alert.alert(
          'Offline Playlist',
          'None of the songs in this playlist are downloaded yet. Connect to the internet and tap "Download Missing" first.'
        );
        return;
      }
      playTrack(downloadedPlaylistTracks[0], downloadedPlaylistTracks, {
        source: 'offline-downloads',
        offlineOnly: true,
      });
      return;
    }
    playTrack(tracks[0], tracks);
  };

  const handlePlayTrackFromPlaylist = (t) => {
    if (isOffline) {
      if (!isDownloaded(t)) {
        Alert.alert(
          'Offline Mode',
          `"${t.title}" is not downloaded. Playing only downloaded songs is available offline.`
        );
        return;
      }
      playTrack(t, downloadedPlaylistTracks.length > 0 ? downloadedPlaylistTracks : [t], {
        source: 'offline-downloads',
        offlineOnly: true,
      });
      return;
    }
    playTrack(t, tracks);
  };

  const handleDownloadMissing = async () => {
    if (missingCount === 0) return;
    if (isOffline) {
      Alert.alert('Offline', 'Connect to the internet to download missing songs.');
      return;
    }
    try {
      const stats = await downloadMissingPlaylist(playlist);
      Alert.alert(
        'Playlist Downloads Queued',
        `Queued ${stats.queuedCount} missing ${stats.queuedCount === 1 ? 'song' : 'songs'} (${stats.skippedDownloadedCount} already downloaded skipped).`
      );
    } catch (err) {
      Alert.alert('Download Error', err.message || 'Unable to queue playlist downloads.');
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['left', 'right']}>
      <GlassBackdrop />
      <View style={styles.headerBlock}>
        <GlassSurface elevated leftAccentColor={COLORS.primaryGlow} style={styles.headerCard}>
          <View style={styles.headerRow}>
            <PlaylistThumbnail
              tracks={tracks}
              coverUrl={playlist?.coverImageUrl}
              size={60}
              accentColor={COLORS.primaryGlow}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{playlist?.name}</Text>
              <Text style={styles.count}>
                {tracks.length} {tracks.length === 1 ? 'song' : 'songs'} • {downloadedPlaylistTracks.length} downloaded
              </Text>
            </View>
            <View style={styles.headerActions}>
              <GlassPressable style={styles.iconBtn} onPress={handleOpenRename}>
                <Ionicons name="pencil-outline" size={18} color={COLORS.text} />
              </GlassPressable>
              <GlassPressable style={styles.iconBtnDanger} onPress={handleDeletePlaylist}>
                <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
              </GlassPressable>
            </View>
          </View>

          {playlist?.description ? <Text style={styles.desc}>{playlist.description}</Text> : null}

          {isOffline && tracks.length > 0 && (
            <View style={styles.offlineBanner}>
              <Ionicons name="cloud-offline-outline" size={14} color={COLORS.gold} />
              <Text style={styles.offlineBannerText}>
                Offline Mode • {downloadedPlaylistTracks.length} of {tracks.length} songs playable locally
              </Text>
            </View>
          )}

          {tracks.length > 0 && (
            <View style={styles.actionBarRow}>
              <GlassPressable style={styles.playAllBtn} onPress={handlePlayPlaylist}>
                <Ionicons name="play" size={16} color={COLORS.ctaText} />
                <Text style={styles.playAllText}>
                  {isOffline ? `Play Offline (${downloadedPlaylistTracks.length})` : 'Play Playlist'}
                </Text>
              </GlassPressable>

              <GlassPressable
                style={[
                  styles.dlMissingBtn,
                  missingCount === 0 && styles.dlMissingDoneBtn,
                ]}
                disabled={missingCount === 0 && activeBatchCount >= 0}
                onPress={handleDownloadMissing}
              >
                <Ionicons
                  name={missingCount === 0 && activeBatchCount === 0 ? 'checkmark-done' : 'arrow-down-circle-outline'}
                  size={16}
                  color={missingCount === 0 && activeBatchCount === 0 ? COLORS.syncAccent : COLORS.text}
                />
                <Text
                  style={[
                    styles.dlMissingText,
                    missingCount === 0 && activeBatchCount === 0 && { color: COLORS.syncAccent },
                  ]}
                  numberOfLines={1}
                >
                  {activeBatchCount > 0 && missingCount === 0
                    ? `Downloading (${activeBatchCount})`
                    : missingCount > 0
                      ? `Download Missing (${missingCount})`
                      : 'All Downloaded'}
                </Text>
              </GlassPressable>
            </View>
          )}
        </GlassSurface>
      </View>

      <FlatList
        data={tracks}
        keyExtractor={(item, idx) => `${item.id}-${idx}`}
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={5}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: currentTrack ? 172 : 104 },
        ]}
        ListEmptyComponent={
          <Text style={styles.empty}>
            This playlist is empty. Tap the options button on any song to add it here.
          </Text>
        }
        renderItem={({ item, index }) => (
          <TrackRow
            track={item}
            rank={index + 1}
            isActive={currentTrack?.id === item.id}
            isFavorite={isFavorite(item.id)}
            onPlay={handlePlayTrackFromPlaylist}
            onToggleFavorite={toggleFavorite}
            onRemove={handleRemoveTrack}
          />
        )}
      />

      <Modal visible={renameOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <GlassSurface elevated style={styles.modalCard}>
            <Text style={styles.modalTitle}>Rename Playlist</Text>
            <TextInput
              style={styles.input}
              placeholder="Playlist name"
              placeholderTextColor={COLORS.textSubtle}
              value={draftName}
              onChangeText={setDraftName}
            />
            <TextInput
              style={styles.input}
              placeholder="Description (optional)"
              placeholderTextColor={COLORS.textSubtle}
              value={draftDesc}
              onChangeText={setDraftDesc}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setRenameOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <GlassPressable style={styles.saveBtn} onPress={handleSaveRename}>
                <Text style={styles.saveBtnText}>Save</Text>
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
  center: { flex: 1, backgroundColor: COLORS.bg, justifyContent: 'center', alignItems: 'center' },
  headerBlock: { paddingHorizontal: 14, paddingTop: 8, paddingBottom: 10 },
  headerCard: { paddingVertical: 14, paddingRight: 14, paddingLeft: 17, gap: 11 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { color: COLORS.text, fontSize: 19, fontWeight: '800', letterSpacing: -0.3 },
  count: { fontFamily: MONO_FONT, color: COLORS.textMuted, fontSize: 10.5, marginTop: 2 },
  desc: { color: COLORS.textMuted, fontSize: 12.5, lineHeight: 17 },
  headerActions: { flexDirection: 'row', gap: 6 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.control,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnDanger: {
    width: 34,
    height: 34,
    borderRadius: RADII.control,
    backgroundColor: COLORS.dangerMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBarRow: {
    flexDirection: 'row',
    gap: 7,
  },
  playAllBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.ctaBg,
    height: 39,
    borderRadius: RADII.control,
  },
  playAllText: { fontFamily: MONO_FONT, color: COLORS.ctaText, fontSize: 11.5, fontWeight: '800' },
  dlMissingBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    height: 39,
    paddingHorizontal: 10,
    borderRadius: RADII.control,
  },
  dlMissingDoneBtn: {
    backgroundColor: COLORS.syncMuted,
    borderColor: COLORS.syncBorder,
  },
  dlMissingText: { fontFamily: MONO_FONT, color: COLORS.text, fontSize: 11.5, fontWeight: '800', flexShrink: 1 },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(246, 194, 82, 0.12)',
    borderRadius: RADII.xs,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  offlineBannerText: { color: COLORS.gold, fontSize: 12, fontWeight: '600' },
  list: { paddingHorizontal: 14 },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 42, fontSize: 13.5, paddingHorizontal: 24 },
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
    gap: 16,
    marginTop: 6,
  },
  cancelText: { color: COLORS.textMuted, fontWeight: '600' },
  saveBtn: {
    backgroundColor: COLORS.ctaBg,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADII.control,
  },
  saveBtnText: { fontFamily: MONO_FONT, color: COLORS.ctaText, fontWeight: '800', fontSize: 12 },
});
