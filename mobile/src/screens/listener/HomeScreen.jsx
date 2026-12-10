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
import { TrackRow } from '../../components/TrackRow';
import { useAuth } from '../../context/AuthContext';
import { useLibrary } from '../../context/LibraryContext';
import { useLocation } from '../../context/LocationContext';
import { usePlayer } from '../../context/PlayerContext';
import {
  getAuthorsForLocation,
  loadFamousAuthorsWithPortraits,
} from '../../services/famousAuthorsCatalog';
import { getCountryDisplayName } from '../../services/locationStore';
import { COLORS, RADII } from '../../theme/colors';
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
  const { location, setPickerVisible } = useLocation();
  const { isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { currentTrack, recentTracks, playTrack } = usePlayer();
  const countryDisplay = getCountryDisplayName(location.countryName || location.countryCode);

  const flatListRef = useRef(null);
  const [topTracks, setTopTracks] = useState([]);
  const [visibleCount, setVisibleCount] = useState(HOME_PAGE_CHUNK);
  const [famousAuthors, setFamousAuthors] = useState(() => getAuthorsForLocation(location));
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(
    async ({ forceRefresh = false } = {}) => {
      setFamousAuthors(getAuthorsForLocation(location));

      loadFamousAuthorsWithPortraits(location)
        .then((withPhotos) => setFamousAuthors(withPhotos))
        .catch(() => {});

      try {
        const locationHits = await musicApi.getFeatured(300, location, { forceRefresh });
        setTopTracks(locationHits);
        setVisibleCount(HOME_PAGE_CHUNK);
      } catch {
        Alert.alert('Notice', 'Unable to load tracks right now.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [location]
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
          <View style={styles.spotlightCard}>
            <View style={styles.spotlightRow}>
              {spotlightTrack.albumArtUrl ? (
                <Image source={{ uri: spotlightTrack.albumArtUrl }} style={styles.spotlightArt} />
              ) : (
                <View style={styles.spotlightArtFallback}>
                  <Ionicons name="musical-notes" size={30} color={COLORS.primaryGlow} />
                </View>
              )}

              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.spotlightOverline}>
                  #1 IN {String(location.state || 'REGION').toUpperCase()}
                </Text>
                <Text style={styles.spotlightTitle} numberOfLines={2}>
                  {spotlightTrack.title}
                </Text>
                <Text style={styles.spotlightArtist} numberOfLines={1}>
                  {spotlightTrack.artistName}
                </Text>
                <Text style={styles.spotlightMeta}>
                  {formatDurationMs(spotlightTrack.durationMs)} • {countryDisplay}
                </Text>
              </View>
            </View>

            <View style={styles.spotlightActions}>
              <TouchableOpacity
                style={styles.spotlightPlayBtn}
                onPress={() => playTrack(spotlightTrack, topTracks)}
              >
                <Ionicons name="play" size={16} color={COLORS.ctaText} />
                <Text style={styles.spotlightPlayText}>Play Top Charts</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.spotlightSecBtn} onPress={jumpToAuthors}>
                <Text style={styles.spotlightSecText}>Artists</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recently Played</Text>
            {recentTracks.length > 0 && (
              <Text style={styles.sectionMeta}>{recentTracks.length}/10</Text>
            )}
          </View>

          {recentTracks.length === 0 ? (
            <Text style={styles.recentEmpty}>
              Songs you listen to will appear here for one-tap replay.
            </Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.recentCarousel}
            >
              {recentTracks.map((item, idx) => {
                const active = currentTrack?.id === item.id;
                return (
                  <TouchableOpacity
                    key={`${item.id}-${idx}`}
                    style={styles.recentTile}
                    onPress={() => playTrack(item, recentTracks)}
                    activeOpacity={0.8}
                  >
                    {item.albumArtUrl ? (
                      <Image source={{ uri: item.albumArtUrl }} style={styles.recentTileArt} />
                    ) : (
                      <View style={styles.recentTileArtFallback}>
                        <Ionicons name="musical-notes" size={24} color={COLORS.textMuted} />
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
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>

        <View style={styles.featuredHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Top Hits in {location.state}</Text>
            <Text style={styles.locationSub}>
              {countryDisplay} • {topTracks.length} songs • Pull to refresh
            </Text>
          </View>
        </View>
      </View>
    ),
    [
      spotlightTrack,
      recentTracks,
      currentTrack?.id,
      location.state,
      countryDisplay,
      topTracks,
      playTrack,
      jumpToAuthors,
    ]
  );

  const renderAuthorsFooter = useMemo(
    () => (
      <View>
        {hasMore && (
          <TouchableOpacity style={styles.loadMoreBtn} onPress={handleLoadMore}>
            <Text style={styles.loadMoreText}>
              Load More ({topTracks.length - visibleCount} remaining)
            </Text>
          </TouchableOpacity>
        )}

        <View style={styles.authorsSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Popular Artists in {location.state}</Text>
            <Text style={styles.sectionMeta}>{countryDisplay}</Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.authorsCarousel}
          >
            {famousAuthors.map((author) => (
              <TouchableOpacity
                key={author.name}
                style={styles.authorCard}
                onPress={() =>
                  navigation.navigate('AuthorProfile', {
                    author: { ...author, location },
                  })
                }
                activeOpacity={0.8}
              >
                <AuthorAvatar imageUrl={author.imageUrl} name={author.name} />
                <Text style={styles.authorName} numberOfLines={1}>
                  {author.name}
                </Text>
                <Text style={styles.authorRole} numberOfLines={1}>
                  {author.role}
                </Text>
              </TouchableOpacity>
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
      countryDisplay,
      famousAuthors,
      navigation,
    ]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.brandLeft}>
          <AirBeatsLogo size={34} />
          <Text style={styles.greeting}>Discover</Text>
        </View>

        <View style={styles.headerRight}>
          {isAdmin && (
            <TouchableOpacity
              style={styles.adminReturnBtn}
              onPress={() => setAdminPreviewListenerMode(false)}
            >
              <Text style={styles.adminReturnText}>Admin</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.locationBtn}
            onPress={() => setPickerVisible(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="location-sharp" size={13} color={COLORS.primaryGlow} />
            <Text style={styles.locationBtnText} numberOfLines={1}>
              {location.state}, {countryDisplay}
            </Text>
            <Ionicons name="chevron-down" size={13} color={COLORS.textMuted} />
          </TouchableOpacity>
        </View>
      </View>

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
          contentContainerStyle={styles.listContent}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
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
              Pull down or pick another location to refresh {location.state} charts.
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
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 10,
  },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  greeting: {
    color: COLORS.text,
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  adminReturnBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  adminReturnText: { color: COLORS.adminAccent, fontSize: 12, fontWeight: '700' },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    maxWidth: 200,
  },
  locationBtnText: {
    color: COLORS.text,
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  loaderWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingHorizontal: 16, paddingBottom: 30 },
  sectionsWrap: { gap: 24, marginBottom: 12 },
  spotlightCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: 16,
    gap: 14,
  },
  spotlightRow: { flexDirection: 'row', alignItems: 'center', gap: 15 },
  spotlightArt: {
    width: 88,
    height: 88,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.surfaceElevated,
  },
  spotlightArtFallback: {
    width: 88,
    height: 88,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightOverline: {
    color: COLORS.primaryGlow,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  spotlightTitle: {
    color: COLORS.text,
    fontSize: 18.5,
    fontWeight: '800',
    letterSpacing: -0.35,
  },
  spotlightArtist: { color: COLORS.textMuted, fontSize: 14, fontWeight: '600' },
  spotlightMeta: { color: COLORS.textSubtle, fontSize: 12 },
  spotlightActions: { flexDirection: 'row', gap: 10 },
  spotlightPlayBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.pill,
    height: 42,
  },
  spotlightPlayText: { color: COLORS.ctaText, fontSize: 13.5, fontWeight: '700' },
  spotlightSecBtn: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.pill,
    paddingHorizontal: 18,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightSecText: { color: COLORS.text, fontSize: 13.5, fontWeight: '600' },
  sectionBlock: { gap: 12 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  sectionMeta: { color: COLORS.textSubtle, fontSize: 12.5, fontWeight: '600' },
  recentEmpty: { color: COLORS.textMuted, fontSize: 13.5, paddingHorizontal: 4 },
  recentCarousel: { gap: 14, paddingHorizontal: 4 },
  recentTile: { width: 126 },
  recentTileArt: {
    width: 126,
    height: 126,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.surface,
    marginBottom: 8,
  },
  recentTileArtFallback: {
    width: 126,
    height: 126,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  recentTileTitle: { color: COLORS.text, fontSize: 13.5, fontWeight: '600' },
  recentTileSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  featuredHeader: { paddingHorizontal: 4, gap: 2 },
  locationSub: { color: COLORS.textMuted, fontSize: 12.5 },
  loadMoreBtn: {
    marginTop: 14,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.pill,
    paddingVertical: 13,
    alignItems: 'center',
  },
  loadMoreText: { color: COLORS.text, fontWeight: '600', fontSize: 13.5 },
  authorsSection: { marginTop: 28, gap: 14, marginBottom: 10 },
  authorsCarousel: { gap: 14, paddingHorizontal: 4 },
  authorCard: {
    width: 130,
    alignItems: 'center',
    gap: 6,
  },
  authorAvatar: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: COLORS.surface,
  },
  authorAvatarFallback: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorInitials: { color: COLORS.primaryGlow, fontSize: 28, fontWeight: '800' },
  authorName: { color: COLORS.text, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  authorRole: { color: COLORS.textMuted, fontSize: 12, textAlign: 'center' },
  emptyText: {
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 30,
    fontSize: 13.5,
  },
});
