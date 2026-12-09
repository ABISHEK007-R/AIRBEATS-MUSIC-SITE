import React, { useCallback, useEffect, useState } from 'react';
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

export function HomeScreen({ navigation }) {
  const { isAdmin, setAdminPreviewListenerMode } = useAuth();
  const { location, setPickerVisible } = useLocation();
  const { favorites, playlists, isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { currentTrack, recentTracks, playTrack } = usePlayer();
  const countryDisplay = getCountryDisplayName(location.countryName || location.countryCode);

  const [topTracks, setTopTracks] = useState([]);
  const [famousAuthors, setFamousAuthors] = useState(() => getAuthorsForLocation(location));
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setFamousAuthors(getAuthorsForLocation(location));
      const [locationTop10, authorsWithPhotos] = await Promise.all([
        musicApi.getFeatured(10, location),
        loadFamousAuthorsWithPortraits(location),
      ]);
      setTopTracks(locationTop10);
      setFamousAuthors(authorsWithPhotos);
    } catch {
      Alert.alert('Notice', 'Unable to load tracks right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [location]);

  useEffect(() => {
    setLoading(true);
    loadData();
  }, [loadData]);

  const renderHomeHeader = () => (
    <View style={styles.sectionsWrap}>
      <View style={styles.shortcutsRow}>
        <TouchableOpacity
          style={styles.shortcutTile}
          onPress={() => navigation.navigate('Favorites')}
          activeOpacity={0.78}
        >
          <View style={[styles.shortcutIcon, { backgroundColor: COLORS.favoriteMuted }]}>
            <Ionicons name="heart" size={18} color={COLORS.favorite} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.shortcutTitle}>Favorite Songs</Text>
            <Text style={styles.shortcutSub}>
              {favorites.length} {favorites.length === 1 ? 'track' : 'tracks'}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.shortcutTile}
          onPress={() => navigation.navigate('Playlists')}
          activeOpacity={0.78}
        >
          <View style={[styles.shortcutIcon, { backgroundColor: COLORS.primaryMuted }]}>
            <Ionicons name="albums" size={18} color={COLORS.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.shortcutTitle}>Playlists</Text>
            <Text style={styles.shortcutSub}>
              {playlists.length} {playlists.length === 1 ? 'list' : 'lists'}
            </Text>
          </View>
        </TouchableOpacity>
      </View>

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
          <Text style={styles.sectionTitle}>Top 10 in {location.state}</Text>
          <Text style={styles.locationSub}>
            {countryDisplay} • Full-length songs
          </Text>
        </View>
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
  );

  const renderAuthorsFooter = () => (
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
            {author.imageUrl ? (
              <Image source={{ uri: author.imageUrl }} style={styles.authorAvatar} />
            ) : (
              <View style={styles.authorAvatarFallback}>
                <Ionicons name="person" size={28} color={COLORS.textMuted} />
              </View>
            )}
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
            Loading Top 10 for {location.state}, {countryDisplay}...
          </Text>
        </View>
      ) : (
        <FlatList
          data={topTracks}
          keyExtractor={(item, idx) => `${item.id}-${idx}`}
          contentContainerStyle={styles.list}
          ListHeaderComponent={renderHomeHeader}
          ListFooterComponent={renderAuthorsFooter}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadData();
              }}
              tintColor={COLORS.primary}
            />
          }
          renderItem={({ item, index }) => (
            <TrackRow
              track={item}
              rank={index + 1}
              isActive={currentTrack?.id === item.id}
              isFavorite={isFavorite(item.id)}
              onPlay={(t) => playTrack(t, topTracks)}
              onToggleFavorite={toggleFavorite}
              onAddToPlaylist={openAddToPlaylist}
            />
          )}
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
    maxWidth: 200,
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
  shortcutsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  shortcutTile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  shortcutIcon: {
    width: 36,
    height: 36,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutTitle: { color: COLORS.text, fontSize: 13.5, fontWeight: '700' },
  shortcutSub: { color: COLORS.textMuted, fontSize: 11.5, marginTop: 1 },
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
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  authorName: { color: COLORS.text, fontSize: 14.5, fontWeight: '700' },
  authorRole: { color: COLORS.primary, fontSize: 11.5, fontWeight: '600' },
  authorBio: { color: COLORS.textMuted, fontSize: 11.5, lineHeight: 16, marginTop: 2 },
});
