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
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View style={styles.heroIcon}>
            <Ionicons name="albums" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.overline}>CUSTOM PLAYLIST</Text>
            <Text style={styles.title}>{playlist?.name}</Text>
            <Text style={styles.count}>
              {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.iconBtn} onPress={handleOpenRename}>
              <Ionicons name="pencil-outline" size={18} color={COLORS.text} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtnDanger} onPress={handleDeletePlaylist}>
              <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
            </TouchableOpacity>
          </View>
        </View>

        {playlist?.description ? (
          <Text style={styles.desc}>{playlist.description}</Text>
        ) : null}

        {tracks.length > 0 && (
          <TouchableOpacity
            style={styles.playAllBtn}
            onPress={() => playTrack(tracks[0], tracks)}
          >
            <Ionicons name="play" size={16} color="#FFFFFF" />
            <Text style={styles.playAllText}>Play Collection</Text>
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={tracks}
        keyExtractor={(item, idx) => `${item.id}-${idx}`}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>
            This playlist is empty. Tap + next to any song in Discover or Search to add tracks.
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
            <Text style={styles.modalTitle}>Edit Playlist</Text>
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
  heroCard: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 14,
    padding: 15,
    borderRadius: RADII.sheet,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIcon: {
    width: 52,
    height: 52,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overline: { color: COLORS.primaryGlow, fontSize: 9.5, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: COLORS.text, fontSize: 21, fontWeight: '900', letterSpacing: -0.4 },
  count: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 1 },
  desc: { color: COLORS.textMuted, fontSize: 13, lineHeight: 18 },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.surfaceElevated,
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
    backgroundColor: COLORS.primary,
    paddingVertical: 11.5,
    borderRadius: RADII.pill,
  },
  playAllText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  list: { paddingHorizontal: 14, paddingBottom: 24 },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 42, fontSize: 13.5, paddingHorizontal: 24 },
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
    gap: 16,
    marginTop: 6,
  },
  cancelText: { color: COLORS.textMuted, fontWeight: '700' },
  saveBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: RADII.pill,
  },
  saveBtnText: { color: '#FFFFFF', fontWeight: '800' },
});
