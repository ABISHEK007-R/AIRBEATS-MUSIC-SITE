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
            <Text style={styles.heading}>Save to Playlist</Text>
            <TouchableOpacity style={styles.closeBtn} onPress={closeAddToPlaylist}>
              <Ionicons name="close" size={19} color={COLORS.textMuted} />
            </TouchableOpacity>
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
              <Ionicons name="add" size={18} color="#FFFFFF" />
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
                    activeOpacity={0.76}
                  >
                    <View style={styles.plIconBox}>
                      <Ionicons name="albums-outline" size={18} color={COLORS.primaryGlow} />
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
                      <Ionicons name="checkmark-circle" size={21} color={COLORS.primary} />
                    ) : (
                      <Ionicons name="add-circle-outline" size={21} color={COLORS.textMuted} />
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
    backgroundColor: 'rgba(4, 6, 11, 0.82)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '78%',
    backgroundColor: COLORS.bgDeep,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 12,
  },
  handle: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignSelf: 'center',
    marginTop: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heading: { color: COLORS.text, fontSize: 19, fontWeight: '900' },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderSubtle,
    borderWidth: 1,
    borderRadius: RADII.card,
    padding: 10,
    gap: 11,
  },
  art: { width: 44, height: 44, borderRadius: RADII.xs },
  artFallback: {
    width: 44,
    height: 44,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackTitle: { color: COLORS.text, fontSize: 14.5, fontWeight: '700' },
  trackArtist: { color: COLORS.textMuted, fontSize: 12, marginTop: 1 },
  createRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 15,
    paddingVertical: 10,
    color: COLORS.text,
    fontSize: 14,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primary,
    borderRadius: RADII.pill,
    paddingHorizontal: 15,
  },
  createBtnDisabled: { opacity: 0.45 },
  createBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  list: { gap: 8, paddingBottom: 12 },
  empty: { color: COLORS.textMuted, textAlign: 'center', paddingVertical: 20, fontSize: 13.5 },
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderSubtle,
    borderWidth: 1,
    borderRadius: RADII.tile,
    paddingVertical: 11,
    paddingHorizontal: 11,
    gap: 11,
  },
  plIconBox: {
    width: 40,
    height: 40,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plName: { color: COLORS.text, fontSize: 14.5, fontWeight: '700' },
  plCount: { color: COLORS.textMuted, fontSize: 12, marginTop: 1 },
});
