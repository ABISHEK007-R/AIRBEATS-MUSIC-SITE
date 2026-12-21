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
  GlassSurface,
  GlassPressable,
  GlassBackdrop,
  SectionRule,
} from '../../components/PureGlassUI';
import { PlaylistThumbnail } from '../../components/PlaylistThumbnail';
import { TrackRow } from '../../components/TrackRow';
import { DownloadsScreen } from './DownloadsScreen';
import { useDownloads } from '../../context/DownloadContext';
import { useLibrary } from '../../context/LibraryContext';
import { useLocation } from '../../context/LocationContext';
import { usePlayer } from '../../context/PlayerContext';
import { useTheme } from '../../context/ThemeContext';
import { genrePlaylistsService } from '../../services/genrePlaylistsService';
import { getStateLanguageProfile } from '../../services/locationStore';
import { MONO_FONT, RADII, SPACING } from '../../theme/colors';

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
  const { downloadStats, isOffline, isDownloaded, getMissingPlaylistInfo, downloadMissingPlaylist } = useDownloads();
  const { currentTrack, playTrack } = usePlayer();
  const langProfile = getStateLanguageProfile(location);

  const [section, setSection] = useState('PLAYLISTS'); // DOWNLOADS | PLAYLISTS | FAVORITES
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
      <GlassBackdrop />
      <View style={[styles.header, { borderBottomColor: colors.glassBorderSubtle }]}>
        <View>
          <Text style={[styles.title, { color: colors.text }]}>Vault</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            {downloadStats.completedCount} OFFLINE • {playlists.length} PLAYLISTS • {favorites.length} FAVORITES
          </Text>
        </View>
        <GlassPressable
          style={[styles.newBtn, { backgroundColor: colors.ctaBg }]}
          onPress={() => setModalOpen(true)}
        >
          <Ionicons name="add" size={16} color={colors.ctaText} />
          <Text style={[styles.newBtnText, { color: colors.ctaText }]}>New</Text>
        </GlassPressable>
      </View>

      <View style={styles.segmentWrap}>
        <GlassPressable
          active={section === 'DOWNLOADS'}
          containerStyle={{ flex: 1 }}
          style={[
            styles.segmentBtn,
            {
              backgroundColor: section === 'DOWNLOADS' ? colors.ctaBg : colors.surfaceSolid,
              borderColor: section === 'DOWNLOADS' ? colors.ctaBg : colors.glassBorder,
            },
          ]}
          onPress={() => setSection('DOWNLOADS')}
          scaleTo={0.99}
          accessibilityLabel={`Downloads (${downloadStats.completedCount})`}
        >
          <Text
            numberOfLines={1}
            allowFontScaling={false}
            style={[
              styles.segmentText,
              { color: section === 'DOWNLOADS' ? colors.ctaText : colors.text },
            ]}
          >
            {`Downloads (${downloadStats.completedCount})`}
          </Text>
        </GlassPressable>
        <GlassPressable
          active={section === 'PLAYLISTS'}
          containerStyle={{ flex: 1 }}
          style={[
            styles.segmentBtn,
            {
              backgroundColor: section === 'PLAYLISTS' ? colors.ctaBg : colors.surfaceSolid,
              borderColor: section === 'PLAYLISTS' ? colors.ctaBg : colors.glassBorder,
            },
          ]}
          onPress={() => setSection('PLAYLISTS')}
          scaleTo={0.99}
          accessibilityLabel="Playlists"
        >
          <Text
            numberOfLines={1}
            allowFontScaling={false}
            style={[
              styles.segmentText,
              { color: section === 'PLAYLISTS' ? colors.ctaText : colors.text },
            ]}
          >
            Playlists
          </Text>
        </GlassPressable>
        <GlassPressable
          active={section === 'FAVORITES'}
          containerStyle={{ flex: 1 }}
          style={[
            styles.segmentBtn,
            {
              backgroundColor: section === 'FAVORITES' ? colors.ctaBg : colors.surfaceSolid,
              borderColor: section === 'FAVORITES' ? colors.ctaBg : colors.glassBorder,
            },
          ]}
          onPress={() => setSection('FAVORITES')}
          scaleTo={0.99}
          accessibilityLabel={`Favorites (${favorites.length})`}
        >
          <Text
            numberOfLines={1}
            allowFontScaling={false}
            style={[
              styles.segmentText,
              { color: section === 'FAVORITES' ? colors.ctaText : colors.text },
            ]}
          >
            {`Favorites (${favorites.length})`}
          </Text>
        </GlassPressable>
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
            { paddingBottom: currentTrack ? 176 : 104 },
          ]}
          ListHeaderComponent={
            <View style={{ gap: 14, marginBottom: 6 }}>
              <View style={styles.quickDeckRow}>
                <GlassPressable style={{ flex: 1 }} onPress={() => navigation.navigate('Downloads')}>
                  <GlassSurface
                    elevated
                    leftAccentColor={colors.syncAccent}
                    style={styles.quickHalfCard}
                  >
                    <View style={styles.quickTopRow}>
                      <Ionicons name="cloud-done" size={18} color={colors.syncAccent} />
                      <Text style={[styles.quickCountMono, { color: colors.syncAccent }]}>
                        {downloadStats.completedCount}
                      </Text>
                    </View>
                    <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                      Offline Vault
                    </Text>
                    <Text style={[styles.cardSub, { color: colors.textMuted }]} numberOfLines={1}>
                      {formatStorageMb(downloadStats.totalBytes)}
                      {downloadStats.activeCount > 0 ? ` • ${downloadStats.activeCount} active` : ''}
                    </Text>
                  </GlassSurface>
                </GlassPressable>

                <GlassPressable style={{ flex: 1 }} onPress={() => navigation.navigate('Favorites')}>
                  <GlassSurface
                    elevated
                    leftAccentColor={colors.favorite}
                    style={styles.quickHalfCard}
                  >
                    <View style={styles.quickTopRow}>
                      <Ionicons name="heart" size={18} color={colors.favorite} />
                      <Text style={[styles.quickCountMono, { color: colors.favorite }]}>
                        {favorites.length}
                      </Text>
                    </View>
                    <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                      Favorite Songs
                    </Text>
                    <Text style={[styles.cardSub, { color: colors.textMuted }]} numberOfLines={1}>
                      {favorites.length} {favorites.length === 1 ? 'saved track' : 'saved tracks'}
                    </Text>
                  </GlassSurface>
                </GlassPressable>
              </View>

              {genrePlaylists.length > 0 && (
                <>
                  <SectionRule
                    code="01"
                    title={`${langProfile.displayLanguage} Genre Mixes`}
                    rightText={`${location.state} • 50–100`}
                    rightColor={colors.primaryGlow}
                  />

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.genreShelf}
                  >
                    {genrePlaylists.map((genre, idx) => (
                      <GlassPressable
                        key={genre.id}
                        style={[
                          styles.genreShelfCard,
                          { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
                        ]}
                        onPress={() =>
                          navigation.navigate('GenrePlaylist', {
                            genre: { ...genre, location },
                          })
                        }
                      >
                        <View style={styles.genreShelfTop}>
                          <PlaylistThumbnail
                            tracks={genre.tracks}
                            coverUrls={genre.coverUrls}
                            size={46}
                            accentColor={genre.accent}
                            iconName={genre.icon || 'musical-notes'}
                          />
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={[styles.genreCode, { color: genre.accent }]}>
                              {String(idx + 1).padStart(2, '0')}
                            </Text>
                            <Text style={[styles.genreShelfTag, { color: colors.textMuted }]}>
                              {genre.trackCount} TRACKS
                            </Text>
                          </View>
                        </View>
                        <Text style={[styles.genreShelfTitle, { color: colors.text }]} numberOfLines={1}>
                          {genre.title}
                        </Text>
                      </GlassPressable>
                    ))}
                  </ScrollView>
                </>
              )}

              <SectionRule
                code={genrePlaylists.length > 0 ? '02' : '01'}
                title="Custom Playlists"
                rightText={`${playlists.length}`}
              />
            </View>
          }
          ListEmptyComponent={
            <Text style={[styles.empty, { color: colors.textMuted }]}>
              No custom playlists yet. Tap "New" to create one.
            </Text>
          }
          renderItem={({ item }) => {
            return (
              <GlassPressable
                onPress={() => navigation.navigate('PlaylistDetail', { publicId: item.publicId })}
              >
                <GlassSurface style={styles.card}>
                  <PlaylistThumbnail
                    tracks={item.tracks}
                    coverUrl={item.coverImageUrl}
                    size={50}
                    accentColor={colors.primaryGlow}
                  />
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
                </GlassSurface>
              </GlassPressable>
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
            { paddingBottom: currentTrack ? 176 : 104 },
          ]}
          ListHeaderComponent={
            favorites.length > 0 ? (
              <View style={styles.favActionRow}>
                <GlassPressable
                  style={[styles.playAllFavBtn, { flex: 1, backgroundColor: colors.ctaBg }]}
                  onPress={() => {
                    if (isOffline) {
                      const offlineFavs = favorites.filter((t) => isDownloaded(t));
                      if (offlineFavs.length === 0) {
                        Alert.alert('Offline', 'No favorite songs are downloaded yet.');
                        return;
                      }
                      playTrack(offlineFavs[0], offlineFavs, {
                        source: 'offline-downloads',
                        offlineOnly: true,
                      });
                      return;
                    }
                    playTrack(favorites[0], favorites);
                  }}
                >
                  <Ionicons name="play" size={15} color={colors.ctaText} />
                  <Text style={[styles.playAllFavText, { color: colors.ctaText }]}>
                    {isOffline ? 'Play Offline' : 'Play All'}
                  </Text>
                </GlassPressable>
                <GlassPressable
                  style={[styles.favSecBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                  onPress={() => {
                    const pool = isOffline ? favorites.filter((t) => isDownloaded(t)) : favorites;
                    if (pool.length === 0) {
                      Alert.alert('Offline', 'No downloaded favorites available right now.');
                      return;
                    }
                    playTrack(pool[0], pool, {
                      shuffle: true,
                      ...(isOffline ? { source: 'offline-downloads', offlineOnly: true } : {}),
                    });
                  }}
                >
                  <Ionicons name="shuffle" size={15} color={colors.text} />
                  <Text style={[styles.favSecBtnText, { color: colors.text }]}>Shuffle</Text>
                </GlassPressable>
                <GlassPressable
                  style={[styles.favSecBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
                  onPress={async () => {
                    const missing = getMissingPlaylistInfo({ tracks: favorites }).missingTracks;
                    if (missing.length === 0) {
                      Alert.alert('All Offline', 'All favorite songs are already downloaded.');
                      return;
                    }
                    if (isOffline) {
                      Alert.alert('Offline', 'Connect to internet to download favorites.');
                      return;
                    }
                    const res = await downloadMissingPlaylist({ tracks: favorites });
                    Alert.alert('Queued', `Queued ${res.queuedCount} favorite tracks.`);
                  }}
                >
                  <Ionicons name="arrow-down-circle-outline" size={15} color={colors.primaryGlow} />
                  <Text style={[styles.favSecBtnText, { color: colors.primaryGlow }]}>Missing</Text>
                </GlassPressable>
              </View>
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
              onPlay={(t) => {
                if (isOffline) {
                  if (!isDownloaded(t)) {
                    Alert.alert('Offline Mode', `"${t.title}" is not downloaded yet.`);
                    return;
                  }
                  const offlineFavs = favorites.filter((f) => isDownloaded(f));
                  playTrack(t, offlineFavs.length > 0 ? offlineFavs : [t], {
                    source: 'offline-downloads',
                    offlineOnly: true,
                  });
                  return;
                }
                playTrack(t, favorites);
              }}
              onToggleFavorite={toggleFavorite}
              onAddToPlaylist={openAddToPlaylist}
            />
          )}
        />
      )}

      <Modal visible={modalOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <GlassSurface elevated style={styles.modalCard}>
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
              <GlassPressable
                style={[styles.createBtn, { backgroundColor: colors.ctaBg }]}
                onPress={handleCreate}
              >
                <Text style={[styles.createBtnText, { color: colors.ctaText }]}>Create</Text>
              </GlassPressable>
            </View>
          </GlassSurface>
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
    paddingHorizontal: SPACING.screenX,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  title: { fontSize: 21, fontWeight: '900', letterSpacing: -0.4 },
  subtitle: { fontFamily: MONO_FONT, fontSize: 10, marginTop: 2 },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    height: 34,
    borderRadius: RADII.control,
    gap: 4,
  },
  newBtnText: { fontFamily: MONO_FONT, fontWeight: '800', fontSize: 11 },
  segmentWrap: {
    flexDirection: 'row',
    marginHorizontal: SPACING.screenX,
    marginTop: 10,
    marginBottom: 10,
    gap: 6,
  },
  segmentBtn: {
    minHeight: 38,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 9,
    borderWidth: 1,
    borderRadius: RADII.control,
  },
  segmentText: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.3 },
  list: { paddingHorizontal: SPACING.screenX, gap: 8 },
  quickDeckRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickHalfCard: {
    paddingVertical: 12,
    paddingRight: 12,
    paddingLeft: 14,
    gap: 4,
  },
  quickTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  quickCountMono: {
    fontFamily: MONO_FONT,
    fontSize: 14.5,
    fontWeight: '900',
  },
  genreShelf: { gap: 8, paddingVertical: 2 },
  genreShelfCard: {
    width: 158,
    borderWidth: 1,
    borderRadius: RADII.tile,
    padding: 9,
    gap: 7,
  },
  genreShelfTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  genreCode: { fontFamily: MONO_FONT, fontSize: 10, fontWeight: '800' },
  genreShelfTitle: { fontSize: 13, fontWeight: '800' },
  genreShelfTag: { fontFamily: MONO_FONT, fontSize: 9.5, fontWeight: '700' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 10,
  },
  cover: { width: 42, height: 42, borderRadius: RADII.xs },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 14.5, fontWeight: '800' },
  cardSub: { fontSize: 11.5, marginTop: 1 },
  playAllFavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: RADII.control,
    height: 40,
  },
  playAllFavText: { fontFamily: MONO_FONT, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  favActionRow: {
    flexDirection: 'row',
    gap: 7,
    marginBottom: 8,
  },
  favSecBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    height: 40,
  },
  favSecBtnText: { fontFamily: MONO_FONT, fontSize: 11, fontWeight: '800' },
  empty: { textAlign: 'center', marginTop: 28, fontSize: 13.5 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(4, 6, 10, 0.82)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: RADII.card,
    padding: 18,
    gap: 12,
  },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  input: {
    borderWidth: 1,
    borderRadius: RADII.control,
    padding: 12,
    fontSize: 14,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 14,
    marginTop: 4,
  },
  cancelText: { fontWeight: '600', fontSize: 13.5 },
  createBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADII.control,
  },
  createBtnText: { fontFamily: MONO_FONT, fontWeight: '800', fontSize: 12 },
});
