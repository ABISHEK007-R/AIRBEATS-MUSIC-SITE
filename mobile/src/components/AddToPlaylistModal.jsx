import React, { useState } from 'react';
import {
  Alert,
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
import { useLibrary } from '../context/LibraryContext';
import { COLORS, RADII } from '../theme/colors';

export function AddToPlaylistModal() {
  const {
    playlists,
    addTargetTrack,
    closeAddToPlaylist,
    addTrackToPlaylist,
    createPlaylist,
  } = useLibrary();

  const [newTitle, setNewTitle] = useState('');
  const [busy, setBusy] = useState(false);

  if (!addTargetTrack) return null;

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
            <TouchableOpacity style={styles.closeBtn} onPress={closeAddToPlaylist}>
              <Ionicons name="close" size={20} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={styles.trackPreview}>
            {addTargetTrack.albumArtUrl ? (
              <Image source={{ uri: addTargetTrack.albumArtUrl }} style={styles.art} />
            ) : (
              <View style={styles.artFallback}>
                <Ionicons name="musical-note" size={18} color={COLORS.textMuted} />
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

          <View style={styles.createRow}>
            <TextInput
              style={styles.input}
              placeholder="New playlist name..."
              placeholderTextColor={COLORS.textSubtle}
              value={newTitle}
              onChangeText={setNewTitle}
              editable={!busy}
            />
            <TouchableOpacity
              style={[styles.createBtn, !newTitle.trim() && styles.createBtnDisabled]}
              disabled={!newTitle.trim() || busy}
              onPress={handleCreateAndAdd}
            >
              <Ionicons name="add" size={18} color={COLORS.bg} />
              <Text style={styles.createBtnText}>Create</Text>
            </TouchableOpacity>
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
                  <TouchableOpacity
                    key={pl.publicId}
                    style={styles.playlistRow}
                    disabled={busy || alreadyIn}
                    onPress={() => handleSelectPlaylist(pl.publicId, pl.name)}
                    activeOpacity={0.75}
                  >
                    <View style={styles.plIconBox}>
                      <Ionicons name="list" size={18} color={COLORS.textMuted} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.plName} numberOfLines={1}>
                        {pl.name}
                      </Text>
                      <Text style={styles.plCount}>
                        {pl.trackCount} {pl.trackCount === 1 ? 'song' : 'songs'}
                      </Text>
                    </View>
                    {alreadyIn ? (
                      <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
                    ) : (
                      <Ionicons name="add-circle-outline" size={20} color={COLORS.textMuted} />
                    )}
                  </TouchableOpacity>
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
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '78%',
    backgroundColor: COLORS.bgDeep,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    borderTopWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  heading: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.tile,
    padding: 10,
    marginBottom: 14,
  },
  art: { width: 42, height: 42, borderRadius: 8 },
  artFallback: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackTitle: { color: COLORS.text, fontSize: 14.5, fontWeight: '600' },
  trackArtist: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 2 },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.tile,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: COLORS.text,
    fontSize: 14,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: RADII.tile,
    gap: 4,
  },
  createBtnDisabled: {
    opacity: 0.45,
  },
  createBtnText: { color: COLORS.bg, fontWeight: '700', fontSize: 13.5 },
  list: { gap: 4, paddingBottom: 16 },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 24, fontSize: 13.5 },
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  plIconBox: {
    width: 40,
    height: 40,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plName: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  plCount: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
});
