import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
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
import {
  AcrylicCard,
  FluidPressable,
  LivingAmbientBackdrop,
} from '../../components/LivingFlowUI';
import { TrackRow } from '../../components/TrackRow';
import { DownloadsScreen } from './DownloadsScreen';
import { useDownloads } from '../../context/DownloadContext';
import { useLibrary } from '../../context/LibraryContext';
import { useLocation } from '../../context/LocationContext';
import { usePlayer } from '../../context/PlayerContext';
import { genrePlaylistsService } from '../../services/genrePlaylistsService';
import { COLORS, MONO_FONT, RADII } from '../../theme/colors';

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
  const { location } = useLocation();
  const { downloadStats } = useDownloads();
  const { currentTrack, playTrack } = usePlayer();

  const [section, setSection] = useState('PLAYLISTS'); // PLAYLISTS | DOWNLOADS | FAVORITES
  const [genrePlaylists, setGenrePlaylists] = useState(() =>
    genrePlaylistsService.getGenreDefinitions(location)
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    genrePlaylistsService
      .loadCachedGenresForLocation(location)
      .then(setGenrePlaylists)
      .catch(() => {});
  }, [location]);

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
          <Text style={styles.eyebrow}>MONOLITH // MEDIA VAULT</Text>
          <Text style={styles.title}>VAULT</Text>
          <Text style={styles.subtitle}>
            {playlists.length} PLAYLISTS • {downloadStats.completedCount} OFFLINE • {favorites.length} LIKED
          </Text>
        </View>
        <FluidPressable style={styles.newBtn} onPress={() => setModalOpen(true)}>
          <Ionicons name="add" size={16} color={COLORS.ctaText} />
          <Text style={styles.newBtnText}>NEW</Text>
        </FluidPressable>
      </View>

      <View style={styles.segmentWrap}>
        <FluidPressable
          style={[styles.segmentBtn, section === 'PLAYLISTS' && styles.segmentBtnActive]}
          onPress={() => setSection('PLAYLISTS')}
          scaleTo={0.98}
        >
          <Text
            style={[styles.segmentText, section === 'PLAYLISTS' && styles.segmentTextActive]}
          >
            PLAYLISTS
          </Text>
        </FluidPressable>
        <FluidPressable
          style={[styles.segmentBtn, section === 'DOWNLOADS' && styles.segmentBtnActive]}
          onPress={() => setSection('DOWNLOADS')}
          scaleTo={0.98}
        >
          <Text
            style={[styles.segmentText, section === 'DOWNLOADS' && styles.segmentTextActive]}
          >
            DOWNLOADS ({downloadStats.completedCount})
          </Text>
        </FluidPressable>
        <FluidPressable
          style={[styles.segmentBtn, section === 'FAVORITES' && styles.segmentBtnActive]}
          onPress={() => setSection('FAVORITES')}
          scaleTo={0.98}
        >
          <Text
            style={[styles.segmentText, section === 'FAVORITES' && styles.segmentTextActive]}
          >
            LIKED ({favorites.length})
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
            { paddingBottom: currentTrack ? 148 : 84 },
          ]}
          ListHeaderComponent={
            <View style={{ gap: 10, marginBottom: 4 }}>
              <FluidPressable onPress={() => navigation.navigate('Downloads')}>
                <AcrylicCard elevated accentColor={COLORS.syncAccent} style={styles.quickDeckCard}>
                  <View style={styles.dlBadge}>
                    <Ionicons name="cloud-done" size={18} color={COLORS.ctaText} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Offline Downloads</Text>
                    <Text style={styles.cardSub}>
                      {downloadStats.completedCount} SAVED • {formatStorageMb(downloadStats.totalBytes)}
                      {downloadStats.activeCount > 0 ? ` • ${downloadStats.activeCount} ACTIVE` : ''}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color={COLORS.textMuted} />
                </AcrylicCard>
              </FluidPressable>

              <FluidPressable onPress={() => navigation.navigate('Favorites')}>
                <AcrylicCard elevated accentColor={COLORS.favorite} style={styles.quickDeckCard}>
                  <View style={styles.heartBadge}>
                    <Ionicons name="heart" size={18} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Favorite Songs</Text>
                    <Text style={styles.cardSub}>
                      {favorites.length} {favorites.length === 1 ? 'TRACK' : 'TRACKS'} SAVED
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color={COLORS.textMuted} />
                </AcrylicCard>
              </FluidPressable>

              <View style={styles.genreRackHeader}>
                <Text style={styles.rackTitle}>REGIONAL GENRE PLAYLISTS (50-100 TRK)</Text>
                <Text style={styles.rackLoc}>{String(location.state || '').toUpperCase()}</Text>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.genreShelf}
              >
                {genrePlaylists.map((genre) => (
                  <FluidPressable
                    key={genre.id}
                    style={styles.genreShelfCard}
                    onPress={() =>
                      navigation.navigate('GenrePlaylist', {
                        genre: { ...genre, location },
                      })
                    }
                  >
                    <View style={[styles.genreShelfBar, { backgroundColor: genre.accent }]} />
                    <Text style={[styles.genreShelfTag, { color: genre.accent }]}>
                      {genre.tag} • {genre.trackCount}
                    </Text>
                    <Text style={styles.genreShelfTitle} numberOfLines={1}>
                      {genre.title}
                    </Text>
                  </FluidPressable>
                ))}
              </ScrollView>

              <Text style={styles.customHeader}>YOUR CUSTOM PLAYLISTS</Text>
            </View>
          }
          ListEmptyComponent={
            <Text style={styles.empty}>No custom playlists yet. Tap "NEW" to create one.</Text>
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
                      <Ionicons name="musical-notes" size={18} color={COLORS.primaryGlow} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={styles.cardSub} numberOfLines={1}>
                      {item.trackCount} {item.trackCount === 1 ? 'SONG' : 'SONGS'}
                      {item.description ? ` • ${item.description}` : ''}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color={COLORS.textSubtle} />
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
            { paddingBottom: currentTrack ? 148 : 84 },
          ]}
          ListHeaderComponent={
            favorites.length > 0 ? (
              <FluidPressable
                style={styles.playAllFavBtn}
                onPress={() => playTrack(favorites[0], favorites)}
              >
                <Ionicons name="play" size={15} color={COLORS.ctaText} />
                <Text style={styles.playAllFavText}>PLAY ALL FAVORITES</Text>
              </FluidPressable>
            ) : null
          }
          ListEmptyComponent={
            <Text style={styles.empty}>
              Tap the heart icon on any song to save it to Favorites.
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
            <Text style={styles.modalTitle}>NEW PLAYLIST</Text>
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
                <Text style={styles.cancelText}>CANCEL</Text>
              </TouchableOpacity>
              <FluidPressable style={styles.createBtn} onPress={handleCreate}>
                <Text style={styles.createBtnText}>CREATE</Text>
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
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  eyebrow: {
    color: COLORS.primaryGlow,
    fontFamily: MONO_FONT,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  title: { color: COLORS.text, fontSize: 22, fontWeight: '900', letterSpacing: 0.4 },
  subtitle: { color: COLORS.textMuted, fontFamily: MONO_FONT, fontSize: 10, marginTop: 2 },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.ctaBg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.tile,
    gap: 4,
  },
  newBtnText: {
    color: COLORS.ctaText,
    fontFamily: MONO_FONT,
    fontWeight: '900',
    fontSize: 11.5,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgDeep,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginHorizontal: 14,
    marginVertical: 10,
    borderRadius: RADII.tile,
    padding: 3,
    gap: 3,
  },
  segmentBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: RADII.xs,
  },
  segmentBtnActive: { backgroundColor: COLORS.ctaBg },
  segmentText: {
    color: COLORS.textMuted,
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '800',
  },
  segmentTextActive: { color: COLORS.ctaText },
  list: { paddingHorizontal: 14, gap: 8 },
  quickDeckCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 12,
  },
  dlBadge: {
    width: 44,
    height: 44,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.syncAccent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartBadge: {
    width: 44,
    height: 44,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.favorite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  genreRackHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    paddingBottom: 4,
  },
  rackTitle: {
    color: COLORS.text,
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  rackLoc: {
    color: COLORS.primaryGlow,
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '800',
  },
  genreShelf: { gap: 8, paddingVertical: 2 },
  genreShelfCard: {
    width: 138,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.tile,
    padding: 10,
    gap: 4,
    overflow: 'hidden',
  },
  genreShelfBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2.5,
  },
  genreShelfTag: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '800',
    marginTop: 2,
  },
  genreShelfTitle: {
    color: COLORS.text,
    fontSize: 13.5,
    fontWeight: '800',
  },
  customHeader: {
    color: COLORS.textSubtle,
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
    marginTop: 4,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 12,
  },
  cover: { width: 44, height: 44, borderRadius: RADII.xs },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { color: COLORS.text, fontSize: 14.5, fontWeight: '700' },
  cardSub: { color: COLORS.textMuted, fontFamily: MONO_FONT, fontSize: 10.5, marginTop: 2 },
  playAllFavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.tile,
    height: 42,
    marginBottom: 10,
  },
  playAllFavText: {
    color: COLORS.ctaText,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '900',
  },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 28, fontSize: 13 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(4, 6, 10, 0.84)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: RADII.card,
    padding: 18,
    gap: 12,
  },
  modalTitle: {
    color: COLORS.text,
    fontFamily: MONO_FONT,
    fontSize: 15,
    fontWeight: '800',
  },
  input: {
    backgroundColor: COLORS.bgDeep,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.tile,
    padding: 12,
    color: COLORS.text,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 14,
    marginTop: 4,
  },
  cancelText: { color: COLORS.textMuted, fontFamily: MONO_FONT, fontWeight: '700', fontSize: 12 },
  createBtn: {
    backgroundColor: COLORS.ctaBg,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADII.tile,
  },
  createBtnText: { color: COLORS.ctaText, fontFamily: MONO_FONT, fontWeight: '900', fontSize: 12 },
});
