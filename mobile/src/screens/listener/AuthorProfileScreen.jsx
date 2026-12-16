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
  GlassSurface,
  GlassPressable,
  GlassBackdrop,
} from '../../components/PureGlassUI';
import { TrackRow } from '../../components/TrackRow';
import { useLibrary } from '../../context/LibraryContext';
import { useLocation } from '../../context/LocationContext';
import { usePlayer } from '../../context/PlayerContext';
import { useTheme } from '../../context/ThemeContext';
import { COLORS, MONO_FONT, RADII } from '../../theme/colors';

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
        <GlassSurface elevated leftAccentColor={COLORS.primaryGlow} style={styles.heroCard}>
          <View style={styles.heroRow}>
            {author?.imageUrl ? (
              <Image source={{ uri: author.imageUrl }} style={styles.portrait} />
            ) : (
              <View style={styles.portraitFallback}>
                <Ionicons name="person" size={34} color={COLORS.primaryGlow} />
              </View>
            )}
            <View style={styles.heroInfo}>
              <Text style={styles.authorName}>{authorName}</Text>
              {author?.role ? <Text style={styles.authorRole}>{author.role.toUpperCase()}</Text> : null}
              {author?.bio ? (
                <Text style={styles.authorBio} numberOfLines={3}>
                  {author.bio}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={styles.actionsRow}>
            {songs.length > 0 && (
              <GlassPressable
                style={styles.playAllBtn}
                onPress={() => playTrack(songs[0], songs)}
              >
                <Ionicons name="play" size={14} color={COLORS.ctaText} />
                <Text style={styles.playAllText}>PLAY ALL ({songs.length})</Text>
              </GlassPressable>
            )}
            <GlassPressable style={styles.backPill} onPress={() => navigation.goBack()}>
              <Text style={styles.backText}>BACK</Text>
            </GlassPressable>
          </View>
        </GlassSurface>

        <GlassSurface style={styles.searchBar}>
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
        </GlassSurface>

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
      <GlassBackdrop />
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
            <GlassPressable style={styles.loadMoreBtn} onPress={handleLoadMore}>
              <Text style={styles.loadMoreText}>
                Load More ({songs.length - visibleCount} remaining)
              </Text>
            </GlassPressable>
          ) : null
        }
        renderItem={renderSongItem}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  list: { paddingHorizontal: 18 },
  headerBlock: { gap: 16, paddingTop: 10, marginBottom: 14 },
  heroCard: { paddingVertical: 16, paddingRight: 16, paddingLeft: 19, gap: 15 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 15 },
  portrait: {
    width: 82,
    height: 82,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.surface,
  },
  portraitFallback: {
    width: 82,
    height: 82,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInfo: { flex: 1, gap: 3 },
  authorName: { color: COLORS.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  authorRole: { fontFamily: MONO_FONT, color: COLORS.primaryGlow, fontSize: 10.5, fontWeight: '700' },
  authorBio: { color: COLORS.textMuted, fontSize: 12, lineHeight: 16.5, marginTop: 2 },
  actionsRow: { flexDirection: 'row', gap: 12 },
  playAllBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.ctaBg,
    height: 42,
    borderRadius: RADII.control,
  },
  playAllText: { fontFamily: MONO_FONT, color: COLORS.ctaText, fontSize: 12, fontWeight: '800' },
  backPill: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 18,
    height: 42,
    borderRadius: RADII.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: { fontFamily: MONO_FONT, color: COLORS.text, fontSize: 11.5, fontWeight: '700' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADII.control,
    paddingHorizontal: 13,
    gap: 9,
  },
  input: { flex: 1, color: COLORS.text, paddingVertical: 10, fontSize: 14 },
  sectionTitle: { fontFamily: MONO_FONT, color: COLORS.text, fontSize: 13.5, fontWeight: '800', letterSpacing: 0.4 },
  center: { paddingTop: 50, alignItems: 'center' },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 32, fontSize: 13.5 },
  loadMoreBtn: {
    marginTop: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.control,
    paddingVertical: 11,
    alignItems: 'center',
  },
  loadMoreText: { fontFamily: MONO_FONT, color: COLORS.text, fontWeight: '700', fontSize: 12 },
});
