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
  AcrylicCard,
  FluidPressable,
  LivingAmbientBackdrop,
} from '../../components/LivingFlowUI';
import { TrackRow } from '../../components/TrackRow';
import { useLibrary } from '../../context/LibraryContext';
import { usePlayer } from '../../context/PlayerContext';
import { COLORS, RADII } from '../../theme/colors';

export function PlaylistDetailScreen({ route, navigation }) {
  const { publicId } = route.params;
  const { currentTrack, playTrack } = usePlayer();
  const { isFavorite, toggleFavorite, renamePlaylist, deletePlaylist, removeTrackFromPlaylist } =
    useLibrary();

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

  const tracks = (playlist?.tracks || []).map((item) => item.track);

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right']}>
      <LivingAmbientBackdrop variant="violet" />
      <View style={styles.headerBlock}>
        <AcrylicCard elevated style={styles.headerCard}>
          <View style={styles.headerRow}>
            <View style={styles.coverBadge}>
              <Ionicons name="albums" size={24} color={COLORS.primaryGlow} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{playlist?.name}</Text>
              <Text style={styles.count}>
                {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}
              </Text>
            </View>
            <View style={styles.headerActions}>
              <FluidPressable style={styles.iconBtn} onPress={handleOpenRename}>
                <Ionicons name="pencil-outline" size={18} color={COLORS.text} />
              </FluidPressable>
              <FluidPressable style={styles.iconBtnDanger} onPress={handleDeletePlaylist}>
                <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
              </FluidPressable>
            </View>
          </View>

          {playlist?.description ? <Text style={styles.desc}>{playlist.description}</Text> : null}

          {tracks.length > 0 && (
            <FluidPressable
              style={styles.playAllBtn}
              onPress={() => playTrack(tracks[0], tracks)}
            >
              <Ionicons name="play" size={16} color={COLORS.ctaText} />
              <Text style={styles.playAllText}>Play Playlist</Text>
            </FluidPressable>
          )}
        </AcrylicCard>
      </View>

      <FlatList
        data={tracks}
        keyExtractor={(item, idx) => `${item.id}-${idx}`}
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
            onPlay={(t) => playTrack(t, tracks)}
            onToggleFavorite={toggleFavorite}
            onRemove={handleRemoveTrack}
          />
        )}
      />

      <Modal visible={renameOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <AcrylicCard elevated style={styles.modalCard}>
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
              <FluidPressable style={styles.saveBtn} onPress={handleSaveRename}>
                <Text style={styles.saveBtnText}>Save</Text>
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
  center: { flex: 1, backgroundColor: COLORS.bg, justifyContent: 'center', alignItems: 'center' },
  headerBlock: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 12 },
  headerCard: { padding: 16, gap: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  coverBadge: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: COLORS.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  count: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 2 },
  desc: { color: COLORS.textMuted, fontSize: 13, lineHeight: 18 },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnDanger: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.dangerMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.ctaBg,
    height: 46,
    borderRadius: RADII.pill,
  },
  playAllText: { color: COLORS.ctaText, fontSize: 14, fontWeight: '700' },
  list: { paddingHorizontal: 14 },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 42, fontSize: 13.5, paddingHorizontal: 24 },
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
    gap: 16,
    marginTop: 6,
  },
  cancelText: { color: COLORS.textMuted, fontWeight: '600' },
  saveBtn: {
    backgroundColor: COLORS.ctaBg,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: RADII.pill,
  },
  saveBtnText: { color: COLORS.ctaText, fontWeight: '700' },
});
