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
  AcrylicCard,
  FluidPressable,
  LivingAmbientBackdrop,
} from '../../components/LivingFlowUI';
import { TrackRow } from '../../components/TrackRow';
import { useDownloads } from '../../context/DownloadContext';
import { useLibrary } from '../../context/LibraryContext';
import { useLocation } from '../../context/LocationContext';
import { usePlayer } from '../../context/PlayerContext';
import { genrePlaylistsService } from '../../services/genrePlaylistsService';
import { getCountryDisplayName } from '../../services/locationStore';
import { COLORS, MONO_FONT, RADII } from '../../theme/colors';

const PAGE_CHUNK = 30;

export function GenrePlaylistScreen({ route }) {
  const { genre } = route.params || {};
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

  const loadGenreTracks = useCallback(
    async ({ forceRefresh = false } = {}) => {
      if (!genre?.id) return;
      try {
        const res = await genrePlaylistsService.getGenrePlaylistTracks(
          genre.id,
          effectiveLocation,
          { forceRefresh, desiredCount: 80 }
        );
        setTracks(res.tracks || []);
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
    if (isOffline) {
      if (downloadedTracks.length === 0) {
        Alert.alert(
          'Offline Genre Mix',
          'No tracks in this genre mix are downloaded yet. Connect to download missing songs.'
        );
        return;
      }
      playTrack(downloadedTracks[0], downloadedTracks);
      return;
    }
    playTrack(tracks[0], filteredTracks.length > 0 ? filteredTracks : tracks);
  };

  const handlePlayRow = useCallback(
    (t) => {
      if (isOffline && !isDownloaded(t)) {
        Alert.alert(
          'Offline Mode',
          `"${t.title}" is not downloaded yet. Connect online or play a downloaded song.`
        );
        return;
      }
      playTrack(t, isOffline ? downloadedTracks : filteredTracks);
    },
    [isOffline, isDownloaded, playTrack, downloadedTracks, filteredTracks]
  );

  const handleDownloadMissing = async () => {
    if (missingCount === 0) return;
    if (isOffline) {
      Alert.alert('Offline', 'Connect to internet to download missing genre songs.');
      return;
    }
    const stats = await downloadMissingPlaylist({ tracks });
    Alert.alert(
      'Genre Mix Queue Started',
      `Queued ${stats.queuedCount} missing songs (${stats.skippedDownloadedCount} already downloaded skipped).`
    );
  };

  const listHeader = (
    <View style={styles.headerBlock}>
      <AcrylicCard elevated accentColor={genre?.accent || COLORS.primary} style={styles.heroCard}>
        <View style={styles.topRow}>
          <View style={[styles.badgeSquare, { borderColor: genre?.accent || COLORS.primary }]}>
            <Text style={[styles.tagMono, { color: genre?.accent || COLORS.primary }]}>
              {genre?.tag || 'MIX'}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{genre?.title || 'Genre Mix'}</Text>
            <Text style={styles.locSub}>
              {effectiveLocation?.state}, {countryDisplay} • {tracks.length} TRK
            </Text>
          </View>
          <TouchableOpacity
            style={styles.refreshBtn}
            onPress={() => {
              setLoading(true);
              loadGenreTracks({ forceRefresh: true });
            }}
          >
            <Ionicons name="refresh" size={16} color={COLORS.textMuted} />
          </TouchableOpacity>
        </View>

        {genre?.subtitle ? <Text style={styles.desc}>{genre.subtitle}</Text> : null}

        <View style={styles.telemetryStrip}>
          <Text style={styles.telemetryMono}>
            POOL: {tracks.length} FULL TRACKS
          </Text>
          <Text style={styles.telemetryMono}>
            OFFLINE: {downloadedTracks.length} SAVED
          </Text>
        </View>

        {tracks.length > 0 && (
          <View style={styles.actionRow}>
            <FluidPressable style={styles.playBtn} onPress={handlePlayAll}>
              <Ionicons name="play" size={15} color={COLORS.ctaText} />
              <Text style={styles.playBtnText}>
                {isOffline ? `PLAY OFFLINE (${downloadedTracks.length})` : 'PLAY MIX'}
              </Text>
            </FluidPressable>

            <FluidPressable
              style={[styles.dlBtn, missingCount === 0 && styles.dlDoneBtn]}
              disabled={missingCount === 0}
              onPress={handleDownloadMissing}
            >
              <Ionicons
                name={missingCount === 0 && activeBatchCount === 0 ? 'checkmark-done' : 'arrow-down'}
                size={15}
                color={missingCount === 0 && activeBatchCount === 0 ? COLORS.syncAccent : COLORS.text}
              />
              <Text
                style={[
                  styles.dlBtnText,
                  missingCount === 0 && activeBatchCount === 0 && { color: COLORS.syncAccent },
                ]}
                numberOfLines={1}
              >
                {activeBatchCount > 0 && missingCount === 0
                  ? `QUEUED (${activeBatchCount})`
                  : missingCount > 0
                    ? `DL MISSING (${missingCount})`
                    : 'ALL DOWNLOADED'}
              </Text>
            </FluidPressable>
          </View>
        )}
      </AcrylicCard>

      <AcrylicCard style={styles.filterBox}>
        <Ionicons name="search" size={15} color={COLORS.textMuted} />
        <TextInput
          style={styles.filterInput}
          placeholder={`Filter inside ${genre?.title || 'mix'}...`}
          placeholderTextColor={COLORS.textSubtle}
          value={filterText}
          onChangeText={setFilterText}
          autoCapitalize="none"
        />
        {filterText.length > 0 && (
          <TouchableOpacity onPress={() => setFilterText('')}>
            <Ionicons name="close" size={16} color={COLORS.textMuted} />
          </TouchableOpacity>
        )}
      </AcrylicCard>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right']}>
      <LivingAmbientBackdrop variant="blue" />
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
          { paddingBottom: currentTrack ? 148 : 84 },
        ]}
        ListEmptyComponent={
          loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={COLORS.primary} />
              <Text style={styles.loadingMono}>CURATING 50-100 REGIONAL TRACKS...</Text>
            </View>
          ) : (
            <Text style={styles.empty}>No matching songs found in this genre mix.</Text>
          )
        }
        ListFooterComponent={
          hasMore ? (
            <FluidPressable
              style={styles.loadMoreBtn}
              onPress={() => setVisibleCount((prev) => Math.min(filteredTracks.length, prev + PAGE_CHUNK))}
            >
              <Text style={styles.loadMoreText}>
                LOAD MORE ({filteredTracks.length - visibleCount} REMAINING)
              </Text>
            </FluidPressable>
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
  safe: { flex: 1, backgroundColor: COLORS.bg },
  list: { paddingHorizontal: 14 },
  headerBlock: { gap: 10, paddingTop: 8, marginBottom: 8 },
  heroCard: { padding: 14, gap: 11 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badgeSquare: {
    paddingHorizontal: 10,
    height: 46,
    minWidth: 66,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.bgDeep,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagMono: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: { color: COLORS.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  locSub: {
    color: COLORS.textMuted,
    fontFamily: MONO_FONT,
    fontSize: 11,
    marginTop: 2,
  },
  refreshBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.bgDeep,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desc: { color: COLORS.textMuted, fontSize: 12.5, lineHeight: 18 },
  telemetryStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingVertical: 7,
  },
  telemetryMono: {
    color: COLORS.textSubtle,
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '700',
  },
  actionRow: { flexDirection: 'row', gap: 8 },
  playBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.ctaBg,
    height: 42,
    borderRadius: RADII.tile,
  },
  playBtnText: {
    color: COLORS.ctaText,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  dlBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.bgDeep,
    borderWidth: 1,
    borderColor: COLORS.border,
    height: 42,
    paddingHorizontal: 8,
    borderRadius: RADII.tile,
  },
  dlDoneBtn: {
    backgroundColor: COLORS.syncMuted,
    borderColor: COLORS.syncBorder,
  },
  dlBtnText: {
    color: COLORS.text,
    fontFamily: MONO_FONT,
    fontSize: 11.5,
    fontWeight: '800',
    flexShrink: 1,
  },
  filterBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
    borderRadius: RADII.tile,
  },
  filterInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 13.5,
    paddingVertical: 10,
  },
  center: { alignItems: 'center', paddingVertical: 40, gap: 12 },
  loadingMono: {
    color: COLORS.textMuted,
    fontFamily: MONO_FONT,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 32, fontSize: 13.5 },
  loadMoreBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    marginBottom: 14,
    paddingVertical: 12,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  loadMoreText: {
    color: COLORS.primaryGlow,
    fontFamily: MONO_FONT,
    fontSize: 11.5,
    fontWeight: '700',
  },
});
