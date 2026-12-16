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
  GlassSurface,
  GlassPressable,
  GlassBackdrop,
  SectionRule,
} from '../../components/PureGlassUI';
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
import { MONO_FONT, RADII } from '../../theme/colors';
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
          <GlassSurface
            elevated
            leftAccentColor={colors.primaryGlow}
            style={styles.spotlightCard}
          >
            <View style={styles.spotlightRow}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.spotlightOverline, { color: colors.primaryGlow }]}>
                  #01 // {location.state.toUpperCase()} • {langProfile.displayLanguage.toUpperCase()}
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

              <View style={[styles.spotlightArtFrame, { borderColor: colors.glassBorder }]}>
                {spotlightTrack.albumArtUrl ? (
                  <Image source={{ uri: spotlightTrack.albumArtUrl }} style={styles.spotlightArt} />
                ) : (
                  <View style={[styles.spotlightArtFallback, { backgroundColor: colors.bgDeep }]}>
                    <Ionicons name="musical-notes" size={28} color={colors.primaryGlow} />
                  </View>
                )}
              </View>
            </View>

            <View style={styles.spotlightActions}>
              <GlassPressable
                style={[styles.spotlightPlayBtn, { backgroundColor: colors.ctaBg }]}
                onPress={() => playTrack(spotlightTrack, topTracks)}
              >
                <Ionicons name="play" size={14} color={colors.ctaText} />
                <Text style={[styles.spotlightPlayText, { color: colors.ctaText }]}>
                  PLAY CHARTS
                </Text>
              </GlassPressable>
              <GlassPressable
                style={[
                  styles.spotlightSecBtn,
                  { backgroundColor: colors.bgDeep, borderColor: colors.glassBorder },
                ]}
                onPress={jumpToAuthors}
              >
                <Text style={[styles.spotlightSecText, { color: colors.text }]}>ARTISTS</Text>
              </GlassPressable>
            </View>
          </GlassSurface>
        )}

        <View style={styles.sectionBlock}>
          <SectionRule
            code="01"
            title={`${langProfile.displayLanguage} Genre Decks`}
            rightText="50–100"
            rightColor={colors.primaryGlow}
          />

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.genreCarousel}
          >
            {genrePlaylists.map((genre, idx) => (
              <GlassPressable
                key={genre.id}
                style={[
                  styles.genreCard,
                  { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
                ]}
                onPress={() =>
                  navigation.navigate('GenrePlaylist', {
                    genre: { ...genre, location },
                  })
                }
              >
                <View style={[styles.genreTopBar, { backgroundColor: genre.accent }]} />
                <View style={styles.genreTopRow}>
                  <Text style={[styles.genreIndexCode, { color: genre.accent }]}>
                    {String(idx + 1).padStart(2, '0')}
                  </Text>
                  <Text style={[styles.genreCountText, { color: colors.textSubtle }]}>
                    {genre.trackCount} TRACKS
                  </Text>
                </View>
                <Text style={[styles.genreTitle, { color: colors.text }]} numberOfLines={1}>
                  {genre.title}
                </Text>
                <Text style={[styles.genreSub, { color: colors.textMuted }]} numberOfLines={2}>
                  {genre.subtitle}
                </Text>
              </GlassPressable>
            ))}
          </ScrollView>
        </View>

        <View style={styles.sectionBlock}>
          <SectionRule
            code="02"
            title="Recently Played"
            rightText={recentTracks.length > 0 ? `${recentTracks.length}/10` : null}
          />

          {recentTracks.length === 0 ? (
            <GlassSurface style={styles.recentEmptyCard}>
              <Ionicons name="musical-note-outline" size={16} color={colors.primaryGlow} />
              <Text style={[styles.recentEmpty, { color: colors.textMuted }]}>
                Tracks you play appear here for instant replay.
              </Text>
            </GlassSurface>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.recentCarousel}
            >
              {recentTracks.map((item, idx) => {
                const active = currentTrack?.id === item.id;
                return (
                  <GlassPressable
                    key={`${item.id}-${idx}`}
                    style={[
                      styles.recentStripTile,
                      {
                        backgroundColor: active ? colors.glassFillElevated : colors.glassFill,
                        borderColor: active ? colors.borderActive : colors.glassBorder,
                      },
                    ]}
                    onPress={() => playTrack(item, recentTracks)}
                  >
                    {item.albumArtUrl ? (
                      <Image source={{ uri: item.albumArtUrl }} style={styles.recentTileArt} />
                    ) : (
                      <View style={[styles.recentTileArtFallback, { backgroundColor: colors.bgDeep }]}>
                        <Ionicons name="musical-notes" size={16} color={colors.textMuted} />
                      </View>
                    )}
                    <View style={styles.recentTileMeta}>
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
                    </View>
                  </GlassPressable>
                );
              })}
            </ScrollView>
          )}
        </View>

        <View style={styles.featuredHeader}>
          <SectionRule
            code="03"
            title={`Top Hits • ${location.state}`}
            rightText={`${topTracks.length} SONGS`}
            rightColor={colors.primaryGlow}
          />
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
          <GlassPressable
            style={[
              styles.loadMoreBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            onPress={handleLoadMore}
          >
            <Text style={[styles.loadMoreText, { color: colors.primaryGlow }]}>
              Load More ({topTracks.length - visibleCount} remaining)
            </Text>
          </GlassPressable>
        )}

        <View style={styles.authorsSection}>
          <SectionRule
            code="04"
            title={`Artists • ${location.state}`}
          />

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.authorsCarousel}
          >
            {famousAuthors.map((author) => (
              <GlassPressable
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
              </GlassPressable>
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
      <GlassBackdrop />
      <View style={[styles.header, { borderBottomColor: colors.glassBorderSubtle }]}>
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
          <GlassPressable
            style={[
              styles.themeBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            onPress={() => openThemePicker(true)}
            accessibilityLabel="Change adaptive theme color"
          >
            <View style={[styles.themeDot, { backgroundColor: activePreset.swatch }]} />
          </GlassPressable>
          <GlassPressable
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
          </GlassPressable>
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
    borderBottomWidth: 1,
    gap: 8,
  },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  greeting: { fontSize: 21, fontWeight: '900', letterSpacing: -0.4 },
  subBrand: { fontFamily: MONO_FONT, fontSize: 10.5, marginTop: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  adminReturnBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderRadius: RADII.control,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  adminReturnText: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '800' },
  themeBtn: {
    width: 32,
    height: 32,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeDot: { width: 12, height: 12, borderRadius: RADII.xs },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 32,
    borderRadius: RADII.control,
    maxWidth: 152,
  },
  locationBtnText: { fontSize: 11.5, fontWeight: '700', flexShrink: 1 },
  netStatusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.control,
    borderWidth: 1,
  },
  netStatusText: { flex: 1, fontSize: 11.5, fontWeight: '600' },
  loaderWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingHorizontal: 16, paddingTop: 12 },
  sectionsWrap: { gap: 18, marginBottom: 10 },
  spotlightCard: { paddingVertical: 14, paddingRight: 14, paddingLeft: 17, gap: 13 },
  spotlightRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  spotlightArtFrame: { borderRadius: RADII.tile, borderWidth: 1, overflow: 'hidden' },
  spotlightArt: { width: 98, height: 98 },
  spotlightArtFallback: {
    width: 98,
    height: 98,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightOverline: { fontFamily: MONO_FONT, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  spotlightTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  spotlightArtist: { fontSize: 13, fontWeight: '600' },
  spotlightMeta: { fontFamily: MONO_FONT, fontSize: 10.5 },
  spotlightActions: { flexDirection: 'row', gap: 8 },
  spotlightPlayBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: RADII.control,
    height: 40,
  },
  spotlightPlayText: { fontFamily: MONO_FONT, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  spotlightSecBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.control,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightSecText: { fontFamily: MONO_FONT, fontSize: 11.5, fontWeight: '700' },
  sectionBlock: { gap: 10 },
  genreCarousel: { gap: 8, paddingVertical: 2 },
  genreCard: {
    width: 152,
    borderWidth: 1,
    borderRadius: RADII.tile,
    paddingHorizontal: 11,
    paddingBottom: 11,
    paddingTop: 13,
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
  genreTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  genreIndexCode: { fontFamily: MONO_FONT, fontSize: 11, fontWeight: '800' },
  genreCountText: { fontFamily: MONO_FONT, fontSize: 9.5, fontWeight: '700' },
  genreTitle: { fontSize: 14.5, fontWeight: '800' },
  genreSub: { fontSize: 11, lineHeight: 15 },
  recentEmptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 13,
  },
  recentEmpty: { flex: 1, fontSize: 12.5 },
  recentCarousel: { gap: 8 },
  recentStripTile: {
    width: 214,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADII.tile,
    borderWidth: 1,
    padding: 7,
    gap: 9,
  },
  recentTileArt: {
    width: 42,
    height: 42,
    borderRadius: RADII.xs,
  },
  recentTileArtFallback: {
    width: 42,
    height: 42,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentTileMeta: { flex: 1, gap: 2 },
  recentTileTitle: { fontSize: 12.5, fontWeight: '700' },
  recentTileSub: { fontSize: 11 },
  featuredHeader: { gap: 3 },
  locationSub: { fontFamily: MONO_FONT, fontSize: 10.5 },
  loadMoreBtn: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingVertical: 11,
    alignItems: 'center',
  },
  loadMoreText: { fontFamily: MONO_FONT, fontWeight: '800', fontSize: 11.5, letterSpacing: 0.5 },
  authorsSection: { marginTop: 22, gap: 12, marginBottom: 10 },
  authorsCarousel: { gap: 10 },
  authorCard: { width: 96, gap: 5 },
  authorRing: {
    padding: 2,
    borderRadius: RADII.tile,
    borderWidth: 1,
  },
  authorAvatar: { width: 90, height: 90, borderRadius: RADII.xs },
  authorAvatarFallback: {
    width: 90,
    height: 90,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorInitials: { fontSize: 24, fontWeight: '800' },
  authorName: { fontSize: 12.5, fontWeight: '700' },
  authorRole: { fontSize: 10.5 },
  emptyText: { textAlign: 'center', marginTop: 28, fontSize: 13.5 },
});
