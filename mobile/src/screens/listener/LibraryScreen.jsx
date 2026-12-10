import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { useTheme } from '../../context/ThemeContext';
import { genrePlaylistsService } from '../../services/genrePlaylistsService';
import { getStateLanguageProfile } from '../../services/locationStore';
import { RADII } from '../../theme/colors';

function formatStorageMb(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024 * 1024) return `${Math.max(0, Math.round(num / 1024))} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

export function LibraryScreen({ navigation, route }) {
  const { colors } = useTheme();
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
  const langProfile = getStateLanguageProfile(location);

  const [section, setSection] = useState('PLAYLISTS'); // PLAYLISTS | DOWNLOADS | FAVORITES
  const [genrePlaylists, setGenrePlaylists] = useState(() =>
    genrePlaylistsService.getGenreDefinitions(location)
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const leftVaultTabRef = useRef(false);

  const tabFocusNonce = route?.params?.tabFocusNonce;

  useEffect(() => {
    genrePlaylistsService
      .loadCachedGenresForLocation(location)
      .then(setGenrePlaylists)
      .catch(() => {});
  }, [location]);

  // Ensure switching Vault -> Downloads -> Home -> Vault cleanly re-renders the active Vault overview
  useEffect(() => {
    const parentTab = navigation.getParent();
    const unsubTabBlur = parentTab?.addListener('blur', () => {
      leftVaultTabRef.current = true;
    });
    const unsubFocus = navigation.addListener('focus', () => {
      if (leftVaultTabRef.current) {
        leftVaultTabRef.current = false;
        setSection('PLAYLISTS');
      }
      refreshAll();
      genrePlaylistsService
        .loadCachedGenresForLocation(location)
        .then(setGenrePlaylists)
        .catch(() => {});
    });
    return () => {
      unsubTabBlur?.();
      unsubFocus();
    };
  }, [navigation, refreshAll, location]);

  useEffect(() => {
    if (tabFocusNonce) {
      leftVaultTabRef.current = false;
      setSection('PLAYLISTS');
      refreshAll();
    }
  }, [tabFocusNonce, refreshAll]);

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
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top', 'left', 'right']}>
      <LivingAmbientBackdrop variant="blue" />
      <View style={styles.header}>
        <View>
          <Text style={[styles.title, { color: colors.text }]}>Your Vault</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            {playlists.length} playlists • {downloadStats.completedCount} offline • {favorites.length} liked
          </Text>
        </View>
        <FluidPressable
          style={[styles.newBtn, { backgroundColor: colors.ctaBg }]}
          onPress={() => setModalOpen(true)}
        >
          <Ionicons name="add" size={18} color={colors.ctaText} />
          <Text style={[styles.newBtnText, { color: colors.ctaText }]}>New</Text>
        </FluidPressable>
      </View>

      <View
        style={[
          styles.segmentWrap,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <FluidPressable
          style={[
            styles.segmentBtn,
            section === 'PLAYLISTS' && { backgroundColor: colors.ctaBg },
          ]}
          onPress={() => setSection('PLAYLISTS')}
          scaleTo={0.98}
        >
          <Text
            style={[
              styles.segmentText,
              { color: section === 'PLAYLISTS' ? colors.ctaText : colors.textMuted },
            ]}
          >
            Playlists
          </Text>
        </FluidPressable>
        <FluidPressable
          style={[
            styles.segmentBtn,
            section === 'DOWNLOADS' && { backgroundColor: colors.ctaBg },
          ]}
          onPress={() => setSection('DOWNLOADS')}
          scaleTo={0.98}
        >
          <Text
            style={[
              styles.segmentText,
              { color: section === 'DOWNLOADS' ? colors.ctaText : colors.textMuted },
            ]}
          >
            Downloads ({downloadStats.completedCount})
          </Text>
        </FluidPressable>
        <FluidPressable
          style={[
            styles.segmentBtn,
            section === 'FAVORITES' && { backgroundColor: colors.ctaBg },
          ]}
          onPress={() => setSection('FAVORITES')}
          scaleTo={0.98}
        >
          <Text
            style={[
              styles.segmentText,
              { color: section === 'FAVORITES' ? colors.ctaText : colors.textMuted },
            ]}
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
            { paddingBottom: currentTrack ? 154 : 88 },
          ]}
          ListHeaderComponent={
            <View style={{ gap: 10, marginBottom: 6 }}>
              <FluidPressable onPress={() => navigation.navigate('Downloads')}>
                <AcrylicCard elevated style={styles.quickDeckCard}>
                  <View style={[styles.dlBadge, { backgroundColor: colors.syncAccent }]}>
                    <Ionicons name="cloud-done" size={20} color={colors.ctaText} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>
                      Downloaded Songs
                    </Text>
                    <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                      {downloadStats.completedCount} offline • {formatStorageMb(downloadStats.totalBytes)}
                      {downloadStats.activeCount > 0 ? ` • ${downloadStats.activeCount} active` : ''}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </AcrylicCard>
              </FluidPressable>

              <FluidPressable onPress={() => navigation.navigate('Favorites')}>
                <AcrylicCard elevated style={styles.quickDeckCard}>
                  <View style={[styles.heartBadge, { backgroundColor: colors.favorite }]}>
                    <Ionicons name="heart" size={20} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>
                      Favorite Songs
                    </Text>
                    <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                      {favorites.length} {favorites.length === 1 ? 'saved track' : 'saved tracks'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </AcrylicCard>
              </FluidPressable>

              <View style={styles.genreRackHeader}>
                <Text style={[styles.rackTitle, { color: colors.text }]}>
                  {langProfile.displayLanguage} Genre Mixes
                </Text>
                <Text style={[styles.rackLoc, { color: colors.primaryGlow }]}>
                  {location.state} • 50–100 songs
                </Text>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.genreShelf}
              >
                {genrePlaylists.map((genre) => (
                  <FluidPressable
                    key={genre.id}
                    style={[
                      styles.genreShelfCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                    onPress={() =>
                      navigation.navigate('GenrePlaylist', {
                        genre: { ...genre, location },
                      })
                    }
                  >
                    <View style={[styles.genreDot, { backgroundColor: genre.accent }]} />
                    <Text style={[styles.genreShelfTitle, { color: colors.text }]} numberOfLines={1}>
                      {genre.title}
                    </Text>
                    <Text style={[styles.genreShelfTag, { color: colors.textMuted }]}>
                      {langProfile.displayLanguage} • {genre.trackCount} songs
                    </Text>
                  </FluidPressable>
                ))}
              </ScrollView>

              <Text style={[styles.customHeader, { color: colors.textSubtle }]}>
                Your Playlists
              </Text>
            </View>
          }
          ListEmptyComponent={
            <Text style={[styles.empty, { color: colors.textMuted }]}>
              No custom playlists yet. Tap "New" to create one.
            </Text>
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
                    <View style={[styles.iconBox, { backgroundColor: colors.primaryMuted }]}>
                      <Ionicons name="musical-notes" size={19} color={colors.primaryGlow} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={[styles.cardSub, { color: colors.textMuted }]} numberOfLines={1}>
                      {item.trackCount} {item.trackCount === 1 ? 'song' : 'songs'}
                      {item.description ? ` • ${item.description}` : ''}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color={colors.textSubtle} />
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
            { paddingBottom: currentTrack ? 154 : 88 },
          ]}
          ListHeaderComponent={
            favorites.length > 0 ? (
              <FluidPressable
                style={[styles.playAllFavBtn, { backgroundColor: colors.ctaBg }]}
                onPress={() => playTrack(favorites[0], favorites)}
              >
                <Ionicons name="play" size={15} color={colors.ctaText} />
                <Text style={[styles.playAllFavText, { color: colors.ctaText }]}>
                  Play All Favorites
                </Text>
              </FluidPressable>
            ) : null
          }
          ListEmptyComponent={
            <Text style={[styles.empty, { color: colors.textMuted }]}>
              Tap the heart on any song to save it here.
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
            <Text style={[styles.modalTitle, { color: colors.text }]}>Create Playlist</Text>
            <TextInput
              style={[
                styles.input,
                { backgroundColor: colors.bgDeep, borderColor: colors.border, color: colors.text },
              ]}
              placeholder="Playlist name"
              placeholderTextColor={colors.textSubtle}
              value={name}
              onChangeText={setName}
            />
            <TextInput
              style={[
                styles.input,
                { backgroundColor: colors.bgDeep, borderColor: colors.border, color: colors.text },
              ]}
              placeholder="Description (optional)"
              placeholderTextColor={colors.textSubtle}
              value={description}
              onChangeText={setDescription}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setModalOpen(false)}>
                <Text style={[styles.cancelText, { color: colors.textMuted }]}>Cancel</Text>
              </TouchableOpacity>
              <FluidPressable
                style={[styles.createBtn, { backgroundColor: colors.ctaBg }]}
                onPress={handleCreate}
              >
                <Text style={[styles.createBtnText, { color: colors.ctaText }]}>Create</Text>
              </FluidPressable>
            </View>
          </AcrylicCard>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
  },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { fontSize: 12.5, marginTop: 2 },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    gap: 4,
  },
  newBtnText: { fontWeight: '700', fontSize: 13 },
  segmentWrap: {
    flexDirection: 'row',
    borderWidth: 1,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: RADII.pill,
    padding: 3,
    gap: 3,
  },
  segmentBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: RADII.pill,
  },
  segmentText: { fontSize: 12.5, fontWeight: '700' },
  list: { paddingHorizontal: 16, gap: 9 },
  quickDeckCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    gap: 12,
  },
  dlBadge: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartBadge: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  genreRackHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: 6,
  },
  rackTitle: { fontSize: 16, fontWeight: '800' },
  rackLoc: { fontSize: 11.5, fontWeight: '600' },
  genreShelf: { gap: 9, paddingVertical: 2 },
  genreShelfCard: {
    width: 146,
    borderWidth: 1,
    borderRadius: RADII.tile,
    padding: 12,
    gap: 6,
  },
  genreDot: { width: 10, height: 10, borderRadius: 5 },
  genreShelfTitle: { fontSize: 14, fontWeight: '700' },
  genreShelfTag: { fontSize: 11 },
  customHeader: { fontSize: 12, fontWeight: '700', marginTop: 6 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 11,
    gap: 12,
  },
  cover: { width: 46, height: 46, borderRadius: 10 },
  iconBox: {
    width: 46,
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  cardSub: { fontSize: 12, marginTop: 2 },
  playAllFavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: RADII.pill,
    height: 44,
    marginBottom: 8,
  },
  playAllFavText: { fontSize: 13.5, fontWeight: '700' },
  empty: { textAlign: 'center', marginTop: 28, fontSize: 13.5 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(4, 6, 10, 0.78)',
    justifyContent: 'center',
    padding: 22,
  },
  modalCard: {
    borderRadius: RADII.sheet,
    padding: 18,
    gap: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  input: {
    borderWidth: 1,
    borderRadius: RADII.tile,
    padding: 12,
    fontSize: 14.5,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 14,
    marginTop: 4,
  },
  cancelText: { fontWeight: '600', fontSize: 14 },
  createBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: RADII.pill,
  },
  createBtnText: { fontWeight: '700', fontSize: 13.5 },
});
