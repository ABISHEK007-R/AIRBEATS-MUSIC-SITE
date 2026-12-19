import React, { useCallback, useMemo } from 'react';
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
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
import { TrackRow } from '../../components/TrackRow';
import { useDownloads } from '../../context/DownloadContext';
import { useLibrary } from '../../context/LibraryContext';
import { usePlayer } from '../../context/PlayerContext';
import { useTheme } from '../../context/ThemeContext';
import { COLORS, MONO_FONT, RADII } from '../../theme/colors';

function formatStorageSize(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024 * 1024) return `${Math.max(0, Math.round(num / 1024))} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

export function DownloadsScreen({ navigation, embedded = false }) {
  const { colors } = useTheme();
  const {
    completedDownloads,
    activeDownloads,
    downloadStats,
    removeDownload,
    clearAllDownloads,
    downloadTrack,
    isOffline,
    getMissingPlaylistInfo,
    downloadMissingPlaylist,
  } = useDownloads();
  const { playlists, favorites, isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { currentTrack, playTrack } = usePlayer();

  const downloadedTracks = useMemo(
    () => completedDownloads.map((rec) => rec.track).filter(Boolean),
    [completedDownloads]
  );

  const libraryMissingPool = useMemo(() => {
    const merged = [...favorites];
    for (const pl of playlists || []) {
      for (const entry of pl?.tracks || []) {
        if (entry?.track) merged.push(entry.track);
      }
    }
    return merged;
  }, [favorites, playlists]);

  const missingLibraryInfo = useMemo(
    () => getMissingPlaylistInfo({ tracks: libraryMissingPool }),
    [getMissingPlaylistInfo, libraryMissingPool]
  );
  const missingLibraryCount = missingLibraryInfo.missingTracks.length;

  const handleDownloadMissingAll = useCallback(async () => {
    if (missingLibraryCount === 0) {
      Alert.alert('All Caught Up', 'Every song from your playlists and favorites is already downloaded.');
      return;
    }
    if (isOffline) {
      Alert.alert('Offline', 'Connect to the internet to download missing tracks.');
      return;
    }
    try {
      const stats = await downloadMissingPlaylist({ tracks: libraryMissingPool });
      Alert.alert(
        'Downloads Queued',
        `Queued ${stats.queuedCount} missing ${stats.queuedCount === 1 ? 'song' : 'songs'} (${stats.skippedDownloadedCount} already offline).`
      );
    } catch (err) {
      Alert.alert('Download Notice', err?.message || 'Unable to queue missing tracks right now.');
    }
  }, [missingLibraryCount, isOffline, downloadMissingPlaylist, libraryMissingPool]);

  const handlePlayAll = useCallback(() => {
    if (downloadedTracks.length > 0) {
      playTrack(downloadedTracks[0], downloadedTracks, {
        source: 'offline-downloads',
        offlineOnly: true,
      });
    }
  }, [downloadedTracks, playTrack]);

  const handleShuffle = useCallback(() => {
    if (downloadedTracks.length === 0) return;
    playTrack(downloadedTracks[0], downloadedTracks, {
      shuffle: true,
      source: 'offline-downloads',
      offlineOnly: true,
    });
  }, [downloadedTracks, playTrack]);

  const handleRemoveSingle = useCallback(
    (track) => {
      Alert.alert(
        'Remove Offline Song',
        `Delete offline file for "${track.title}"?`,
        [
          { text: 'Keep', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => removeDownload(track).catch(() => {}),
          },
        ]
      );
    },
    [removeDownload]
  );

  const handleClearAll = useCallback(() => {
    Alert.alert(
      'Clear Offline Library',
      `Remove all ${downloadStats.completedCount} downloaded songs from device storage?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: () => clearAllDownloads().catch(() => {}),
        },
      ]
    );
  }, [downloadStats.completedCount, clearAllDownloads]);

  const listHeader = (
    <View style={styles.headerBlock}>
      <GlassSurface elevated leftAccentColor={COLORS.syncAccent} style={styles.heroCard}>
        <View style={styles.headerRow}>
          <View style={styles.dlBadgeIcon}>
            <Ionicons name="cloud-done" size={23} color={COLORS.ctaText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Offline Storage</Text>
            <Text style={styles.subtitle}>
              {formatStorageSize(downloadStats.totalBytes)} used • Offline Ready ({downloadStats.completedCount})
            </Text>
          </View>
          <GlassPressable
            style={[
              styles.dlMissingBtn,
              {
                backgroundColor: missingLibraryCount > 0 ? colors.primaryMuted : colors.surface,
                borderColor: missingLibraryCount > 0 ? colors.borderActive : colors.glassBorder,
              },
            ]}
            onPress={handleDownloadMissingAll}
          >
            <Text style={[styles.dlMissingText, { color: missingLibraryCount > 0 ? colors.primaryGlow : colors.textMuted }]}>
              {missingLibraryCount > 0 ? `Download Missing (${missingLibraryCount})` : 'Download Missing'}
            </Text>
          </GlassPressable>
          {downloadedTracks.length > 0 && (
            <TouchableOpacity style={styles.clearBtn} onPress={handleClearAll}>
              <Text style={styles.clearBtnText}>Clear</Text>
            </TouchableOpacity>
          )}
        </View>

        {downloadedTracks.length > 0 && (
          <View style={styles.actionBar}>
            <GlassPressable style={[styles.playAllBtn, { backgroundColor: colors.ctaBg }]} onPress={handlePlayAll}>
              <Ionicons name="play" size={16} color={colors.ctaText} />
              <Text style={[styles.playAllText, { color: colors.ctaText }]}>Play Offline</Text>
            </GlassPressable>
            <GlassPressable style={[styles.shuffleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={handleShuffle}>
              <Ionicons name="shuffle" size={17} color={colors.text} />
              <Text style={[styles.shuffleText, { color: colors.text }]}>Shuffle</Text>
            </GlassPressable>
          </View>
        )}
      </GlassSurface>

      {activeDownloads.length > 0 && (
        <GlassSurface style={styles.queueCard}>
          <Text style={styles.sectionLabel}>
            ACTIVE & QUEUED ({activeDownloads.length})
          </Text>
          {activeDownloads.map((item) => (
            <View key={item.key} style={styles.activeRow}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.activeTitle} numberOfLines={1}>
                  {item.track?.title || 'Track'}
                </Text>
                <Text style={styles.activeSub} numberOfLines={1}>
                  {item.status === 'FAILED'
                    ? item.error || 'Download failed'
                    : item.status === 'QUEUED'
                      ? 'Queued cleanly'
                      : `Downloading ${item.progressPct}%`}
                </Text>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${item.progressPct || 0}%`,
                        backgroundColor:
                          item.status === 'FAILED' ? COLORS.danger : COLORS.syncAccent,
                      },
                    ]}
                  />
                </View>
              </View>

              {item.status === 'FAILED' && (
                <TouchableOpacity
                  style={styles.retryChip}
                  onPress={() => downloadTrack(item.track).catch(() => {})}
                >
                  <Ionicons name="refresh" size={15} color={COLORS.primaryGlow} />
                </TouchableOpacity>
              )}

              <TouchableOpacity
                onPress={() => removeDownload(item.key).catch(() => {})}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close-circle-outline" size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>
          ))}
        </GlassSurface>
      )}
    </View>
  );

  const innerContent = (
    <FlatList
      data={downloadedTracks}
      keyExtractor={(item, idx) => `${item.id}-${idx}`}
      initialNumToRender={12}
      maxToRenderPerBatch={10}
      windowSize={5}
      removeClippedSubviews
      contentContainerStyle={[
        styles.list,
        { paddingBottom: currentTrack ? 172 : 108 },
      ]}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={
        activeDownloads.length === 0 ? (
          <GlassSurface style={styles.emptyBox}>
            <Ionicons name="arrow-down-circle-outline" size={34} color={COLORS.syncAccent} />
            <Text style={styles.emptyTitle}>No offline songs yet</Text>
            <Text style={styles.emptySub}>
              Tap the download icon on any track or "Download Missing" inside a playlist to listen anywhere without internet.
            </Text>
            {navigation && (
              <GlassPressable
                style={styles.exploreBtn}
                onPress={() => navigation.navigate('Home')}
              >
                <Text style={styles.exploreBtnText}>Discover Songs</Text>
              </GlassPressable>
            )}
          </GlassSurface>
        ) : null
      }
      renderItem={({ item, index }) => (
        <TrackRow
          track={item}
          rank={index + 1}
          isActive={currentTrack?.id === item.id}
          isFavorite={isFavorite(item.id)}
          onPlay={(t) =>
            playTrack(t, downloadedTracks, {
              source: 'offline-downloads',
              offlineOnly: true,
            })
          }
          onToggleFavorite={toggleFavorite}
          onAddToPlaylist={openAddToPlaylist}
          onRemoveDownload={handleRemoveSingle}
        />
      )}
    />
  );

  if (embedded) {
    return innerContent;
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['left', 'right']}>
      <GlassBackdrop variant="sync" />
      {innerContent}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  list: { paddingHorizontal: 14 },
  headerBlock: { gap: 12, paddingTop: 8, marginBottom: 10 },
  heroCard: { paddingVertical: 14, paddingRight: 14, paddingLeft: 17, gap: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dlBadgeIcon: {
    width: 44,
    height: 44,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.syncAccent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: COLORS.text, fontSize: 19, fontWeight: '800', letterSpacing: -0.3 },
  subtitle: { fontFamily: MONO_FONT, color: COLORS.textMuted, fontSize: 10.5, marginTop: 2 },
  clearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.control,
    backgroundColor: COLORS.dangerMuted,
    borderWidth: 1,
    borderColor: COLORS.danger,
  },
  clearBtnText: { fontFamily: MONO_FONT, color: COLORS.danger, fontSize: 10.5, fontWeight: '800' },
  dlMissingBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.control,
    borderWidth: 1,
  },
  dlMissingText: { fontFamily: MONO_FONT, fontSize: 10, fontWeight: '800' },
  actionBar: { flexDirection: 'row', gap: 7 },
  playAllBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.control,
    height: 39,
  },
  playAllText: { fontFamily: MONO_FONT, color: COLORS.ctaText, fontSize: 11.5, fontWeight: '800' },
  shuffleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.control,
    height: 39,
  },
  shuffleText: { fontFamily: MONO_FONT, color: COLORS.text, fontSize: 11.5, fontWeight: '700' },
  queueCard: { padding: 12, gap: 10 },
  sectionLabel: {
    fontFamily: MONO_FONT,
    color: COLORS.syncAccent,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  activeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  activeTitle: { color: COLORS.text, fontSize: 13.5, fontWeight: '700' },
  activeSub: { fontFamily: MONO_FONT, color: COLORS.textMuted, fontSize: 10.5 },
  progressTrack: {
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: { height: '100%' },
  retryChip: {
    padding: 6,
    borderRadius: RADII.control,
    backgroundColor: COLORS.primaryMuted,
  },
  emptyBox: {
    alignItems: 'center',
    marginTop: 24,
    padding: 24,
    gap: 8,
  },
  emptyTitle: { color: COLORS.text, fontSize: 16.5, fontWeight: '700', marginTop: 4 },
  emptySub: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  exploreBtn: {
    marginTop: 10,
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.control,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  exploreBtnText: { fontFamily: MONO_FONT, color: COLORS.ctaText, fontWeight: '800', fontSize: 12 },
});
