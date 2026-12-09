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
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{playlist?.name}</Text>
          <Text style={styles.count}>
            {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}
          </Text>
          {playlist?.description ? (
            <Text style={styles.desc}>{playlist.description}</Text>
          ) : null}
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity style={styles.iconBtn} onPress={handleOpenRename}>
            <Ionicons name="pencil-outline" size={19} color={COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={handleDeletePlaylist}>
            <Ionicons name="trash-outline" size={19} color={COLORS.danger} />
          </TouchableOpacity>
        </View>
      </View>

      {tracks.length > 0 && (
        <View style={styles.playRow}>
          <TouchableOpacity
            style={styles.playAllBtn}
            onPress={() => playTrack(tracks[0], tracks)}
          >
            <Ionicons name="play" size={17} color={COLORS.bg} />
            <Text style={styles.playAllText}>Play Playlist</Text>
          </TouchableOpacity>
        </View>
      )}

      <FlatList
        data={tracks}
        keyExtractor={(item, idx) => `${item.id}-${idx}`}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>
            This playlist is empty. Tap + next to any song in Home or Search to add tracks.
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
          <View style={styles.modalCard}>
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
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveRename}>
                <Text style={styles.saveBtnText}>Save</Text>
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
  center: { flex: 1, backgroundColor: COLORS.bg, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 12,
  },
  title: { color: COLORS.text, fontSize: 22, fontWeight: '800' },
  count: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 2 },
  desc: { color: COLORS.textSubtle, fontSize: 13, marginTop: 4 },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playRow: {
    paddingHorizontal: 18,
    marginBottom: 10,
  },
  playAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingVertical: 11,
    borderRadius: RADII.tile,
  },
  playAllText: { color: COLORS.bg, fontWeight: '700', fontSize: 14 },
  list: { paddingHorizontal: 12, paddingBottom: 24 },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 44, paddingHorizontal: 24, lineHeight: 20 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.card,
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  input: {
    backgroundColor: COLORS.surface,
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
  cancelText: { color: COLORS.textMuted, fontWeight: '600' },
  saveBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: RADII.tile,
  },
  saveBtnText: { color: COLORS.bg, fontWeight: '700' },
});
