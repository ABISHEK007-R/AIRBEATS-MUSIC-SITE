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
import { TrackRow } from '../../components/TrackRow';
import { DownloadsScreen } from './DownloadsScreen';
import { useDownloads } from '../../context/DownloadContext';
import { useLibrary } from '../../context/LibraryContext';
import { useLocation } from '../../context/LocationContext';
import { usePlayer } from '../../context/PlayerContext';
import { useTheme } from '../../context/ThemeContext';
import { genrePlaylistsService } from '../../services/genrePlaylistsService';
import { getStateLanguageProfile } from '../../services/locationStore';
import { MONO_FONT, RADII } from '../../theme/colors';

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
      <GlassBackdrop />
      <View style={[styles.header, { borderBottomColor: colors.glassBorderSubtle }]}>
        <View>
          <Text style={[styles.title, { color: colors.text }]}>Your Vault</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            {playlists.length} PLAYLISTS • {downloadStats.completedCount} OFFLINE • {favorites.length} SAVED
          </Text>
        </View>
        <GlassPressable
          style={[styles.newBtn, { backgroundColor: colors.ctaBg }]}
          onPress={() => setModalOpen(true)}
        >
          <Ionicons name="add" size={16} color={colors.ctaText} />
          <Text style={[styles.newBtnText, { color: colors.ctaText }]}>NEW</Text>
        </GlassPressable>
      </View>

      <View
        style={[
          styles.segmentWrap,
          { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
        ]}
      >
        <GlassPressable
          style={[
            styles.segmentBtn,
            section === 'PLAYLISTS' && { backgroundColor: colors.ctaBg },
          ]}
          onPress={() => setSection('PLAYLISTS')}
          scaleTo={0.99}
        >
          <Text
            style={[
              styles.segmentText,
              { color: section === 'PLAYLISTS' ? colors.ctaText : colors.textMuted },
            ]}
          >
            PLAYLISTS
          </Text>
        </GlassPressable>
        <GlassPressable
          style={[
            styles.segmentBtn,
            styles.segmentMidBorder,
            { borderColor: colors.glassBorderSubtle },
            section === 'DOWNLOADS' && { backgroundColor: colors.ctaBg },
          ]}
          onPress={() => setSection('DOWNLOADS')}
          scaleTo={0.99}
        >
          <Text
            style={[
              styles.segmentText,
              { color: section === 'DOWNLOADS' ? colors.ctaText : colors.textMuted },
            ]}
          >
            OFFLINE ({downloadStats.completedCount})
          </Text>
        </GlassPressable>
        <GlassPressable
          style={[
            styles.segmentBtn,
            section === 'FAVORITES' && { backgroundColor: colors.ctaBg },
          ]}
          onPress={() => setSection('FAVORITES')}
          scaleTo={0.99}
        >
          <Text
            style={[
              styles.segmentText,
              { color: section === 'FAVORITES' ? colors.ctaText : colors.textMuted },
            ]}
          >
            SAVED ({favorites.length})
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
            { paddingBottom: currentTrack ? 154 : 88 },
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
                    <View style={[styles.genreTopBar, { backgroundColor: genre.accent }]} />
                    <Text style={[styles.genreCode, { color: genre.accent }]}>
                      {String(idx + 1).padStart(2, '0')}
                    </Text>
                    <Text style={[styles.genreShelfTitle, { color: colors.text }]} numberOfLines={1}>
                      {genre.title}
                    </Text>
                    <Text style={[styles.genreShelfTag, { color: colors.textMuted }]}>
                      {genre.trackCount} TRACKS
                    </Text>
                  </GlassPressable>
                ))}
              </ScrollView>

              <SectionRule
                code="02"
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
            const thumb = item.coverImageUrl || item.tracks?.[0]?.track?.albumArtUrl;
            return (
              <GlassPressable
                onPress={() => navigation.navigate('PlaylistDetail', { publicId: item.publicId })}
              >
                <GlassSurface style={styles.card}>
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
            { paddingBottom: currentTrack ? 154 : 88 },
          ]}
          ListHeaderComponent={
            favorites.length > 0 ? (
              <GlassPressable
                style={[styles.playAllFavBtn, { backgroundColor: colors.ctaBg }]}
                onPress={() => playTrack(favorites[0], favorites)}
              >
                <Ionicons name="play" size={15} color={colors.ctaText} />
                <Text style={[styles.playAllFavText, { color: colors.ctaText }]}>
                  Play All Favorites
                </Text>
              </GlassPressable>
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
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  title: { fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  subtitle: { fontFamily: MONO_FONT, fontSize: 10.5, marginTop: 2 },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 34,
    borderRadius: RADII.control,
    gap: 4,
  },
  newBtnText: { fontFamily: MONO_FONT, fontWeight: '800', fontSize: 11.5 },
  segmentWrap: {
    flexDirection: 'row',
    borderWidth: 1,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 12,
    borderRadius: RADII.control,
    overflow: 'hidden',
  },
  segmentBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
  },
  segmentMidBorder: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
  segmentText: { fontFamily: MONO_FONT, fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
  list: { paddingHorizontal: 16, gap: 8 },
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
    marginBottom: 4,
  },
  quickCountMono: {
    fontFamily: MONO_FONT,
    fontSize: 15,
    fontWeight: '900',
  },
  genreShelf: { gap: 8, paddingVertical: 2 },
  genreShelfCard: {
    width: 142,
    borderWidth: 1,
    borderRadius: RADII.tile,
    paddingHorizontal: 11,
    paddingBottom: 11,
    paddingTop: 12,
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  genreTopBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
  },
  genreCode: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '800' },
  genreShelfTitle: { fontSize: 13.5, fontWeight: '800' },
  genreShelfTag: { fontFamily: MONO_FONT, fontSize: 9.5, fontWeight: '700' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    gap: 11,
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
    height: 42,
    marginBottom: 8,
  },
  playAllFavText: { fontFamily: MONO_FONT, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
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
