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
import {
  getAuthorsForLocation,
  loadFamousAuthorsWithPortraits,
} from '../../services/famousAuthorsCatalog';
import { genrePlaylistsService } from '../../services/genrePlaylistsService';
import { getCountryDisplayName } from '../../services/locationStore';
import { COLORS, MONO_FONT, RADII } from '../../theme/colors';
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

function AuthorAvatar({ imageUrl, name }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imageUrl]);

  if (imageUrl && !failed) {
    return (
      <Image
        source={{ uri: imageUrl }}
        style={styles.authorAvatar}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <View style={styles.authorAvatarFallback}>
      <Text style={styles.authorInitials}>{getInitials(name)}</Text>
    </View>
  );
}

export function HomeScreen({ navigation }) {
  const { isAdmin, setAdminPreviewListenerMode } = useAuth();
  const { isOffline, isSlowConnection, downstreamKbps } = useDownloads();
  const { location, setPickerVisible } = useLocation();
  const { isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { currentTrack, recentTracks, playTrack } = usePlayer();
  const countryDisplay = getCountryDisplayName(location.countryName || location.countryCode);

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
          <AcrylicCard elevated accentColor={COLORS.primary} style={styles.spotlightCard}>
            <View style={styles.spotlightRow}>
              <View style={styles.spotlightArtFrame}>
                {spotlightTrack.albumArtUrl ? (
                  <Image source={{ uri: spotlightTrack.albumArtUrl }} style={styles.spotlightArt} />
                ) : (
                  <View style={styles.spotlightArtFallback}>
                    <Ionicons name="musical-notes" size={28} color={COLORS.primaryGlow} />
                  </View>
                )}
              </View>

              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.spotlightOverline}>
                  CH-01 // TOP IN {String(location.state || 'REGION').toUpperCase()}
                </Text>
                <Text style={styles.spotlightTitle} numberOfLines={2}>
                  {spotlightTrack.title}
                </Text>
                <Text style={styles.spotlightArtist} numberOfLines={1}>
                  {spotlightTrack.artistName}
                </Text>
                <Text style={styles.spotlightMeta}>
                  {formatDurationMs(spotlightTrack.durationMs)} • {spotlightTrack.audioQualityKbps || 320} KBPS • {countryDisplay.toUpperCase()}
                </Text>
              </View>
            </View>

            <View style={styles.spotlightActions}>
              <FluidPressable
                style={styles.spotlightPlayBtn}
                onPress={() => playTrack(spotlightTrack, topTracks)}
              >
                <Ionicons name="play" size={14} color={COLORS.ctaText} />
                <Text style={styles.spotlightPlayText}>PLAY CHARTS</Text>
              </FluidPressable>
              <FluidPressable style={styles.spotlightSecBtn} onPress={jumpToAuthors}>
                <Text style={styles.spotlightSecText}>ARTISTS</Text>
              </FluidPressable>
            </View>
          </AcrylicCard>
        )}

        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>GENRE DECKS • {String(location.state || '').toUpperCase()}</Text>
            <Text style={styles.sectionMeta}>50-100 TRK</Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.genreCarousel}
          >
            {genrePlaylists.map((genre) => (
              <FluidPressable
                key={genre.id}
                style={styles.genreCard}
                onPress={() =>
                  navigation.navigate('GenrePlaylist', {
                    genre: { ...genre, location },
                  })
                }
              >
                <View style={[styles.genreTopLed, { backgroundColor: genre.accent }]} />
                <View style={styles.genreTopRow}>
                  <Text style={[styles.genreTagMono, { color: genre.accent }]}>
                    {genre.tag}
                  </Text>
                  <Text style={styles.genreCountMono}>{genre.trackCount} TRK</Text>
                </View>
                <Text style={styles.genreTitle} numberOfLines={1}>
                  {genre.title}
                </Text>
                <Text style={styles.genreSub} numberOfLines={2}>
                  {genre.subtitle}
                </Text>
              </FluidPressable>
            ))}
          </ScrollView>
        </View>

        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>RECENT HISTORY</Text>
            {recentTracks.length > 0 && (
              <Text style={styles.sectionMeta}>{recentTracks.length}/10</Text>
            )}
          </View>

          {recentTracks.length === 0 ? (
            <AcrylicCard style={styles.recentEmptyCard}>
              <Ionicons name="disc-outline" size={15} color={COLORS.primaryGlow} />
              <Text style={styles.recentEmpty}>
                Tracks played will log here for instant replay.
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
                    style={[styles.recentTile, active && styles.recentTileActive]}
                    onPress={() => playTrack(item, recentTracks)}
                  >
                    {item.albumArtUrl ? (
                      <Image source={{ uri: item.albumArtUrl }} style={styles.recentTileArt} />
                    ) : (
                      <View style={styles.recentTileArtFallback}>
                        <Ionicons name="musical-notes" size={22} color={COLORS.textMuted} />
                      </View>
                    )}
                    <Text
                      style={[styles.recentTileTitle, active && { color: COLORS.primaryGlow }]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    <Text style={styles.recentTileSub} numberOfLines={1}>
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
            <Text style={styles.sectionTitle}>TOP HITS • {String(location.state || '').toUpperCase()}</Text>
            <Text style={styles.sectionMeta}>{topTracks.length} TRACKS</Text>
          </View>
          <Text style={styles.locationSub}>
            {countryDisplay} • Pull down to force chart sync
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
      countryDisplay,
      topTracks,
      playTrack,
      jumpToAuthors,
      navigation,
    ]
  );

  const renderAuthorsFooter = useMemo(
    () => (
      <View>
        {hasMore && (
          <FluidPressable style={styles.loadMoreBtn} onPress={handleLoadMore}>
            <Text style={styles.loadMoreText}>
              LOAD MORE ({topTracks.length - visibleCount} REMAINING)
            </Text>
          </FluidPressable>
        )}

        <View style={styles.authorsSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>REGIONAL ARTISTS</Text>
            <Text style={styles.sectionMeta}>{String(location.state || '').toUpperCase()}</Text>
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
                <View style={styles.authorFrame}>
                  <AuthorAvatar imageUrl={author.imageUrl} name={author.name} />
                </View>
                <Text style={styles.authorName} numberOfLines={1}>
                  {author.name}
                </Text>
                <Text style={styles.authorRole} numberOfLines={1}>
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
    ]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <LivingAmbientBackdrop variant="blue" />
      <View style={styles.header}>
        <View style={styles.brandLeft}>
          <AirBeatsLogo size={32} />
          <View>
            <Text style={styles.eyebrow}>MONOLITH // AUDIO DECK</Text>
            <Text style={styles.greeting}>DISCOVER</Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          {isAdmin && (
            <TouchableOpacity
              style={styles.adminReturnBtn}
              onPress={() => setAdminPreviewListenerMode(false)}
            >
              <Text style={styles.adminReturnText}>ADMIN</Text>
            </TouchableOpacity>
          )}
          <FluidPressable
            style={styles.locationBtn}
            onPress={() => setPickerVisible(true)}
          >
            <Ionicons name="location-sharp" size={12} color={COLORS.primary} />
            <Text style={styles.locationBtnText} numberOfLines={1}>
              {location.state}, {countryDisplay}
            </Text>
            <Ionicons name="chevron-down" size={12} color={COLORS.textMuted} />
          </FluidPressable>
        </View>
      </View>

      {(isOffline || isSlowConnection) && (
        <View style={styles.netStatusStrip}>
          <Ionicons
            name={isOffline ? 'cloud-offline-outline' : 'speedometer-outline'}
            size={13}
            color={isOffline ? COLORS.gold : COLORS.primaryGlow}
          />
          <Text style={styles.netStatusText} numberOfLines={1}>
            {isOffline
              ? 'OFFLINE MODE • Cached Vault tracks remain playable'
              : `SLOW LINK (${downstreamKbps || '<400'} kbps) • Adaptive bandwidth guard active`}
          </Text>
        </View>
      )}

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.primary} />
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
            { paddingBottom: currentTrack ? 148 : 84 },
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
              tintColor={COLORS.primary}
            />
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              Pull down or change location to refresh charts.
            </Text>
          }
        />
      )}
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
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    gap: 8,
  },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eyebrow: {
    color: COLORS.primaryGlow,
    fontFamily: MONO_FONT,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  greeting: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  adminReturnBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderRadius: RADII.xs,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  adminReturnText: {
    color: COLORS.adminAccent,
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '800',
  },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.tile,
    maxWidth: 185,
  },
  locationBtnText: {
    color: COLORS.text,
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    flexShrink: 1,
  },
  netStatusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: 14,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  netStatusText: {
    flex: 1,
    color: COLORS.textMuted,
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '700',
  },
  loaderWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingHorizontal: 14, paddingTop: 12 },
  sectionsWrap: { gap: 18, marginBottom: 8 },
  spotlightCard: {
    padding: 14,
    gap: 12,
  },
  spotlightRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  spotlightArtFrame: {
    borderRadius: RADII.xs,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  spotlightArt: {
    width: 82,
    height: 82,
    backgroundColor: COLORS.surfaceElevated,
  },
  spotlightArtFallback: {
    width: 82,
    height: 82,
    backgroundColor: COLORS.bgDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightOverline: {
    color: COLORS.primaryGlow,
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  spotlightTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  spotlightArtist: { color: COLORS.textMuted, fontSize: 13.5, fontWeight: '600' },
  spotlightMeta: {
    color: COLORS.textSubtle,
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '700',
  },
  spotlightActions: { flexDirection: 'row', gap: 8 },
  spotlightPlayBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.tile,
    height: 40,
  },
  spotlightPlayText: {
    color: COLORS.ctaText,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  spotlightSecBtn: {
    backgroundColor: COLORS.bgDeep,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.tile,
    paddingHorizontal: 16,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightSecText: {
    color: COLORS.text,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '800',
  },
  sectionBlock: { gap: 9 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    paddingBottom: 5,
  },
  sectionTitle: {
    color: COLORS.text,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  sectionMeta: {
    color: COLORS.primaryGlow,
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '800',
  },
  genreCarousel: { gap: 10, paddingVertical: 2 },
  genreCard: {
    width: 156,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.tile,
    padding: 11,
    gap: 6,
    overflow: 'hidden',
  },
  genreTopLed: {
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
    marginTop: 2,
  },
  genreTagMono: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  genreCountMono: {
    color: COLORS.textSubtle,
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '700',
  },
  genreTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  genreSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 15,
  },
  recentEmptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
  },
  recentEmpty: { flex: 1, color: COLORS.textMuted, fontSize: 12.5 },
  recentCarousel: { gap: 10 },
  recentTile: {
    width: 124,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 7,
  },
  recentTileActive: {
    borderColor: COLORS.borderActive,
    backgroundColor: COLORS.surfaceElevated,
  },
  recentTileArt: {
    width: 108,
    height: 108,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.bgDeep,
    marginBottom: 7,
  },
  recentTileArtFallback: {
    width: 108,
    height: 108,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.bgDeep,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 7,
  },
  recentTileTitle: { color: COLORS.text, fontSize: 12.5, fontWeight: '700' },
  recentTileSub: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  featuredHeader: { gap: 3 },
  locationSub: { color: COLORS.textMuted, fontSize: 12 },
  loadMoreBtn: {
    marginTop: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.tile,
    paddingVertical: 12,
    alignItems: 'center',
  },
  loadMoreText: {
    color: COLORS.primaryGlow,
    fontFamily: MONO_FONT,
    fontWeight: '800',
    fontSize: 11.5,
  },
  authorsSection: { marginTop: 22, gap: 12, marginBottom: 10 },
  authorsCarousel: { gap: 12 },
  authorCard: {
    width: 112,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.tile,
    padding: 8,
    alignItems: 'center',
    gap: 5,
  },
  authorFrame: {
    borderRadius: RADII.xs,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    overflow: 'hidden',
  },
  authorAvatar: {
    width: 88,
    height: 88,
    backgroundColor: COLORS.surfaceElevated,
  },
  authorAvatarFallback: {
    width: 88,
    height: 88,
    backgroundColor: COLORS.bgDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorInitials: {
    color: COLORS.primaryGlow,
    fontFamily: MONO_FONT,
    fontSize: 24,
    fontWeight: '800',
  },
  authorName: { color: COLORS.text, fontSize: 12.5, fontWeight: '700', textAlign: 'center' },
  authorRole: { color: COLORS.textMuted, fontSize: 10.5, textAlign: 'center' },
  emptyText: {
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 28,
    fontSize: 13,
  },
});
