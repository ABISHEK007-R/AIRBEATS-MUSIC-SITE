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
import {
  AcrylicCard,
  FluidPressable,
  LivingAmbientBackdrop,
} from '../../components/LivingFlowUI';
import { TrackRow } from '../../components/TrackRow';
import { useLibrary } from '../../context/LibraryContext';
import { useLocation } from '../../context/LocationContext';
import { usePlayer } from '../../context/PlayerContext';
import { useTheme } from '../../context/ThemeContext';
import { COLORS, RADII } from '../../theme/colors';

const PAGE_CHUNK = 30;

export function AuthorProfileScreen({ route, navigation }) {
  const { author } = route.params || {};
  const { colors } = useTheme();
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
        <AcrylicCard elevated style={styles.heroCard}>
          <View style={styles.heroRow}>
            {author?.imageUrl ? (
              <Image source={{ uri: author.imageUrl }} style={styles.portrait} />
            ) : (
              <View style={styles.portraitFallback}>
                <Ionicons name="person" size={38} color={COLORS.primaryGlow} />
              </View>
            )}
            <View style={styles.heroInfo}>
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
              <FluidPressable
                style={styles.playAllBtn}
                onPress={() => playTrack(songs[0], songs)}
              >
                <Ionicons name="play" size={16} color={COLORS.ctaText} />
                <Text style={styles.playAllText}>Play ({songs.length})</Text>
              </FluidPressable>
            )}
            <FluidPressable style={styles.backPill} onPress={() => navigation.goBack()}>
              <Text style={styles.backText}>Back</Text>
            </FluidPressable>
          </View>
        </AcrylicCard>

        <AcrylicCard style={styles.searchBar}>
          <Ionicons name="search" size={17} color={COLORS.primaryGlow} />
          <TextInput
            style={styles.input}
            placeholder={`Filter ${authorName} tracks`}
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
        </AcrylicCard>

        <Text style={styles.sectionTitle}>
          {subquery.trim()
            ? `Matches (${songs.length})`
            : `Tracks (${songs.length})`}
        </Text>
      </View>
    ),
    [author, authorName, songs, subquery, playTrack, navigation]
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['left', 'right']}>
      <LivingAmbientBackdrop variant="blue" />
      <FlatList
        data={visibleSongs}
        keyExtractor={keyExtractor}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: currentTrack ? 172 : 104 },
        ]}
        ListHeaderComponent={listHeader}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={5}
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
              No matching songs found for {authorName}.
            </Text>
          )
        }
        ListFooterComponent={
          hasMore ? (
            <FluidPressable style={styles.loadMoreBtn} onPress={handleLoadMore}>
              <Text style={styles.loadMoreText}>
                Load More ({songs.length - visibleCount} remaining)
              </Text>
            </FluidPressable>
          ) : null
        }
        renderItem={renderSongItem}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  list: { paddingHorizontal: 16 },
  headerBlock: { gap: 14, paddingTop: 6, marginBottom: 10 },
  heroCard: { padding: 16, gap: 14 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 15 },
  portrait: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: COLORS.surface,
  },
  portraitFallback: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInfo: { flex: 1, gap: 3 },
  authorName: { color: COLORS.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  authorRole: { color: COLORS.primaryGlow, fontSize: 12.5, fontWeight: '600' },
  authorBio: { color: COLORS.textMuted, fontSize: 12.5, lineHeight: 17, marginTop: 2 },
  actionsRow: { flexDirection: 'row', gap: 10 },
  playAllBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.ctaBg,
    height: 44,
    borderRadius: RADII.pill,
  },
  playAllText: { color: COLORS.ctaText, fontSize: 13.5, fontWeight: '700' },
  backPill: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 18,
    height: 44,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingHorizontal: 14,
    gap: 9,
  },
  input: { flex: 1, color: COLORS.text, paddingVertical: 11, fontSize: 14.5 },
  sectionTitle: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  center: { paddingTop: 50, alignItems: 'center' },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 32, fontSize: 13.5 },
  loadMoreBtn: {
    marginTop: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  loadMoreText: { color: COLORS.text, fontWeight: '600', fontSize: 13 },
});
