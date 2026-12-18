import React, { useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { PlaylistThumbnail } from './PlaylistThumbnail';
import { GlassPressable } from './PureGlassUI';
import { useDownloads } from '../context/DownloadContext';
import { useGroupSync } from '../context/GroupSyncContext';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import { COLORS, RADII } from '../theme/colors';

export function AddToPlaylistModal() {
  const {
    playlists,
    addTargetTrack,
    closeAddToPlaylist,
    addTrackToPlaylist,
    createPlaylist,
  } = useLibrary();
  const { getTrackDownloadState, downloadTrack } = useDownloads();
  const { isHosting } = useGroupSync();
  const { queueNextTrack } = usePlayer();

  const [newTitle, setNewTitle] = useState('');
  const [busy, setBusy] = useState(false);

  if (!addTargetTrack) return null;

  const dlState = getTrackDownloadState(addTargetTrack);
  const isDlDone = dlState.status === 'DOWNLOADED';
  const isDlBusy = dlState.status === 'DOWNLOADING' || dlState.status === 'QUEUED';

  const handleSelectPlaylist = async (playlistPublicId, playlistName) => {
    setBusy(true);
    try {
      await addTrackToPlaylist(playlistPublicId, addTargetTrack);
      Alert.alert('Added', `"${addTargetTrack.title}" added to ${playlistName}.`);
      closeAddToPlaylist();
    } catch (err) {
      Alert.alert('Playlist', err.message || 'Already in this playlist.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAndAdd = async () => {
    const clean = newTitle.trim();
    if (!clean) return;
    setBusy(true);
    try {
      const created = await createPlaylist({ name: clean, description: null });
      await addTrackToPlaylist(created.publicId, addTargetTrack);
      setNewTitle('');
      Alert.alert('Created & Added', `"${addTargetTrack.title}" added to "${created.name}".`);
      closeAddToPlaylist();
    } catch (err) {
      Alert.alert('Notice', err.message || 'Unable to create playlist.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={Boolean(addTargetTrack)} transparent animationType="slide">
      <View style={styles.overlay}>
        <SafeAreaView style={styles.sheet} edges={['bottom', 'left', 'right']}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <Text style={styles.heading}>Add to Playlist</Text>
            <GlassPressable style={styles.closeBtn} onPress={closeAddToPlaylist}>
              <Ionicons name="close" size={19} color={COLORS.textMuted} />
            </GlassPressable>
          </View>

          <View style={styles.trackPreview}>
            {addTargetTrack.albumArtUrl ? (
              <Image source={{ uri: addTargetTrack.albumArtUrl }} style={styles.art} />
            ) : (
              <View style={styles.artFallback}>
                <Ionicons name="musical-note" size={18} color={COLORS.primaryGlow} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.trackTitle} numberOfLines={1}>
                {addTargetTrack.title}
              </Text>
              <Text style={styles.trackArtist} numberOfLines={1}>
                {addTargetTrack.artistName}
              </Text>
            </View>
          </View>

          <View style={styles.quickActionRow}>
            <GlassPressable
              style={[styles.playNextBtn, { flex: 1 }]}
              onPress={() => {
                queueNextTrack(addTargetTrack);
                Alert.alert(
                  isHosting ? 'Pinned & Preloading' : 'Queued Next',
                  isHosting
                    ? `"${addTargetTrack.title}" pinned & preloading across synced devices for gapless next playback.`
                    : `"${addTargetTrack.title}" will play next in Upcoming Songs.`
                );
                closeAddToPlaylist();
              }}
            >
              <Ionicons
                name={isHosting ? 'radio' : 'play-skip-forward'}
                size={16}
                color={isHosting ? COLORS.syncAccent : COLORS.primaryGlow}
              />
              <Text style={styles.playNextText}>{isHosting ? 'Set as Next' : 'Play Next'}</Text>
            </GlassPressable>

            <GlassPressable
              style={[styles.playNextBtn, { flex: 1 }, isDlDone && styles.dlDoneQuickBtn]}
              disabled={isDlDone || isDlBusy}
              onPress={async () => {
                await downloadTrack(addTargetTrack).catch(() => {});
                closeAddToPlaylist();
              }}
            >
              <Ionicons
                name={isDlDone ? 'checkmark-done' : 'arrow-down-circle-outline'}
                size={16}
                color={isDlDone ? COLORS.syncAccent : COLORS.primaryGlow}
              />
              <Text style={[styles.playNextText, isDlDone && { color: COLORS.syncAccent }]}>
                {isDlDone
                  ? 'Downloaded'
                  : dlState.status === 'QUEUED'
                    ? 'Queued'
                    : dlState.status === 'DOWNLOADING'
                      ? `${dlState.progressPct}%`
                      : 'Download'}
              </Text>
            </GlassPressable>
          </View>

          <View style={styles.createRow}>
            <TextInput
              style={styles.input}
              placeholder="New playlist name"
              placeholderTextColor={COLORS.textSubtle}
              value={newTitle}
              onChangeText={setNewTitle}
              editable={!busy}
            />
            <GlassPressable
              style={[styles.createBtn, !newTitle.trim() && styles.createBtnDisabled]}
              disabled={!newTitle.trim() || busy}
              onPress={handleCreateAndAdd}
            >
              <Text style={styles.createBtnText}>Create</Text>
            </GlassPressable>
          </View>

          <ScrollView contentContainerStyle={styles.list}>
            {playlists.length === 0 ? (
              <Text style={styles.empty}>Create your first playlist above.</Text>
            ) : (
              playlists.map((pl) => {
                const alreadyIn = (pl.tracks || []).some(
                  (item) =>
                    String(item?.track?.id) === String(addTargetTrack.id) ||
                    (addTargetTrack.externalTrackId &&
                      item?.track?.externalTrackId === addTargetTrack.externalTrackId)
                );
                return (
                  <GlassPressable
                    key={pl.publicId}
                    style={styles.playlistRow}
                    disabled={busy || alreadyIn}
                    onPress={() => handleSelectPlaylist(pl.publicId, pl.name)}
                  >
                    <PlaylistThumbnail
                      tracks={pl.tracks}
                      coverUrl={pl.coverImageUrl}
                      size={42}
                      accentColor={COLORS.primaryGlow}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.plName} numberOfLines={1}>
                        {pl.name}
                      </Text>
                      <Text style={styles.plCount}>
                        {pl.trackCount} {pl.trackCount === 1 ? 'song' : 'songs'}
                      </Text>
                    </View>
                    {alreadyIn ? (
                      <Ionicons name="checkmark-circle" size={20} color={COLORS.primaryGlow} />
                    ) : (
                      <Ionicons name="add-circle-outline" size={20} color={COLORS.textMuted} />
                    )}
                  </GlassPressable>
                );
              })
            )}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(4, 6, 12, 0.78)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '78%',
    backgroundColor: COLORS.glassSheetBg,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 14,
  },
  handle: {
    width: 34,
    height: 3,
    borderRadius: RADII.xs,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignSelf: 'center',
    marginTop: 10,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { color: COLORS.text, fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: RADII.control,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    gap: 11,
  },
  art: { width: 42, height: 42, borderRadius: RADII.xs },
  artFallback: {
    width: 42,
    height: 42,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackTitle: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  trackArtist: { color: COLORS.textMuted, fontSize: 12, marginTop: 1 },
  createRow: { flexDirection: 'row', gap: 7 },
  input: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: COLORS.text,
    fontSize: 14,
  },
  createBtn: {
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.control,
    paddingHorizontal: 16,
    height: 44,
    justifyContent: 'center',
  },
  createBtnDisabled: { opacity: 0.45 },
  createBtnText: { color: COLORS.ctaText, fontWeight: '800', fontSize: 13 },
  list: { gap: 7, paddingBottom: 12 },
  empty: { color: COLORS.textMuted, textAlign: 'center', paddingVertical: 20, fontSize: 13.5 },
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.tile,
    paddingVertical: 10,
    paddingHorizontal: 11,
    gap: 11,
  },
  plName: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  plCount: { color: COLORS.textMuted, fontSize: 12, marginTop: 1 },
  playNextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primaryMuted,
    borderWidth: 1,
    borderColor: COLORS.borderActive,
    borderRadius: RADII.control,
    paddingVertical: 10,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dlDoneQuickBtn: {
    backgroundColor: COLORS.syncMuted,
    borderColor: COLORS.syncBorder,
  },
  playNextText: {
    color: COLORS.primaryGlow,
    fontSize: 13.5,
    fontWeight: '700',
  },
});
