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

      // Load Author portraits independently so they render immediately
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
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recently Played</Text>
            {recentTracks.length > 0 && (
              <Text style={styles.sectionMeta}>{recentTracks.length}/10</Text>
            )}
          </View>

          {recentTracks.length === 0 ? (
            <Text style={styles.recentEmpty}>
              Songs you play will appear here for quick replay.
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
                      style={[styles.recentTileTitle, active && { color: COLORS.primary }]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    <Text style={styles.recentTileSub} numberOfLines={1}>
                      {item.artistName} • {formatDurationMs(item.durationMs)}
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
              {countryDisplay} • {topTracks.length} songs • Pull down to refresh
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <TouchableOpacity style={styles.authorsJumpBtn} onPress={jumpToAuthors}>
              <Text style={styles.authorsJumpText}>Authors</Text>
            </TouchableOpacity>
            {topTracks.length > 0 && (
              <TouchableOpacity
                style={styles.playTopBtn}
                onPress={() => playTrack(topTracks[0], topTracks)}
              >
                <Ionicons name="play" size={14} color={COLORS.bg} />
                <Text style={styles.playTopText}>Play All</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    ),
    [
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
              Load More Hits ({topTracks.length - visibleCount} remaining)
            </Text>
          </TouchableOpacity>
        )}

        <View style={styles.authorsSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Famous Authors in {location.state}</Text>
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
          <AirBeatsLogo size={34} />
          <Text style={styles.greeting}>Home</Text>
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
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingHint}>
            Loading Top Hits for {location.state}, {countryDisplay}...
          </Text>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={visibleTracks}
          keyExtractor={keyExtractor}
          contentContainerStyle={styles.list}
          ListHeaderComponent={renderHomeHeader}
          ListFooterComponent={renderAuthorsFooter}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          onEndReachedThreshold={0.45}
          onEndReached={hasMore ? handleLoadMore : undefined}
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
          renderItem={renderTrackItem}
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
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 8,
  },
  brandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  greeting: { color: COLORS.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.borderSubtle,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    maxWidth: 205,
  },
  locationBtnText: {
    color: COLORS.text,
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  adminReturnBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  adminReturnText: { color: COLORS.adminAccent, fontSize: 12, fontWeight: '600' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, paddingHorizontal: 24 },
  loadingHint: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center' },
  list: { paddingHorizontal: 12, paddingBottom: 24 },
  sectionsWrap: { gap: 18, paddingTop: 6, marginBottom: 10, paddingHorizontal: 4 },
  sectionBlock: { gap: 10 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700', letterSpacing: -0.2 },
  sectionMeta: { color: COLORS.textSubtle, fontSize: 12, fontWeight: '600' },
  recentEmpty: { color: COLORS.textSubtle, fontSize: 13 },
  recentCarousel: { gap: 12 },
  recentTile: { width: 124 },
  recentTileArt: {
    width: 124,
    height: 124,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.surface,
    marginBottom: 6,
  },
  recentTileArtFallback: {
    width: 124,
    height: 124,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  recentTileTitle: { color: COLORS.text, fontSize: 13.5, fontWeight: '600' },
  recentTileSub: { color: COLORS.textMuted, fontSize: 11.5, marginTop: 2 },
  featuredHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  locationSub: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 2 },
  playTopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  playTopText: { color: COLORS.bg, fontSize: 12.5, fontWeight: '700' },
  authorsJumpBtn: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.borderSubtle,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  authorsJumpText: { color: COLORS.text, fontSize: 12, fontWeight: '600' },
  loadMoreBtn: {
    marginTop: 14,
    marginBottom: 4,
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.borderSubtle,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingVertical: 11,
    alignItems: 'center',
  },
  loadMoreText: {
    color: COLORS.primary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  authorsSection: {
    marginTop: 22,
    paddingHorizontal: 4,
    gap: 12,
  },
  authorsCarousel: {
    gap: 12,
    paddingBottom: 6,
  },
  authorCard: {
    width: 158,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderSubtle,
    borderWidth: 1,
    borderRadius: RADII.card,
    padding: 12,
    gap: 4,
  },
  authorAvatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.surfaceElevated,
    marginBottom: 6,
  },
  authorAvatarFallback: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  authorInitials: {
    color: COLORS.primary,
    fontSize: 20,
    fontWeight: '800',
  },
  authorName: { color: COLORS.text, fontSize: 14.5, fontWeight: '700' },
  authorRole: { color: COLORS.primary, fontSize: 11.5, fontWeight: '600' },
  authorBio: { color: COLORS.textMuted, fontSize: 11.5, lineHeight: 16, marginTop: 2 },
});
