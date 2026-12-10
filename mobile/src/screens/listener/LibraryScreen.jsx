import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { TrackRow } from '../../components/TrackRow';
import { useLibrary } from '../../context/LibraryContext';
import { usePlayer } from '../../context/PlayerContext';
import { COLORS, RADII } from '../../theme/colors';

export function LibraryScreen({ navigation }) {
  const {
    playlists,
    favorites,
    isFavorite,
    toggleFavorite,
    openAddToPlaylist,
    refreshAll,
    createPlaylist,
  } = useLibrary();
  const { currentTrack, playTrack } = usePlayer();

  const [section, setSection] = useState('PLAYLISTS'); // PLAYLISTS | FAVORITES
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    const unsub = navigation.addListener('focus', refreshAll);
    return unsub;
  }, [navigation, refreshAll]);

  const handleCreate = useCallback(async () => {
    if (!name.trim()) return;
    try {
      await createPlaylist({
        name: name.trim(),
        description: description.trim() || null,
      });
      setName('');
      setDescription('');
      setModalOpen(false);
    } catch (err) {
      Alert.alert('Notice', err.message || 'Unable to create playlist.');
    }
  }, [name, description, createPlaylist]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Your Library</Text>
          <Text style={styles.subtitle}>
            {playlists.length} playlists • {favorites.length} liked
          </Text>
        </View>
        <TouchableOpacity style={styles.newBtn} onPress={() => setModalOpen(true)}>
          <Ionicons name="add" size={18} color={COLORS.ctaText} />
          <Text style={styles.newBtnText}>New</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.segmentWrap}>
        <TouchableOpacity
          style={[styles.segmentBtn, section === 'PLAYLISTS' && styles.segmentBtnActive]}
          onPress={() => setSection('PLAYLISTS')}
        >
          <Text
            style={[styles.segmentText, section === 'PLAYLISTS' && styles.segmentTextActive]}
          >
            Playlists
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segmentBtn, section === 'FAVORITES' && styles.segmentBtnActive]}
          onPress={() => setSection('FAVORITES')}
        >
          <Text
            style={[styles.segmentText, section === 'FAVORITES' && styles.segmentTextActive]}
          >
            Favorites ({favorites.length})
          </Text>
        </TouchableOpacity>
      </View>

      {section === 'PLAYLISTS' ? (
        <FlatList
          data={playlists}
          keyExtractor={(item) => item.publicId}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <TouchableOpacity
              style={styles.favoritesCard}
              onPress={() => navigation.navigate('Favorites')}
              activeOpacity={0.8}
            >
              <View style={styles.heartBadge}>
                <Ionicons name="heart" size={20} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Favorite Songs</Text>
                <Text style={styles.cardSub}>
                  {favorites.length} {favorites.length === 1 ? 'saved track' : 'saved tracks'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
            </TouchableOpacity>
          }
          ListEmptyComponent={
            <Text style={styles.empty}>No playlists yet. Tap "New" to create one.</Text>
          }
          renderItem={({ item }) => {
            const thumb = item.coverImageUrl || item.tracks?.[0]?.track?.albumArtUrl;
            return (
              <TouchableOpacity
                style={styles.card}
                onPress={() => navigation.navigate('PlaylistDetail', { publicId: item.publicId })}
                activeOpacity={0.78}
              >
                {thumb ? (
                  <Image source={{ uri: thumb }} style={styles.cover} />
                ) : (
                  <View style={styles.iconBox}>
                    <Ionicons name="musical-notes" size={20} color={COLORS.textMuted} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.cardSub} numberOfLines={1}>
                    {item.trackCount} {item.trackCount === 1 ? 'song' : 'songs'}
                    {item.description ? ` • ${item.description}` : ''}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.textSubtle} />
              </TouchableOpacity>
            );
          }}
        />
      ) : (
        <FlatList
          data={favorites}
          keyExtractor={(item, idx) => `${item.id}-${idx}`}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            favorites.length > 0 ? (
              <TouchableOpacity
                style={styles.playAllFavBtn}
                onPress={() => playTrack(favorites[0], favorites)}
              >
                <Ionicons name="play" size={16} color={COLORS.ctaText} />
                <Text style={styles.playAllFavText}>Play All Favorites</Text>
              </TouchableOpacity>
            ) : null
          }
          ListEmptyComponent={
            <Text style={styles.empty}>
              Tap the heart on any song to save it to Favorites.
            </Text>
          }
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              isActive={currentTrack?.id === item.id}
              isFavorite={isFavorite(item.id)}
              onPlay={(t) => playTrack(t, favorites)}
              onToggleFavorite={toggleFavorite}
              onAddToPlaylist={openAddToPlaylist}
            />
          )}
        />
      )}

      <Modal visible={modalOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Create Playlist</Text>
            <TextInput
              style={styles.input}
              placeholder="Playlist name"
              placeholderTextColor={COLORS.textSubtle}
              value={name}
              onChangeText={setName}
            />
            <TextInput
              style={styles.input}
              placeholder="Description (optional)"
              placeholderTextColor={COLORS.textSubtle}
              value={description}
              onChangeText={setDescription}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setModalOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.createBtn} onPress={handleCreate}>
                <Text style={styles.createBtnText}>Create</Text>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
  },
  title: { color: COLORS.text, fontSize: 27, fontWeight: '800', letterSpacing: -0.6 },
  subtitle: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 2 },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.ctaBg,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    gap: 4,
  },
  newBtnText: { color: COLORS.ctaText, fontWeight: '700', fontSize: 13 },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    marginHorizontal: 18,
    marginBottom: 12,
    borderRadius: RADII.pill,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: RADII.pill,
  },
  segmentBtnActive: { backgroundColor: COLORS.surfacePressed },
  segmentText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },
  segmentTextActive: { color: COLORS.text },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 6 },
  favoritesCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: 13,
    marginBottom: 8,
    gap: 13,
  },
  heartBadge: {
    width: 50,
    height: 50,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.favorite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playAllFavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.pill,
    height: 44,
    marginBottom: 8,
  },
  playAllFavText: { color: COLORS.ctaText, fontSize: 14, fontWeight: '700' },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 44, fontSize: 13.5 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    gap: 13,
  },
  cover: { width: 54, height: 54, borderRadius: RADII.tile },
  iconBox: {
    width: 54,
    height: 54,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { color: COLORS.text, fontSize: 15.5, fontWeight: '600' },
  cardSub: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 2 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.sheet,
    padding: 20,
    gap: 12,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  input: {
    backgroundColor: COLORS.bgDeep,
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
  cancelText: { color: COLORS.textMuted, fontWeight: '600' },
  createBtn: {
    backgroundColor: COLORS.ctaBg,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: RADII.pill,
  },
  createBtnText: { color: COLORS.ctaText, fontWeight: '700' },
});
