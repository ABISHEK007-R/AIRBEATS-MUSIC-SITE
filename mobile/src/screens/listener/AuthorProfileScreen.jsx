import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { musicApi } from '../../api/musicApi';
import { TrackRow } from '../../components/TrackRow';
import { useLibrary } from '../../context/LibraryContext';
import { useLocation } from '../../context/LocationContext';
import { usePlayer } from '../../context/PlayerContext';
import { COLORS, RADII } from '../../theme/colors';

const PAGE_CHUNK = 30;

export function AuthorProfileScreen({ route, navigation }) {
  const { author } = route.params || {};
  const { location } = useLocation();
  const { isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { currentTrack, playTrack } = usePlayer();

  const effectiveLocation = author?.location || location;
  const authorName = author?.name || 'Artist';

  const [songs, setSongs] = useState([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_CHUNK);
  const [subquery, setSubquery] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAuthorSongs = useCallback(
    async (filterText = '') => {
      try {
        const list = await musicApi.getAuthorTopSongs(
          authorName,
          filterText,
          effectiveLocation,
          220
        );
        setSongs(list);
        setVisibleCount(PAGE_CHUNK);
      } catch {
        setSongs([]);
      } finally {
        setLoading(false);
      }
    },
    [authorName, effectiveLocation]
  );

  useEffect(() => {
    setLoading(true);
    const trimmed = subquery.trim();
    if (!trimmed) {
      loadAuthorSongs('');
      return undefined;
    }
    const timer = setTimeout(() => {
      loadAuthorSongs(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [subquery, loadAuthorSongs]);

  const visibleSongs = useMemo(
    () => songs.slice(0, visibleCount),
    [songs, visibleCount]
  );

  const hasMore = visibleCount < songs.length;

  const handleLoadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(songs.length, prev + PAGE_CHUNK));
  }, [songs.length]);

  const handlePlayRow = useCallback(
    (track) => {
      playTrack(track, songs);
    },
    [playTrack, songs]
  );

  const keyExtractor = useCallback((item, idx) => `${item.id}-${idx}`, []);

  const renderSongItem = useCallback(
    ({ item, index }) => (
      <TrackRow
        track={item}
        rank={!subquery.trim() ? index + 1 : undefined}
        isActive={currentTrack?.id === item.id}
        isFavorite={isFavorite(item.id)}
        onPlay={handlePlayRow}
        onToggleFavorite={toggleFavorite}
        onAddToPlaylist={openAddToPlaylist}
      />
    ),
    [subquery, currentTrack?.id, isFavorite, handlePlayRow, toggleFavorite, openAddToPlaylist]
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.headerBlock}>
        <View style={styles.heroCard}>
          <View style={styles.heroRow}>
            {author?.imageUrl ? (
              <Image source={{ uri: author.imageUrl }} style={styles.portrait} />
            ) : (
              <View style={styles.portraitFallback}>
                <Ionicons name="person" size={38} color={COLORS.primaryGlow} />
              </View>
            )}
            <View style={styles.heroInfo}>
              <Text style={styles.overline}>ARTIST PROFILE</Text>
              <Text style={styles.authorName}>{authorName}</Text>
              {author?.role ? <Text style={styles.authorRole}>{author.role}</Text> : null}
              {author?.bio ? (
                <Text style={styles.authorBio} numberOfLines={3}>
                  {author.bio}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={styles.actionsRow}>
            {songs.length > 0 && (
              <TouchableOpacity
                style={styles.playAllBtn}
                onPress={() => playTrack(songs[0], songs)}
              >
                <Ionicons name="play" size={16} color="#FFFFFF" />
                <Text style={styles.playAllText}>Play Discography ({songs.length})</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.backPill} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={16} color={COLORS.text} />
              <Text style={styles.backText}>Back</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.searchBar}>
          <Ionicons name="search" size={17} color={COLORS.primaryGlow} />
          <TextInput
            style={styles.input}
            placeholder={`Search ${authorName}'s songs...`}
            placeholderTextColor={COLORS.textSubtle}
            value={subquery}
            onChangeText={setSubquery}
            autoCapitalize="none"
          />
          {subquery.length > 0 && (
            <TouchableOpacity onPress={() => setSubquery('')}>
              <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        <Text style={styles.sectionTitle}>
          {subquery.trim()
            ? `Matches for "${subquery.trim()}" (${songs.length})`
            : `All Catalog Tracks (${songs.length})`}
        </Text>
      </View>
    ),
    [author, authorName, songs, subquery, playTrack, navigation]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right']}>
      <FlatList
        data={visibleSongs}
        keyExtractor={keyExtractor}
        contentContainerStyle={styles.list}
        ListHeaderComponent={listHeader}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews
        onEndReachedThreshold={0.4}
        onEndReached={hasMore ? handleLoadMore : undefined}
        ListEmptyComponent={
          loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
          ) : (
            <Text style={styles.empty}>
              No matching songs found for {authorName}. Try another keyword.
            </Text>
          )
        }
        ListFooterComponent={
          hasMore ? (
            <TouchableOpacity style={styles.loadMoreBtn} onPress={handleLoadMore}>
              <Text style={styles.loadMoreText}>
                Load More Songs ({songs.length - visibleCount} remaining)
              </Text>
            </TouchableOpacity>
          ) : null
        }
        renderItem={renderSongItem}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  list: { paddingHorizontal: 14, paddingBottom: 28 },
  headerBlock: { gap: 13, paddingTop: 6, marginBottom: 10 },
  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.sheet,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    gap: 14,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  portrait: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: COLORS.surfaceElevated,
  },
  portraitFallback: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: COLORS.primaryMuted,
    borderWidth: 1,
    borderColor: COLORS.borderActive,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInfo: { flex: 1, gap: 2 },
  overline: { color: COLORS.primaryGlow, fontSize: 9.5, fontWeight: '800', letterSpacing: 1.2 },
  authorName: { color: COLORS.text, fontSize: 21, fontWeight: '900', letterSpacing: -0.3 },
  authorRole: { color: COLORS.primaryGlow, fontSize: 12.5, fontWeight: '700' },
  authorBio: { color: COLORS.textMuted, fontSize: 12, lineHeight: 16.5, marginTop: 2 },
  actionsRow: { flexDirection: 'row', gap: 10 },
  playAllBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingVertical: 11,
    borderRadius: RADII.pill,
  },
  playAllText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  backPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: RADII.pill,
  },
  backText: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 15,
    gap: 9,
  },
  input: { flex: 1, color: COLORS.text, paddingVertical: 11, fontSize: 14.5 },
  sectionTitle: { color: COLORS.text, fontSize: 16.5, fontWeight: '800', marginTop: 2 },
  center: { paddingTop: 50, alignItems: 'center' },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 32, fontSize: 13.5 },
  loadMoreBtn: {
    marginTop: 10,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  loadMoreText: { color: COLORS.text, fontWeight: '700', fontSize: 13 },
});
