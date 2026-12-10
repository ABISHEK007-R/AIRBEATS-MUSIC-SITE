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
          <TouchableOpacity
            style={styles.spotlightCard}
            onPress={() => playTrack(spotlightTrack, topTracks)}
            activeOpacity={0.86}
          >
            <View style={styles.spotlightGlowCorner} />
            <View style={styles.spotlightTopRow}>
              <View style={styles.spotlightBadge}>
                <Ionicons name="flame" size={12} color="#FFFFFF" />
                <Text style={styles.spotlightBadgeText}>
                  #1 IN {String(location.state || 'REGION').toUpperCase()}
                </Text>
              </View>
              <Text style={styles.spotlightCountry}>{countryDisplay}</Text>
            </View>

            <View style={styles.spotlightBody}>
              {spotlightTrack.albumArtUrl ? (
                <Image source={{ uri: spotlightTrack.albumArtUrl }} style={styles.spotlightArt} />
              ) : (
                <View style={styles.spotlightArtFallback}>
                  <Ionicons name="musical-notes" size={30} color={COLORS.primary} />
                </View>
              )}

              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.spotlightTitle} numberOfLines={2}>
                  {spotlightTrack.title}
                </Text>
                <Text style={styles.spotlightArtist} numberOfLines={1}>
                  {spotlightTrack.artistName}
                </Text>
                <Text style={styles.spotlightMeta}>
                  {formatDurationMs(spotlightTrack.durationMs)} • {topTracks.length} regional tracks
                </Text>
              </View>
            </View>

            <View style={styles.spotlightActions}>
              <TouchableOpacity
                style={styles.spotlightPlayBtn}
                onPress={() => playTrack(spotlightTrack, topTracks)}
              >
                <Ionicons name="play" size={16} color="#FFFFFF" />
                <Text style={styles.spotlightPlayText}>Play Charts</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.spotlightAuthorsBtn} onPress={jumpToAuthors}>
                <Ionicons name="people-outline" size={15} color={COLORS.text} />
                <Text style={styles.spotlightAuthorsText}>Regional Icons</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        )}

        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <Ionicons name="time-outline" size={17} color={COLORS.primaryGlow} />
              <Text style={styles.sectionTitle}>Jump Back In</Text>
            </View>
            {recentTracks.length > 0 && (
              <Text style={styles.sectionMeta}>{recentTracks.length}/10 Played</Text>
            )}
          </View>

          {recentTracks.length === 0 ? (
            <View style={styles.recentEmptyCard}>
              <Ionicons name="disc-outline" size={20} color={COLORS.textSubtle} />
              <Text style={styles.recentEmpty}>
                Your latest 10 listened songs will lock into quick replay here.
              </Text>
            </View>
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
                    style={[styles.recentTile, active && styles.recentTileActive]}
                    onPress={() => playTrack(item, recentTracks)}
                    activeOpacity={0.82}
                  >
                    <View style={styles.recentArtWrap}>
                      {item.albumArtUrl ? (
                        <Image source={{ uri: item.albumArtUrl }} style={styles.recentTileArt} />
                      ) : (
                        <View style={styles.recentTileArtFallback}>
                          <Ionicons name="musical-notes" size={24} color={COLORS.textMuted} />
                        </View>
                      )}
                      {active && (
                        <View style={styles.recentActiveOverlay}>
                          <Ionicons name="volume-high" size={14} color="#FFFFFF" />
                        </View>
                      )}
                    </View>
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
            <Text style={styles.sectionTitle}>Top Hits • {location.state}</Text>
            <Text style={styles.locationSub}>
              {countryDisplay} • Full-length catalog • Pull to refresh
            </Text>
          </View>
          {topTracks.length > 0 && (
            <TouchableOpacity
              style={styles.playTopBtn}
              onPress={() => playTrack(topTracks[0], topTracks)}
            >
              <Ionicons name="play" size={13} color="#FFFFFF" />
              <Text style={styles.playTopText}>Play All</Text>
            </TouchableOpacity>
          )}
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
            <Ionicons name="chevron-down-circle-outline" size={17} color={COLORS.primaryGlow} />
            <Text style={styles.loadMoreText}>
              Show More Hits ({topTracks.length - visibleCount} left)
            </Text>
          </TouchableOpacity>
        )}

        <View style={styles.authorsSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Famous Authors • {location.state}</Text>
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
                activeOpacity={0.82}
              >
                <View style={styles.authorTop}>
                  <AuthorAvatar imageUrl={author.imageUrl} name={author.name} />
                  <View style={styles.authorArrowChip}>
                    <Ionicons name="arrow-forward" size={13} color={COLORS.textMuted} />
                  </View>
                </View>
                <Text style={styles.authorName} numberOfLines={1}>
                  {author.name}
                </Text>
                <Text style={styles.authorRole} numberOfLines={1}>
                  {author.role}
                </Text>
                <Text style={styles.authorBio} numberOfLines={2}>
                  {author.bio}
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
          <AirBeatsLogo size={36} elevated />
          <View>
            <Text style={styles.brandOverline}>AIRBEATS</Text>
            <Text style={styles.greeting}>Discover</Text>
          </View>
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
            <Ionicons name="location-sharp" size={14} color={COLORS.primary} />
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
          <Text style={styles.loadingHint}>Tuning into {location.state} charts...</Text>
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
              Pull down or change location to refresh {location.state} hits.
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
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 10,
  },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  brandOverline: {
    color: COLORS.primaryGlow,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  greeting: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.5,
    marginTop: -1,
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
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    maxWidth: 205,
  },
  locationBtnText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  loaderWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  loadingHint: { color: COLORS.textMuted, fontSize: 13.5, fontWeight: '500' },
  listContent: { paddingHorizontal: 16, paddingBottom: 28 },
  sectionsWrap: { gap: 20, marginBottom: 10 },
  spotlightCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.sheet,
    borderWidth: 1,
    borderColor: COLORS.borderActive,
    padding: 16,
    gap: 14,
    overflow: 'hidden',
  },
  spotlightGlowCorner: {
    position: 'absolute',
    right: -45,
    top: -45,
    width: 145,
    height: 145,
    borderRadius: 75,
    backgroundColor: 'rgba(255, 90, 54, 0.13)',
  },
  spotlightTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  spotlightBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  spotlightBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  spotlightCountry: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  spotlightBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  spotlightArt: {
    width: 82,
    height: 82,
    borderRadius: RADII.card,
    backgroundColor: COLORS.surfaceElevated,
  },
  spotlightArtFallback: {
    width: 82,
    height: 82,
    borderRadius: RADII.card,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  spotlightArtist: {
    color: COLORS.primaryGlow,
    fontSize: 13.5,
    fontWeight: '700',
  },
  spotlightMeta: {
    color: COLORS.textMuted,
    fontSize: 11.5,
  },
  spotlightActions: {
    flexDirection: 'row',
    gap: 10,
  },
  spotlightPlayBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    borderRadius: RADII.pill,
    paddingVertical: 11,
  },
  spotlightPlayText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  spotlightAuthorsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.pill,
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  spotlightAuthorsText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  sectionBlock: { gap: 10 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  sectionMeta: { color: COLORS.textSubtle, fontSize: 12, fontWeight: '700' },
  recentEmptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 14,
  },
  recentEmpty: { color: COLORS.textMuted, fontSize: 13, flex: 1 },
  recentCarousel: { gap: 12, paddingRight: 8 },
  recentTile: {
    width: 130,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 9,
  },
  recentTileActive: {
    borderColor: COLORS.borderActive,
    backgroundColor: COLORS.surfaceElevated,
  },
  recentArtWrap: {
    position: 'relative',
    marginBottom: 8,
  },
  recentTileArt: {
    width: '100%',
    height: 110,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.surfaceElevated,
  },
  recentTileArtFallback: {
    width: '100%',
    height: 110,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentActiveOverlay: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentTileTitle: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  recentTileSub: { color: COLORS.textMuted, fontSize: 11.5, marginTop: 2 },
  featuredHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  locationSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  playTopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 5,
  },
  playTopText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  loadMoreBtn: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 12,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadMoreText: { color: COLORS.text, fontWeight: '700', fontSize: 13 },
  authorsSection: { marginTop: 24, gap: 12, marginBottom: 8 },
  authorsCarousel: { gap: 12, paddingRight: 8 },
  authorCard: {
    width: 174,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 13,
    gap: 5,
  },
  authorTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  authorAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.surfaceElevated,
  },
  authorAvatarFallback: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.primaryMuted,
    borderWidth: 1,
    borderColor: COLORS.borderActive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorArrowChip: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorInitials: { color: COLORS.primaryGlow, fontSize: 19, fontWeight: '800' },
  authorName: { color: COLORS.text, fontSize: 14.5, fontWeight: '800' },
  authorRole: { color: COLORS.primaryGlow, fontSize: 11.5, fontWeight: '700' },
  authorBio: { color: COLORS.textMuted, fontSize: 11.5, lineHeight: 16, marginTop: 2 },
  emptyText: {
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 30,
    fontSize: 13.5,
  },
});
