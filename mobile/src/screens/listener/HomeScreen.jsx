import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { musicApi } from '../../api/musicApi';
import { AirBeatsLogo } from '../../components/AirBeatsLogo';
import {
  AcrylicCard,
  FluidPressable,
  LivingAmbientBackdrop,
} from '../../components/LivingFlowUI';
import { TrackRow } from '../../components/TrackRow';
import { useAuth } from '../../context/AuthContext';
import { useDownloads } from '../../context/DownloadContext';
import { useLibrary } from '../../context/LibraryContext';
import { useLocation } from '../../context/LocationContext';
import { usePlayer } from '../../context/PlayerContext';
import { useTheme } from '../../context/ThemeContext';
import {
  getAuthorsForLocation,
  loadFamousAuthorsWithPortraits,
} from '../../services/famousAuthorsCatalog';
import { genrePlaylistsService } from '../../services/genrePlaylistsService';
import {
  getCountryDisplayName,
  getStateLanguageProfile,
} from '../../services/locationStore';
import { RADII } from '../../theme/colors';
import { formatDurationMs } from '../../utils/formatDuration';

const HOME_PAGE_CHUNK = 25;

function getInitials(name) {
  return String(name || 'A')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

function AuthorAvatar({ imageUrl, name, colors }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imageUrl]);

  if (imageUrl && !failed) {
    return (
      <Image
        source={{ uri: imageUrl }}
        style={[styles.authorAvatar, { backgroundColor: colors.surfaceElevated }]}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <View style={[styles.authorAvatarFallback, { backgroundColor: colors.bgDeep }]}>
      <Text style={[styles.authorInitials, { color: colors.primaryGlow }]}>
        {getInitials(name)}
      </Text>
    </View>
  );
}

export function HomeScreen({ navigation }) {
  const { colors, activePreset, setPickerVisible: openThemePicker } = useTheme();
  const { isAdmin, setAdminPreviewListenerMode } = useAuth();
  const { isOffline, isSlowConnection, downstreamKbps } = useDownloads();
  const { location, setPickerVisible } = useLocation();
  const { isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { currentTrack, recentTracks, playTrack } = usePlayer();
  const countryDisplay = getCountryDisplayName(location.countryName || location.countryCode);
  const langProfile = getStateLanguageProfile(location);

  const flatListRef = useRef(null);
  const [topTracks, setTopTracks] = useState([]);
  const [visibleCount, setVisibleCount] = useState(HOME_PAGE_CHUNK);
  const [famousAuthors, setFamousAuthors] = useState(() => getAuthorsForLocation(location));
  const [genrePlaylists, setGenrePlaylists] = useState(() =>
    genrePlaylistsService.getGenreDefinitions(location)
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(
    async ({ forceRefresh = false } = {}) => {
      setFamousAuthors(getAuthorsForLocation(location));
      genrePlaylistsService
        .loadCachedGenresForLocation(location)
        .then(setGenrePlaylists)
        .catch(() => {});

      loadFamousAuthorsWithPortraits(location)
        .then((withPhotos) => setFamousAuthors(withPhotos))
        .catch(() => {});

      try {
        const locationHits = await musicApi.getFeatured(300, location, { forceRefresh });
        setTopTracks(locationHits);
        setVisibleCount(HOME_PAGE_CHUNK);
      } catch {
        if (!isOffline) {
          Alert.alert('Notice', 'Unable to load tracks right now.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [location, isOffline]
  );

  useEffect(() => {
    setLoading(true);
    loadData({ forceRefresh: false });
  }, [loadData]);

  const visibleTracks = useMemo(
    () => topTracks.slice(0, visibleCount),
    [topTracks, visibleCount]
  );

  const spotlightTrack = topTracks[0] || null;
  const hasMore = visibleCount < topTracks.length;

  const handleLoadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(topTracks.length, prev + HOME_PAGE_CHUNK));
  }, [topTracks.length]);

  const handlePlayRow = useCallback(
    (track) => {
      playTrack(track, topTracks);
    },
    [playTrack, topTracks]
  );

  const keyExtractor = useCallback((item, idx) => `${item.id}-${idx}`, []);

  const renderTrackItem = useCallback(
    ({ item, index }) => (
      <TrackRow
        track={item}
        rank={index + 1}
        isActive={currentTrack?.id === item.id}
        isFavorite={isFavorite(item.id)}
        onPlay={handlePlayRow}
        onToggleFavorite={toggleFavorite}
        onAddToPlaylist={openAddToPlaylist}
      />
    ),
    [currentTrack?.id, isFavorite, handlePlayRow, toggleFavorite, openAddToPlaylist]
  );

  const jumpToAuthors = useCallback(() => {
    flatListRef.current?.scrollToEnd({ animated: true });
  }, []);

  const renderHomeHeader = useMemo(
    () => (
      <View style={styles.sectionsWrap}>
        {spotlightTrack && (
          <AcrylicCard elevated style={styles.spotlightCard}>
            <View style={styles.spotlightRow}>
              <View style={styles.spotlightArtFrame}>
                {spotlightTrack.albumArtUrl ? (
                  <Image source={{ uri: spotlightTrack.albumArtUrl }} style={styles.spotlightArt} />
                ) : (
                  <View style={[styles.spotlightArtFallback, { backgroundColor: colors.bgDeep }]}>
                    <Ionicons name="musical-notes" size={28} color={colors.primaryGlow} />
                  </View>
                )}
              </View>

              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.spotlightOverline, { color: colors.primaryGlow }]}>
                  #1 in {location.state} • {langProfile.displayLanguage}
                </Text>
                <Text style={[styles.spotlightTitle, { color: colors.text }]} numberOfLines={2}>
                  {spotlightTrack.title}
                </Text>
                <Text style={[styles.spotlightArtist, { color: colors.textMuted }]} numberOfLines={1}>
                  {spotlightTrack.artistName}
                </Text>
                <Text style={[styles.spotlightMeta, { color: colors.textSubtle }]}>
                  {formatDurationMs(spotlightTrack.durationMs)} • {countryDisplay}
                </Text>
              </View>
            </View>

            <View style={styles.spotlightActions}>
              <FluidPressable
                style={[styles.spotlightPlayBtn, { backgroundColor: colors.ctaBg }]}
                onPress={() => playTrack(spotlightTrack, topTracks)}
              >
                <Ionicons name="play" size={15} color={colors.ctaText} />
                <Text style={[styles.spotlightPlayText, { color: colors.ctaText }]}>
                  Play Charts
                </Text>
              </FluidPressable>
              <FluidPressable
                style={[
                  styles.spotlightSecBtn,
                  { backgroundColor: colors.bgDeep, borderColor: colors.border },
                ]}
                onPress={jumpToAuthors}
              >
                <Text style={[styles.spotlightSecText, { color: colors.text }]}>Artists</Text>
              </FluidPressable>
            </View>
          </AcrylicCard>
        )}

        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {langProfile.displayLanguage} Genre Playlists
            </Text>
            <Text style={[styles.sectionMeta, { color: colors.primaryGlow }]}>
              50–100 songs
            </Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.genreCarousel}
          >
            {genrePlaylists.map((genre) => (
              <FluidPressable
                key={genre.id}
                style={[
                  styles.genreCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
                onPress={() =>
                  navigation.navigate('GenrePlaylist', {
                    genre: { ...genre, location },
                  })
                }
              >
                <View style={styles.genreTopRow}>
                  <View style={[styles.genreColorBadge, { backgroundColor: genre.accent }]} />
                  <Text style={[styles.genreCountText, { color: colors.textSubtle }]}>
                    {genre.trackCount} songs
                  </Text>
                </View>
                <Text style={[styles.genreTitle, { color: colors.text }]} numberOfLines={1}>
                  {genre.title}
                </Text>
                <Text style={[styles.genreLangTag, { color: colors.primaryGlow }]}>
                  {langProfile.displayLanguage}
                </Text>
                <Text style={[styles.genreSub, { color: colors.textMuted }]} numberOfLines={2}>
                  {genre.subtitle}
                </Text>
              </FluidPressable>
            ))}
          </ScrollView>
        </View>

        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Recently Played</Text>
            {recentTracks.length > 0 && (
              <Text style={[styles.sectionMeta, { color: colors.textSubtle }]}>
                {recentTracks.length}/10
              </Text>
            )}
          </View>

          {recentTracks.length === 0 ? (
            <AcrylicCard style={styles.recentEmptyCard}>
              <Ionicons name="musical-note-outline" size={16} color={colors.primaryGlow} />
              <Text style={[styles.recentEmpty, { color: colors.textMuted }]}>
                Songs you play will appear here for easy replay.
              </Text>
            </AcrylicCard>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.recentCarousel}
            >
              {recentTracks.map((item, idx) => {
                const active = currentTrack?.id === item.id;
                return (
                  <FluidPressable
                    key={`${item.id}-${idx}`}
                    style={[
                      styles.recentTile,
                      {
                        backgroundColor: active ? colors.surfaceElevated : colors.surface,
                        borderColor: active ? colors.borderActive : colors.border,
                      },
                    ]}
                    onPress={() => playTrack(item, recentTracks)}
                  >
                    {item.albumArtUrl ? (
                      <Image source={{ uri: item.albumArtUrl }} style={styles.recentTileArt} />
                    ) : (
                      <View style={[styles.recentTileArtFallback, { backgroundColor: colors.bgDeep }]}>
                        <Ionicons name="musical-notes" size={22} color={colors.textMuted} />
                      </View>
                    )}
                    <Text
                      style={[
                        styles.recentTileTitle,
                        { color: active ? colors.primaryGlow : colors.text },
                      ]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    <Text style={[styles.recentTileSub, { color: colors.textMuted }]} numberOfLines={1}>
                      {item.artistName}
                    </Text>
                  </FluidPressable>
                );
              })}
            </ScrollView>
          )}
        </View>

        <View style={styles.featuredHeader}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Top Hits in {location.state}
            </Text>
            <Text style={[styles.sectionMeta, { color: colors.primaryGlow }]}>
              {topTracks.length} songs
            </Text>
          </View>
          <Text style={[styles.locationSub, { color: colors.textMuted }]}>
            {langProfile.displayLanguage} • {countryDisplay} • Pull to refresh
          </Text>
        </View>
      </View>
    ),
    [
      spotlightTrack,
      genrePlaylists,
      recentTracks,
      currentTrack?.id,
      location,
      langProfile.displayLanguage,
      countryDisplay,
      topTracks,
      playTrack,
      jumpToAuthors,
      navigation,
      colors,
    ]
  );

  const renderAuthorsFooter = useMemo(
    () => (
      <View>
        {hasMore && (
          <FluidPressable
            style={[
              styles.loadMoreBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            onPress={handleLoadMore}
          >
            <Text style={[styles.loadMoreText, { color: colors.primaryGlow }]}>
              Load More ({topTracks.length - visibleCount} remaining)
            </Text>
          </FluidPressable>
        )}

        <View style={styles.authorsSection}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Popular Artists in {location.state}
            </Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.authorsCarousel}
          >
            {famousAuthors.map((author) => (
              <FluidPressable
                key={author.name}
                style={styles.authorCard}
                onPress={() =>
                  navigation.navigate('AuthorProfile', {
                    author: { ...author, location },
                  })
                }
              >
                <View style={[styles.authorRing, { borderColor: colors.border }]}>
                  <AuthorAvatar imageUrl={author.imageUrl} name={author.name} colors={colors} />
                </View>
                <Text style={[styles.authorName, { color: colors.text }]} numberOfLines={1}>
                  {author.name}
                </Text>
                <Text style={[styles.authorRole, { color: colors.textMuted }]} numberOfLines={1}>
                  {author.role}
                </Text>
              </FluidPressable>
            ))}
          </ScrollView>
        </View>
      </View>
    ),
    [
      hasMore,
      handleLoadMore,
      topTracks.length,
      visibleCount,
      location,
      famousAuthors,
      navigation,
      colors,
    ]
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top', 'left', 'right']}>
      <LivingAmbientBackdrop variant="blue" />
      <View style={styles.header}>
        <View style={styles.brandLeft}>
          <AirBeatsLogo size={34} />
          <View>
            <Text style={[styles.greeting, { color: colors.text }]}>Discover</Text>
            <Text style={[styles.subBrand, { color: colors.textMuted }]}>
              {langProfile.displayLanguage} • {countryDisplay}
            </Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          {isAdmin && (
            <TouchableOpacity
              style={styles.adminReturnBtn}
              onPress={() => setAdminPreviewListenerMode(false)}
            >
              <Text style={[styles.adminReturnText, { color: colors.adminAccent }]}>Admin</Text>
            </TouchableOpacity>
          )}
          <FluidPressable
            style={[
              styles.themeBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            onPress={() => openThemePicker(true)}
            accessibilityLabel="Change adaptive theme color"
          >
            <View style={[styles.themeDot, { backgroundColor: activePreset.swatch }]} />
          </FluidPressable>
          <FluidPressable
            style={[
              styles.locationBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            onPress={() => setPickerVisible(true)}
          >
            <Ionicons name="location-sharp" size={13} color={colors.primaryGlow} />
            <Text style={[styles.locationBtnText, { color: colors.text }]} numberOfLines={1}>
              {location.state}
            </Text>
            <Ionicons name="chevron-down" size={13} color={colors.textMuted} />
          </FluidPressable>
        </View>
      </View>

      {(isOffline || isSlowConnection) && (
        <View
          style={[
            styles.netStatusStrip,
            { backgroundColor: colors.surface, borderColor: colors.borderSubtle },
          ]}
        >
          <Ionicons
            name={isOffline ? 'cloud-offline-outline' : 'speedometer-outline'}
            size={13}
            color={isOffline ? colors.gold : colors.primaryGlow}
          />
          <Text style={[styles.netStatusText, { color: colors.textMuted }]} numberOfLines={1}>
            {isOffline
              ? 'Offline Mode • Downloaded songs in Vault remain playable'
              : `Slow Network (${downstreamKbps || '<400'} kbps) • Adaptive loading active`}
          </Text>
        </View>
      )}

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={visibleTracks}
          keyExtractor={keyExtractor}
          renderItem={renderTrackItem}
          ListHeaderComponent={renderHomeHeader}
          ListFooterComponent={renderAuthorsFooter}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: currentTrack ? 154 : 88 },
          ]}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={5}
          removeClippedSubviews
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadData({ forceRefresh: true });
              }}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Pull down or pick another state/country to refresh songs.
            </Text>
          }
        />
      )}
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
    gap: 8,
  },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  greeting: { fontSize: 23, fontWeight: '800', letterSpacing: -0.5 },
  subBrand: { fontSize: 11.5, marginTop: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  adminReturnBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  adminReturnText: { fontSize: 11.5, fontWeight: '700' },
  themeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeDot: { width: 14, height: 14, borderRadius: 7 },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    maxWidth: 152,
  },
  locationBtnText: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  netStatusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.tile,
    borderWidth: 1,
  },
  netStatusText: { flex: 1, fontSize: 11.5, fontWeight: '600' },
  loaderWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingHorizontal: 16, paddingTop: 4 },
  sectionsWrap: { gap: 20, marginBottom: 10 },
  spotlightCard: { padding: 15, gap: 13 },
  spotlightRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  spotlightArtFrame: { borderRadius: 12, overflow: 'hidden' },
  spotlightArt: { width: 84, height: 84 },
  spotlightArtFallback: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightOverline: { fontSize: 11, fontWeight: '700' },
  spotlightTitle: { fontSize: 17.5, fontWeight: '800', letterSpacing: -0.3 },
  spotlightArtist: { fontSize: 13.5, fontWeight: '600' },
  spotlightMeta: { fontSize: 11.5 },
  spotlightActions: { flexDirection: 'row', gap: 10 },
  spotlightPlayBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: RADII.pill,
    height: 42,
  },
  spotlightPlayText: { fontSize: 13.5, fontWeight: '700' },
  spotlightSecBtn: {
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 18,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightSecText: { fontSize: 13, fontWeight: '600' },
  sectionBlock: { gap: 10 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  sectionTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  sectionMeta: { fontSize: 12, fontWeight: '700' },
  genreCarousel: { gap: 10, paddingVertical: 2 },
  genreCard: {
    width: 156,
    borderWidth: 1,
    borderRadius: RADII.card,
    padding: 12,
    gap: 5,
  },
  genreTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  genreColorBadge: { width: 12, height: 12, borderRadius: 6 },
  genreCountText: { fontSize: 11, fontWeight: '600' },
  genreTitle: { fontSize: 15, fontWeight: '700' },
  genreLangTag: { fontSize: 11, fontWeight: '700' },
  genreSub: { fontSize: 11.5, lineHeight: 15 },
  recentEmptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 13,
  },
  recentEmpty: { flex: 1, fontSize: 12.5 },
  recentCarousel: { gap: 11 },
  recentTile: {
    width: 126,
    borderRadius: RADII.tile,
    borderWidth: 1,
    padding: 7,
  },
  recentTileArt: {
    width: 110,
    height: 110,
    borderRadius: 9,
    marginBottom: 7,
  },
  recentTileArtFallback: {
    width: 110,
    height: 110,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 7,
  },
  recentTileTitle: { fontSize: 12.5, fontWeight: '700' },
  recentTileSub: { fontSize: 11, marginTop: 2 },
  featuredHeader: { gap: 2 },
  locationSub: { fontSize: 12 },
  loadMoreBtn: {
    marginTop: 12,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  loadMoreText: { fontWeight: '700', fontSize: 13 },
  authorsSection: { marginTop: 22, gap: 12, marginBottom: 10 },
  authorsCarousel: { gap: 13 },
  authorCard: { width: 110, alignItems: 'center', gap: 6 },
  authorRing: {
    padding: 2.5,
    borderRadius: 50,
    borderWidth: 1,
  },
  authorAvatar: { width: 90, height: 90, borderRadius: 45 },
  authorAvatarFallback: {
    width: 90,
    height: 90,
    borderRadius: 45,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorInitials: { fontSize: 25, fontWeight: '800' },
  authorName: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  authorRole: { fontSize: 11, textAlign: 'center' },
  emptyText: { textAlign: 'center', marginTop: 28, fontSize: 13.5 },
});
