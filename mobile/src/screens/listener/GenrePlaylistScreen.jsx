import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  GlassSurface,
  GlassPressable,
  GlassBackdrop,
} from '../../components/PureGlassUI';
import { PlaylistThumbnail } from '../../components/PlaylistThumbnail';
import { TrackRow } from '../../components/TrackRow';
import { useDownloads } from '../../context/DownloadContext';
import { useLibrary } from '../../context/LibraryContext';
import { useLocation } from '../../context/LocationContext';
import { usePlayer } from '../../context/PlayerContext';
import { useTheme } from '../../context/ThemeContext';
import { genrePlaylistsService } from '../../services/genrePlaylistsService';
import {
  getCountryDisplayName,
  getStateLanguageProfile,
} from '../../services/locationStore';
import { MONO_FONT, RADII } from '../../theme/colors';

const PAGE_CHUNK = 30;

export function GenrePlaylistScreen({ route }) {
  const { genre } = route.params || {};
  const { colors } = useTheme();
  const { location } = useLocation();
  const { isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const {
    isOffline,
    isDownloaded,
    getMissingPlaylistInfo,
    downloadMissingPlaylist,
  } = useDownloads();
  const { currentTrack, playTrack } = usePlayer();

  const [tracks, setTracks] = useState(() => genre?.tracks || []);
  const [filterText, setFilterText] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_CHUNK);
  const [loading, setLoading] = useState(() => !(genre?.tracks?.length >= 50));

  const effectiveLocation = genre?.location || location;
  const countryDisplay = getCountryDisplayName(
    effectiveLocation?.countryName || effectiveLocation?.countryCode
  );
  const langProfile = getStateLanguageProfile(effectiveLocation);

  const loadGenreTracks = useCallback(
    async ({ forceRefresh = false } = {}) => {
      if (!genre?.id) return;
      try {
        const res = await genrePlaylistsService.getGenrePlaylistTracks(
          genre.id,
          effectiveLocation,
          { forceRefresh, desiredCount: 75 }
        );
        const tagged = (res.tracks || []).map((t) => ({
          ...t,
          genreId: genre.id,
          genre: genre.title,
        }));
        setTracks(tagged);
        setVisibleCount(PAGE_CHUNK);
      } catch {
        Alert.alert('Notice', 'Unable to load genre tracks right now.');
      } finally {
        setLoading(false);
      }
    },
    [genre?.id, effectiveLocation]
  );

  useEffect(() => {
    loadGenreTracks({ forceRefresh: false });
  }, [loadGenreTracks]);

  const filteredTracks = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        (t.title || '').toLowerCase().includes(q) ||
        (t.artistName || '').toLowerCase().includes(q) ||
        (t.albumName || '').toLowerCase().includes(q)
    );
  }, [tracks, filterText]);

  const visibleTracks = useMemo(
    () => filteredTracks.slice(0, visibleCount),
    [filteredTracks, visibleCount]
  );
  const hasMore = visibleCount < filteredTracks.length;

  const downloadedTracks = useMemo(
    () => tracks.filter((t) => isDownloaded(t)),
    [tracks, isDownloaded]
  );
  const missingInfo = useMemo(
    () => getMissingPlaylistInfo({ tracks }),
    [tracks, getMissingPlaylistInfo]
  );
  const missingCount = missingInfo.missingTracks.length;
  const activeBatchCount = missingInfo.alreadyActiveCount;

  const handlePlayAll = () => {
    if (tracks.length === 0) return;
    const genreOpts = {
      source: 'genre-mix',
      genreContext: {
        id: genre?.id,
        title: genre?.title,
        languages: langProfile.languages,
      },
    };
    if (isOffline) {
      if (downloadedTracks.length === 0) {
        Alert.alert(
          'Offline Genre Mix',
          'No tracks in this playlist are downloaded yet. Connect online and tap Download Missing.'
        );
        return;
      }
      playTrack(downloadedTracks[0], downloadedTracks, genreOpts);
      return;
    }
    playTrack(tracks[0], filteredTracks.length > 0 ? filteredTracks : tracks, genreOpts);
  };

  const handlePlayRow = useCallback(
    (t) => {
      if (isOffline && !isDownloaded(t)) {
        Alert.alert(
          'Offline Mode',
          `"${t.title}" is not downloaded yet. Connect online or play a downloaded track.`
        );
        return;
      }
      playTrack(t, isOffline ? downloadedTracks : filteredTracks, {
        source: 'genre-mix',
        genreContext: {
          id: genre?.id,
          title: genre?.title,
          languages: langProfile.languages,
        },
      });
    },
    [isOffline, isDownloaded, playTrack, downloadedTracks, filteredTracks, genre?.id, genre?.title, langProfile.languages]
  );

  const handleDownloadMissing = async () => {
    if (missingCount === 0) return;
    if (isOffline) {
      Alert.alert('Offline', 'Connect to the internet to download missing songs.');
      return;
    }
    const stats = await downloadMissingPlaylist({ tracks });
    Alert.alert(
      'Downloads Queued',
      `Queued ${stats.queuedCount} missing ${langProfile.displayLanguage} songs (${stats.skippedDownloadedCount} already downloaded).`
    );
  };

  const listHeader = (
    <View style={styles.headerBlock}>
      <GlassSurface
        elevated
        leftAccentColor={genre?.accent || colors.primary}
        style={styles.heroCard}
      >
        <View style={styles.topRow}>
          <PlaylistThumbnail
            tracks={tracks}
            coverUrls={genre?.coverUrls}
            size={60}
            accentColor={genre?.accent || colors.primary}
            iconName={genre?.icon || 'musical-notes'}
          />
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]}>{genre?.title || 'Genre Mix'}</Text>
            <Text style={[styles.locSub, { color: colors.textMuted }]}>
              {langProfile.displayLanguage} • {effectiveLocation?.state}, {countryDisplay}
            </Text>
          </View>
          <TouchableOpacity
            style={[
              styles.refreshBtn,
              { backgroundColor: colors.bgDeep, borderColor: colors.border },
            ]}
            onPress={() => {
              setLoading(true);
              loadGenreTracks({ forceRefresh: true });
            }}
          >
            <Ionicons name="refresh" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {genre?.subtitle ? (
          <Text style={[styles.desc, { color: colors.textMuted }]}>{genre.subtitle}</Text>
        ) : null}

        <Text style={[styles.metaRowText, { color: colors.textSubtle }]}>
          {tracks.length} songs • {downloadedTracks.length} downloaded offline
        </Text>

        {tracks.length > 0 && (
          <View style={styles.actionRow}>
            <GlassPressable
              style={[styles.playBtn, { backgroundColor: colors.ctaBg }]}
              onPress={handlePlayAll}
            >
              <Ionicons name="play" size={15} color={colors.ctaText} />
              <Text style={[styles.playBtnText, { color: colors.ctaText }]}>
                {isOffline ? `Play Offline (${downloadedTracks.length})` : 'Play Mix'}
              </Text>
            </GlassPressable>

            <GlassPressable
              style={[
                styles.dlBtn,
                {
                  backgroundColor:
                    missingCount === 0 && activeBatchCount === 0
                      ? colors.syncMuted
                      : colors.bgDeep,
                  borderColor:
                    missingCount === 0 && activeBatchCount === 0
                      ? colors.syncBorder
                      : colors.border,
                },
              ]}
              disabled={missingCount === 0}
              onPress={handleDownloadMissing}
            >
              <Ionicons
                name={
                  missingCount === 0 && activeBatchCount === 0
                    ? 'checkmark-done'
                    : 'arrow-down-circle-outline'
                }
                size={16}
                color={
                  missingCount === 0 && activeBatchCount === 0
                    ? colors.syncAccent
                    : colors.text
                }
              />
              <Text
                style={[
                  styles.dlBtnText,
                  {
                    color:
                      missingCount === 0 && activeBatchCount === 0
                        ? colors.syncAccent
                        : colors.text,
                  },
                ]}
                numberOfLines={1}
              >
                {activeBatchCount > 0 && missingCount === 0
                  ? `Downloading (${activeBatchCount})`
                  : missingCount > 0
                    ? `Download Missing (${missingCount})`
                    : 'All Downloaded'}
              </Text>
            </GlassPressable>
          </View>
        )}
      </GlassSurface>

      <GlassSurface style={styles.filterBox}>
        <Ionicons name="search" size={15} color={colors.textMuted} />
        <TextInput
          style={[styles.filterInput, { color: colors.text }]}
          placeholder={`Filter ${langProfile.displayLanguage} ${genre?.title || 'tracks'}...`}
          placeholderTextColor={colors.textSubtle}
          value={filterText}
          onChangeText={setFilterText}
          autoCapitalize="none"
        />
        {filterText.length > 0 && (
          <TouchableOpacity onPress={() => setFilterText('')}>
            <Ionicons name="close" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </GlassSurface>
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['left', 'right']}>
      <GlassBackdrop />
      <FlatList
        data={visibleTracks}
        keyExtractor={(item, idx) => `${item.id}-${idx}`}
        ListHeaderComponent={listHeader}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={5}
        removeClippedSubviews
        onEndReachedThreshold={0.4}
        onEndReached={
          hasMore
            ? () => setVisibleCount((prev) => Math.min(filteredTracks.length, prev + PAGE_CHUNK))
            : undefined
        }
        contentContainerStyle={[
          styles.list,
          { paddingBottom: currentTrack ? 154 : 88 },
        ]}
        ListEmptyComponent={
          loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[styles.loadingHint, { color: colors.textMuted }]}>
                Loading {langProfile.displayLanguage} {genre?.title || 'playlist'}...
              </Text>
            </View>
          ) : (
            <Text style={[styles.empty, { color: colors.textMuted }]}>
              No matching songs found in this {langProfile.displayLanguage} playlist.
            </Text>
          )
        }
        ListFooterComponent={
          hasMore ? (
            <GlassPressable
              style={[
                styles.loadMoreBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
              onPress={() =>
                setVisibleCount((prev) => Math.min(filteredTracks.length, prev + PAGE_CHUNK))
              }
            >
              <Text style={[styles.loadMoreText, { color: colors.primaryGlow }]}>
                Load More ({filteredTracks.length - visibleCount} remaining)
              </Text>
            </GlassPressable>
          ) : null
        }
        renderItem={({ item, index }) => (
          <TrackRow
            track={item}
            rank={index + 1}
            isActive={currentTrack?.id === item.id}
            isFavorite={isFavorite(item.id)}
            onPlay={handlePlayRow}
            onToggleFavorite={toggleFavorite}
            onAddToPlaylist={openAddToPlaylist}
          />
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  list: { paddingHorizontal: 14 },
  headerBlock: { gap: 11, paddingTop: 8, marginBottom: 10 },
  heroCard: { paddingVertical: 14, paddingRight: 14, paddingLeft: 17, gap: 11 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 18.5, fontWeight: '800', letterSpacing: -0.3 },
  locSub: { fontFamily: MONO_FONT, fontSize: 10.5, marginTop: 2, fontWeight: '700' },
  refreshBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desc: { fontSize: 12, lineHeight: 16.5 },
  metaRowText: { fontFamily: MONO_FONT, fontSize: 10.5, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 7 },
  playBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 39,
    borderRadius: RADII.control,
  },
  playBtnText: { fontFamily: MONO_FONT, fontSize: 11.5, fontWeight: '800' },
  dlBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    height: 39,
    paddingHorizontal: 10,
    borderRadius: RADII.control,
  },
  dlBtnText: { fontFamily: MONO_FONT, fontSize: 11.5, fontWeight: '800', flexShrink: 1 },
  filterBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 10,
    borderRadius: RADII.control,
  },
  filterInput: { flex: 1, fontSize: 14, paddingVertical: 11 },
  center: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  loadingHint: { fontSize: 13 },
  empty: { textAlign: 'center', marginTop: 32, fontSize: 13.5 },
  loadMoreBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    marginBottom: 16,
    paddingVertical: 12,
    borderRadius: RADII.control,
    borderWidth: 1,
  },
  loadMoreText: { fontFamily: MONO_FONT, fontSize: 12, fontWeight: '800' },
});
