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
import {
  AcrylicCard,
  FluidPressable,
  LivingAmbientBackdrop,
} from '../../components/LivingFlowUI';
import { TrackRow } from '../../components/TrackRow';
import { DownloadsScreen } from './DownloadsScreen';
import { useDownloads } from '../../context/DownloadContext';
import { useLibrary } from '../../context/LibraryContext';
import { usePlayer } from '../../context/PlayerContext';
import { COLORS, RADII } from '../../theme/colors';

function formatStorageMb(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024 * 1024) return `${Math.max(0, Math.round(num / 1024))} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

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
  const { downloadStats } = useDownloads();
  const { currentTrack, playTrack } = usePlayer();

  const [section, setSection] = useState('PLAYLISTS'); // PLAYLISTS | DOWNLOADS | FAVORITES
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
      <LivingAmbientBackdrop variant="rose" />
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>PERSONAL MIXES</Text>
          <Text style={styles.title}>Your Library</Text>
          <Text style={styles.subtitle}>
            {playlists.length} playlists • {downloadStats.completedCount} offline • {favorites.length} liked
          </Text>
        </View>
        <FluidPressable style={styles.newBtn} onPress={() => setModalOpen(true)}>
          <Ionicons name="add" size={18} color={COLORS.ctaText} />
          <Text style={styles.newBtnText}>New</Text>
        </FluidPressable>
      </View>

      <View style={styles.segmentWrap}>
        <FluidPressable
          style={[styles.segmentBtn, section === 'PLAYLISTS' && styles.segmentBtnActive]}
          onPress={() => setSection('PLAYLISTS')}
          scaleTo={0.97}
        >
          <Text
            style={[styles.segmentText, section === 'PLAYLISTS' && styles.segmentTextActive]}
          >
            Playlists
          </Text>
        </FluidPressable>
        <FluidPressable
          style={[styles.segmentBtn, section === 'DOWNLOADS' && styles.segmentBtnActive]}
          onPress={() => setSection('DOWNLOADS')}
          scaleTo={0.97}
        >
          <Text
            style={[styles.segmentText, section === 'DOWNLOADS' && styles.segmentTextActive]}
          >
            Downloads ({downloadStats.completedCount})
          </Text>
        </FluidPressable>
        <FluidPressable
          style={[styles.segmentBtn, section === 'FAVORITES' && styles.segmentBtnActive]}
          onPress={() => setSection('FAVORITES')}
          scaleTo={0.97}
        >
          <Text
            style={[styles.segmentText, section === 'FAVORITES' && styles.segmentTextActive]}
          >
            Favorites ({favorites.length})
          </Text>
        </FluidPressable>
      </View>

      {section === 'PLAYLISTS' ? (
        <FlatList
          data={playlists}
          keyExtractor={(item) => item.publicId}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={5}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: currentTrack ? 172 : 104 },
          ]}
          ListHeaderComponent={
            <View style={{ gap: 10, marginBottom: 4 }}>
              <FluidPressable onPress={() => navigation.navigate('Downloads')}>
                <AcrylicCard elevated style={styles.downloadsHeroCard}>
                  <View style={styles.dlBadge}>
                    <Ionicons name="cloud-done" size={20} color={COLORS.ctaText} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Downloaded Songs</Text>
                    <Text style={styles.cardSub}>
                      {downloadStats.completedCount} offline • {formatStorageMb(downloadStats.totalBytes)}
                      {downloadStats.activeCount > 0 ? ` • ${downloadStats.activeCount} queued` : ''}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
                </AcrylicCard>
              </FluidPressable>

              <FluidPressable onPress={() => navigation.navigate('Favorites')}>
                <AcrylicCard elevated style={styles.favoritesCard}>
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
                </AcrylicCard>
              </FluidPressable>
            </View>
          }
          ListEmptyComponent={
            <Text style={styles.empty}>No playlists yet. Tap "New" to create one.</Text>
          }
          renderItem={({ item }) => {
            const thumb = item.coverImageUrl || item.tracks?.[0]?.track?.albumArtUrl;
            return (
              <FluidPressable
                onPress={() => navigation.navigate('PlaylistDetail', { publicId: item.publicId })}
              >
                <AcrylicCard style={styles.card}>
                  {thumb ? (
                    <Image source={{ uri: thumb }} style={styles.cover} />
                  ) : (
                    <View style={styles.iconBox}>
                      <Ionicons name="musical-notes" size={20} color={COLORS.primaryGlow} />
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
                </AcrylicCard>
              </FluidPressable>
            );
          }}
        />
      ) : section === 'DOWNLOADS' ? (
        <DownloadsScreen navigation={navigation} embedded />
      ) : (
        <FlatList
          data={favorites}
          keyExtractor={(item, idx) => `${item.id}-${idx}`}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: currentTrack ? 172 : 104 },
          ]}
          ListHeaderComponent={
            favorites.length > 0 ? (
              <FluidPressable
                style={styles.playAllFavBtn}
                onPress={() => playTrack(favorites[0], favorites)}
              >
                <Ionicons name="play" size={16} color={COLORS.ctaText} />
                <Text style={styles.playAllFavText}>Play All Favorites</Text>
              </FluidPressable>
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
          <AcrylicCard elevated style={styles.modalCard}>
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
              <FluidPressable style={styles.createBtn} onPress={handleCreate}>
                <Text style={styles.createBtnText}>Create</Text>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 12,
  },
  eyebrow: {
    color: COLORS.primaryGlow,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: { color: COLORS.text, fontSize: 27, fontWeight: '800', letterSpacing: -0.6 },
  subtitle: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 2 },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.ctaBg,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    gap: 4,
  },
  newBtnText: { color: COLORS.ctaText, fontWeight: '700', fontSize: 13 },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginHorizontal: 18,
    marginBottom: 14,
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
  segmentBtnActive: { backgroundColor: COLORS.ctaBg },
  segmentText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },
  segmentTextActive: { color: COLORS.ctaText },
  list: { paddingHorizontal: 16, gap: 10 },
  favoritesCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 13,
    marginBottom: 8,
    borderColor: 'rgba(255, 84, 120, 0.28)',
  },
  downloadsHeroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 13,
    borderColor: COLORS.syncBorder,
  },
  dlBadge: {
    width: 50,
    height: 50,
    borderRadius: 15,
    backgroundColor: COLORS.syncAccent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartBadge: {
    width: 50,
    height: 50,
    borderRadius: 15,
    backgroundColor: COLORS.favorite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 13,
  },
  cover: { width: 50, height: 50, borderRadius: 14 },
  iconBox: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { color: COLORS.text, fontSize: 15.5, fontWeight: '700' },
  cardSub: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 2 },
  playAllFavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.pill,
    height: 46,
    marginBottom: 12,
  },
  playAllFavText: { color: COLORS.ctaText, fontSize: 14, fontWeight: '700' },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 38, fontSize: 14 },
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
  createBtn: {
    backgroundColor: COLORS.ctaBg,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: RADII.pill,
  },
  createBtnText: { color: COLORS.ctaText, fontWeight: '700' },
});
