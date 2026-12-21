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
  JewelButton,
  SectionRule,
} from '../../components/PureGlassUI';
import { PlaylistThumbnail } from '../../components/PlaylistThumbnail';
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
import { MONO_FONT, RADII, SPACING } from '../../theme/colors';
import { formatDurationMs } from '../../utils/formatDuration';
import { evaluateGenrePurity } from '../../utils/trackIntelligence';

const HOME_INITIAL_CHUNK = 12;
const HOME_PAGE_CHUNK = 24;
const HOME_FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'genre-love', label: 'Love' },
  { id: 'genre-vibe', label: 'Vibe' },
  { id: 'genre-sad', label: 'Sad' },
  { id: 'genre-party', label: 'Party' },
  { id: 'genre-chill', label: 'Lo-Fi' },
  { id: 'GENRES', label: 'Genres' },
  { id: 'CHARTS', label: 'Top Charts' },
  { id: 'RECENT', label: 'Recent' },
  { id: 'ARTISTS', label: 'Artists' },
];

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
  const [visibleCount, setVisibleCount] = useState(HOME_INITIAL_CHUNK);
  const [activeFilter, setActiveFilter] = useState('ALL');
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
        setVisibleCount(HOME_INITIAL_CHUNK);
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

  const isGenreChip = activeFilter.startsWith('genre-');

  const genreDisplayList = useMemo(
    () =>
      genrePlaylists
        .filter((genre) => !isGenreChip || genre.id === activeFilter)
        .map((genre) => {
          if (Array.isArray(genre.tracks) && genre.tracks.length > 0) {
            return genre;
          }
          const pureTopMatches = topTracks
            .filter((t) => evaluateGenrePurity(t, genre).allowed)
            .slice(0, 4);
          return {
            ...genre,
            fallbackTracks: pureTopMatches,
          };
        }),
    [genrePlaylists, topTracks, isGenreChip, activeFilter]
  );

  const chartPool = useMemo(() => {
    if (!isGenreChip) return topTracks;
    const selectedGenre = genrePlaylists.find((g) => g.id === activeFilter);
    if (!selectedGenre) return topTracks;
    if (Array.isArray(selectedGenre.tracks) && selectedGenre.tracks.length > 0) {
      return selectedGenre.tracks;
    }
    return topTracks.filter((t) => evaluateGenrePurity(t, selectedGenre).allowed);
  }, [isGenreChip, genrePlaylists, activeFilter, topTracks]);

  const visibleTracks = useMemo(
    () =>
      activeFilter === 'ALL' || activeFilter === 'CHARTS' || isGenreChip
        ? chartPool.slice(0, visibleCount)
        : [],
    [activeFilter, isGenreChip, chartPool, visibleCount]
  );

  const spotlightTrack = topTracks[0] || null;
  const hasMore =
    (activeFilter === 'ALL' || activeFilter === 'CHARTS' || isGenreChip) &&
    visibleCount < chartPool.length;

  const handleLoadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(chartPool.length, prev + HOME_PAGE_CHUNK));
  }, [chartPool.length]);

  const handlePlayRow = useCallback(
    (track) => {
      const selectedGenre = isGenreChip
        ? genrePlaylists.find((g) => g.id === activeFilter)
        : null;
      playTrack(
        track,
        chartPool,
        selectedGenre
          ? {
              source: 'genre-mix',
              genreContext: {
                id: selectedGenre.id,
                title: selectedGenre.title,
                queryKeywords: selectedGenre.queryKeywords,
                positiveRe: selectedGenre.positiveRe,
                excludeRe: selectedGenre.excludeRe,
                preferredMoods: selectedGenre.preferredMoods,
                forbiddenMoods: selectedGenre.forbiddenMoods,
                language: langProfile.primaryLanguage,
                allowedLanguages: langProfile.allowedLanguages,
              },
            }
          : {}
      );
    },
    [playTrack, chartPool, isGenreChip, genrePlaylists, activeFilter, langProfile]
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

  const showSpotlight = activeFilter === 'ALL' && Boolean(spotlightTrack);
  const showGenres = activeFilter === 'ALL' || activeFilter === 'GENRES' || isGenreChip;
  const showRecent = activeFilter === 'ALL' || activeFilter === 'RECENT';
  const showCharts = activeFilter === 'ALL' || activeFilter === 'CHARTS' || isGenreChip;
  const showArtists = activeFilter === 'ALL' || activeFilter === 'ARTISTS';

  const renderHomeHeader = useMemo(
    () => (
      <View style={styles.sectionsWrap}>
        <View style={styles.compactControlRow}>
          <GlassPressable
            style={[
              styles.locationPillBtn,
              { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
            ]}
            onPress={() => setPickerVisible(true)}
          >
            <Ionicons name="location-sharp" size={12} color={colors.primaryGlow} />
            <Text style={[styles.locationPillText, { color: colors.text }]} numberOfLines={1}>
              {location.state} • {langProfile.displayLanguage}
            </Text>
            <Ionicons name="chevron-down" size={12} color={colors.textMuted} />
          </GlassPressable>

          <GlassPressable
            style={[
              styles.searchLaunchBar,
              { flex: 1, backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
            ]}
            onPress={() => navigation.navigate('Search')}
          >
            <Ionicons name="search" size={15} color={colors.primaryGlow} />
            <Text style={[styles.searchLaunchText, { color: colors.textMuted }]} numberOfLines={1}>
              Search...
            </Text>
          </GlassPressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterChipsRow}
        >
          {HOME_FILTERS.map((f) => {
            const active = activeFilter === f.id;
            return (
              <JewelButton
                key={f.id}
                active={active}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.primaryMuted : colors.glassFill,
                    borderColor: active ? colors.borderActive : colors.glassBorder,
                  },
                ]}
                onPress={() => setActiveFilter(f.id)}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? colors.text : colors.textMuted },
                    active && { fontWeight: '800' },
                  ]}
                >
                  {f.label}
                </Text>
              </JewelButton>
            );
          })}
        </ScrollView>

        {showSpotlight && (
          <GlassSurface
            elevated
            chamferAccent
            leftAccentColor={colors.primary}
            style={styles.spotlightCard}
          >
            <View style={[styles.spotlightWaveRibbon, { borderBottomColor: colors.glassBorderSubtle }]}>
              <View style={styles.spotlightBarsRow}>
                {[9, 15, 21, 13, 24, 18, 12, 22, 16, 11, 19, 14, 10, 17].map((h, idx) => (
                  <View
                    key={`sw-${idx}`}
                    style={{
                      width: 2.5,
                      height: h,
                      borderRadius: 1.5,
                      backgroundColor: idx % 2 === 0 ? colors.primary : colors.primaryGlow,
                      opacity: 0.72,
                    }}
                  />
                ))}
              </View>
              <Text style={[styles.spotlightOverline, { color: colors.primary }]} numberOfLines={1}>
                TOP TRENDING • {location.state.toUpperCase()} MIX
              </Text>
            </View>

            <View style={styles.spotlightRow}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.spotlightTitle, { color: colors.text }]} numberOfLines={2}>
                  {spotlightTrack.title}
                </Text>
                <Text style={[styles.spotlightArtist, { color: colors.textMuted }]} numberOfLines={1}>
                  {spotlightTrack.artistName}
                </Text>
                <View style={styles.spotlightMetaRow}>
                  <Text style={[styles.spotlightMeta, { color: colors.textSubtle }]}>
                    {formatDurationMs(spotlightTrack.durationMs)} • {countryDisplay}
                  </Text>
                  {famousAuthors.length > 0 && (
                    <View style={styles.spotlightAvatarStack}>
                      {famousAuthors.slice(0, 3).map((auth, idx) => (
                        <View
                          key={`sp-av-${auth.name}`}
                          style={[
                            styles.spotlightAvatarWrap,
                            {
                              borderColor: colors.bg,
                              backgroundColor: colors.bgDeep,
                              marginLeft: idx === 0 ? 0 : -8,
                            },
                          ]}
                        >
                          {auth.imageUrl ? (
                            <Image source={{ uri: auth.imageUrl }} style={styles.spotlightMiniAv} />
                          ) : (
                            <Text style={[styles.spotlightMiniInit, { color: colors.primary }]}>
                              {getInitials(auth.name)}
                            </Text>
                          )}
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </View>

              <View style={[styles.spotlightArtFrame, { borderColor: colors.borderActive }]}>
                {spotlightTrack.albumArtUrl ? (
                  <Image source={{ uri: spotlightTrack.albumArtUrl }} style={styles.spotlightArt} />
                ) : (
                  <View style={[styles.spotlightArtFallback, { backgroundColor: colors.bgDeep }]}>
                    <Ionicons name="musical-notes" size={26} color={colors.primary} />
                  </View>
                )}
              </View>
            </View>

            <View style={styles.spotlightActions}>
              <JewelButton
                active
                glowColor={colors.primary}
                style={[styles.spotlightPlayBtn, { backgroundColor: colors.ctaBg, borderColor: colors.borderActive }]}
                onPress={() => playTrack(spotlightTrack, topTracks)}
              >
                <Ionicons name="play" size={13} color={colors.ctaText} />
                <Text style={[styles.spotlightPlayText, { color: colors.ctaText }]}>
                  PLAY CHARTS
                </Text>
              </JewelButton>
              <JewelButton
                style={[
                  styles.spotlightSecBtn,
                  { backgroundColor: colors.bgDeep, borderColor: colors.glassBorder },
                ]}
                onPress={jumpToAuthors}
              >
                <Text style={[styles.spotlightSecText, { color: colors.text }]}>ARTISTS</Text>
              </JewelButton>
            </View>
          </GlassSurface>
        )}

        {showRecent && (
          <View style={styles.sectionBlock}>
            <SectionRule
              code="01"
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
                        styles.recentSquareCard,
                        {
                          backgroundColor: active ? colors.glassFillElevated : colors.glassFill,
                          borderColor: active ? colors.borderActive : colors.glassBorder,
                        },
                      ]}
                      onPress={() => playTrack(item, recentTracks)}
                    >
                      <View style={styles.recentCoverWrap}>
                        {item.albumArtUrl ? (
                          <Image source={{ uri: item.albumArtUrl }} style={styles.recentSquareArt} />
                        ) : (
                          <View style={[styles.recentSquareArtFallback, { backgroundColor: colors.bgDeep }]}>
                            <Ionicons name="musical-notes" size={22} color={colors.textMuted} />
                          </View>
                        )}
                        <View
                          style={[
                            styles.recentPlayOverlay,
                            { backgroundColor: active ? colors.primaryGlow : colors.ctaBg },
                          ]}
                        >
                          <Ionicons
                            name={active ? 'pause' : 'play'}
                            size={12}
                            color={colors.ctaText}
                          />
                        </View>
                      </View>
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
                    </GlassPressable>
                  );
                })}
              </ScrollView>
            )}
          </View>
        )}

        {showGenres && genreDisplayList.length > 0 && (
          <View style={styles.sectionBlock}>
            <SectionRule
              code="02"
              title={`${langProfile.displayLanguage} Genre Mixes`}
              rightText="50–100"
              rightColor={colors.primaryGlow}
            />

            <View style={styles.genreGrid2Col}>
              {genreDisplayList.map((genre) => (
                <GlassPressable
                  key={genre.id}
                  style={[
                    styles.genreGridCard,
                    { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
                  ]}
                  onPress={() =>
                    navigation.navigate('GenrePlaylist', {
                      genre: { ...genre, location },
                    })
                  }
                >
                  <PlaylistThumbnail
                    tracks={genre.tracks?.length ? genre.tracks : genre.fallbackTracks}
                    coverUrls={genre.coverUrls}
                    size={44}
                    accentColor={genre.accent}
                    iconName={genre.icon || 'musical-notes'}
                  />
                  <View style={styles.genreGridMeta}>
                    <Text style={[styles.genreTitle, { color: colors.text }]} numberOfLines={1}>
                      {genre.title}
                    </Text>
                    <Text style={[styles.genreCountText, { color: colors.textMuted }]} numberOfLines={1}>
                      {genre.trackCount} songs
                    </Text>
                  </View>
                </GlassPressable>
              ))}
            </View>
          </View>
        )}

        {showCharts && (
          <View style={styles.featuredHeader}>
            <SectionRule
              code="03"
              title={`Top Hits • ${location.state}`}
              rightText={`${chartPool.length} SONGS`}
              rightColor={colors.primaryGlow}
            />
            <Text style={[styles.locationSub, { color: colors.textMuted }]}>
              {langProfile.displayLanguage} • {countryDisplay} • Pull to refresh
            </Text>
          </View>
        )}
      </View>
    ),
    [
      activeFilter,
      isGenreChip,
      showSpotlight,
      showGenres,
      showRecent,
      showCharts,
      spotlightTrack,
      famousAuthors,
      genreDisplayList,
      recentTracks,
      currentTrack?.id,
      location,
      langProfile.displayLanguage,
      countryDisplay,
      chartPool,
      topTracks,
      playTrack,
      jumpToAuthors,
      navigation,
      setPickerVisible,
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
              Load More ({chartPool.length - visibleCount} remaining)
            </Text>
          </GlassPressable>
        )}

        {showArtists && (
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
        )}
      </View>
    ),
    [
      hasMore,
      showArtists,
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
            <Text style={[styles.greeting, { color: colors.text }]}>AirBeats</Text>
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
            <View style={[styles.themeDot, { backgroundColor: activePreset.swatch || colors.primary }]} />
          </GlassPressable>
          <GlassPressable
            style={[
              styles.profileAvatarBtn,
              { backgroundColor: colors.primaryMuted, borderColor: colors.borderActive },
            ]}
            onPress={() => navigation.navigate('Settings')}
            accessibilityLabel="Open Settings"
          >
            <Ionicons name="person" size={15} color={colors.primaryGlow} />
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
            { paddingBottom: currentTrack ? 176 : 104 },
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
            showCharts ? (
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                Pull down or pick another state/country to refresh songs.
              </Text>
            ) : null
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
    paddingHorizontal: SPACING.screenX,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  greeting: { fontSize: 21, fontWeight: '900', letterSpacing: -0.4 },
  subBrand: { fontFamily: MONO_FONT, fontSize: 10, marginTop: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  adminReturnBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderRadius: RADII.control,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  adminReturnText: { fontFamily: MONO_FONT, fontSize: 10, fontWeight: '800' },
  themeBtn: {
    width: 32,
    height: 32,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeDot: { width: 13, height: 13, borderRadius: RADII.xs },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 9,
    height: 32,
    borderRadius: RADII.control,
    maxWidth: 148,
  },
  locationBtnText: { fontSize: 11.5, fontWeight: '700', flexShrink: 1 },
  profileAvatarBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  locationPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 9,
    height: 38,
    maxWidth: 162,
  },
  locationPillText: { fontSize: 11, fontWeight: '700', flexShrink: 1 },
  netStatusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: SPACING.screenX,
    marginTop: 8,
    marginBottom: 2,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.control,
    borderWidth: 1,
  },
  netStatusText: { flex: 1, fontSize: 11, fontWeight: '600' },
  loaderWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingHorizontal: SPACING.screenX, paddingTop: 12 },
  sectionsWrap: { gap: SPACING.sectionGap, marginBottom: 10 },
  searchLaunchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 11,
    height: 38,
  },
  searchLaunchText: { flex: 1, fontSize: 13, fontWeight: '500' },
  filterChipsRow: { gap: 6, paddingVertical: 1 },
  filterChip: {
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  filterChipText: { fontSize: 11.5, fontWeight: '700' },
  spotlightCard: { paddingVertical: 12, paddingRight: 13, paddingLeft: 15, gap: 10 },
  spotlightWaveRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 7,
    borderBottomWidth: 1,
    gap: 8,
  },
  spotlightBarsRow: { flexDirection: 'row', alignItems: 'center', gap: 2.5 },
  spotlightRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  spotlightMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
    gap: 6,
  },
  spotlightAvatarStack: { flexDirection: 'row', alignItems: 'center' },
  spotlightAvatarWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightMiniAv: { width: 24, height: 24 },
  spotlightMiniInit: { fontSize: 9.5, fontWeight: '800' },
  spotlightArtFrame: { width: 82, height: 82, borderRadius: 10, borderWidth: 1, overflow: 'hidden' },
  spotlightArt: { width: 82, height: 82 },
  spotlightArtFallback: {
    width: 82,
    height: 82,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightOverline: { fontFamily: MONO_FONT, fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6 },
  spotlightTitle: { fontSize: 16.5, fontWeight: '800', letterSpacing: -0.3 },
  spotlightArtist: { fontSize: 12.5, fontWeight: '600' },
  spotlightMeta: { fontFamily: MONO_FONT, fontSize: 10 },
  spotlightActions: { flexDirection: 'row', gap: 8 },
  spotlightPlayBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: RADII.control,
    borderWidth: 1,
    height: 38,
  },
  spotlightPlayText: { fontFamily: MONO_FONT, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.5 },
  spotlightSecBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.control,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightSecText: { fontFamily: MONO_FONT, fontSize: 11, fontWeight: '700' },
  sectionBlock: { gap: 10 },
  recentEmptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 13,
  },
  recentEmpty: { flex: 1, fontSize: 12.5 },
  recentCarousel: { gap: 8 },
  recentSquareCard: {
    width: 118,
    borderRadius: RADII.tile,
    borderWidth: 1,
    padding: 6,
    gap: 4,
  },
  recentCoverWrap: {
    position: 'relative',
    width: 104,
    height: 104,
    borderRadius: RADII.xs,
    overflow: 'hidden',
    marginBottom: 2,
  },
  recentSquareArt: { width: 104, height: 104 },
  recentSquareArtFallback: {
    width: 104,
    height: 104,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentPlayOverlay: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentTileTitle: { fontSize: 12, fontWeight: '700' },
  recentTileSub: { fontSize: 10.5 },
  genreGrid2Col: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  genreGridCard: {
    width: '48.7%',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.tile,
    padding: 8,
    gap: 9,
  },
  genreGridMeta: {
    flex: 1,
    gap: 2,
  },
  genreTitle: { fontSize: 12.5, fontWeight: '800' },
  genreCountText: { fontSize: 10.5, fontWeight: '600' },
  featuredHeader: { gap: 3 },
  locationSub: { fontFamily: MONO_FONT, fontSize: 10 },
  loadMoreBtn: {
    marginTop: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingVertical: 11,
    alignItems: 'center',
  },
  loadMoreText: { fontFamily: MONO_FONT, fontWeight: '800', fontSize: 11, letterSpacing: 0.5 },
  authorsSection: { marginTop: 18, gap: 10, marginBottom: 10 },
  authorsCarousel: { gap: 10 },
  authorCard: { width: 92, gap: 4 },
  authorRing: {
    padding: 2,
    borderRadius: RADII.tile,
    borderWidth: 1,
  },
  authorAvatar: { width: 86, height: 86, borderRadius: RADII.xs },
  authorAvatarFallback: {
    width: 86,
    height: 86,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorInitials: { fontSize: 22, fontWeight: '800' },
  authorName: { fontSize: 12, fontWeight: '700' },
  authorRole: { fontSize: 10 },
  emptyText: { textAlign: 'center', marginTop: 24, fontSize: 13 },
});
