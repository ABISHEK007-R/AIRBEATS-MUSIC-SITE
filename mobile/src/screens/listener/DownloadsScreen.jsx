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
  AcrylicCard,
  FluidPressable,
  LivingAmbientBackdrop,
} from '../../components/LivingFlowUI';
import { TrackRow } from '../../components/TrackRow';
import { useDownloads } from '../../context/DownloadContext';
import { useLibrary } from '../../context/LibraryContext';
import { usePlayer } from '../../context/PlayerContext';
import { useTheme } from '../../context/ThemeContext';
import { COLORS, RADII } from '../../theme/colors';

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
  } = useDownloads();
  const { isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { currentTrack, playTrack } = usePlayer();

  const downloadedTracks = useMemo(
    () => completedDownloads.map((rec) => rec.track).filter(Boolean),
    [completedDownloads]
  );

  const handlePlayAll = useCallback(() => {
    if (downloadedTracks.length > 0) {
      playTrack(downloadedTracks[0], downloadedTracks);
    }
  }, [downloadedTracks, playTrack]);

  const handleShuffle = useCallback(() => {
    if (downloadedTracks.length === 0) return;
    const shuffled = [...downloadedTracks].sort(() => Math.random() - 0.5);
    playTrack(shuffled[0], shuffled);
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
      <AcrylicCard elevated style={styles.heroCard}>
        <View style={styles.headerRow}>
          <View style={styles.dlBadgeIcon}>
            <Ionicons name="cloud-done" size={23} color={COLORS.ctaText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Downloads</Text>
            <Text style={styles.subtitle}>
              {downloadStats.completedCount}{' '}
              {downloadStats.completedCount === 1 ? 'song' : 'songs'} •{' '}
              {formatStorageSize(downloadStats.totalBytes)} offline
            </Text>
          </View>
          {downloadedTracks.length > 0 && (
            <TouchableOpacity style={styles.clearBtn} onPress={handleClearAll}>
              <Text style={styles.clearBtnText}>Clear</Text>
            </TouchableOpacity>
          )}
        </View>

        {downloadedTracks.length > 0 && (
          <View style={styles.actionBar}>
            <FluidPressable style={styles.playAllBtn} onPress={handlePlayAll}>
              <Ionicons name="play" size={16} color={COLORS.ctaText} />
              <Text style={styles.playAllText}>Play Offline</Text>
            </FluidPressable>
            <FluidPressable style={styles.shuffleBtn} onPress={handleShuffle}>
              <Ionicons name="shuffle" size={17} color={COLORS.text} />
              <Text style={styles.shuffleText}>Shuffle</Text>
            </FluidPressable>
          </View>
        )}
      </AcrylicCard>

      {activeDownloads.length > 0 && (
        <AcrylicCard style={styles.queueCard}>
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
        </AcrylicCard>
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
          <AcrylicCard style={styles.emptyBox}>
            <Ionicons name="arrow-down-circle-outline" size={34} color={COLORS.syncAccent} />
            <Text style={styles.emptyTitle}>No offline songs yet</Text>
            <Text style={styles.emptySub}>
              Tap the download icon on any track or "Download Missing" inside a playlist to listen anywhere without internet.
            </Text>
            {navigation && (
              <FluidPressable
                style={styles.exploreBtn}
                onPress={() => navigation.navigate('Home')}
              >
                <Text style={styles.exploreBtnText}>Discover Songs</Text>
              </FluidPressable>
            )}
          </AcrylicCard>
        ) : null
      }
      renderItem={({ item, index }) => (
        <TrackRow
          track={item}
          rank={index + 1}
          isActive={currentTrack?.id === item.id}
          isFavorite={isFavorite(item.id)}
          onPlay={(t) => playTrack(t, downloadedTracks)}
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
      <LivingAmbientBackdrop variant="sync" />
      {innerContent}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  list: { paddingHorizontal: 14 },
  headerBlock: { gap: 12, paddingTop: 6, marginBottom: 10 },
  heroCard: { padding: 16, gap: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  dlBadgeIcon: {
    width: 50,
    height: 50,
    borderRadius: 15,
    backgroundColor: COLORS.syncAccent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: COLORS.text, fontSize: 21, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 2 },
  clearBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.dangerMuted,
  },
  clearBtnText: { color: COLORS.danger, fontSize: 12, fontWeight: '700' },
  actionBar: { flexDirection: 'row', gap: 10 },
  playAllBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.pill,
    height: 44,
  },
  playAllText: { color: COLORS.ctaText, fontSize: 14, fontWeight: '700' },
  shuffleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    height: 44,
  },
  shuffleText: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  queueCard: { padding: 14, gap: 10 },
  sectionLabel: {
    color: COLORS.syncAccent,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  activeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgDeep,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  activeTitle: { color: COLORS.text, fontSize: 13.5, fontWeight: '700' },
  activeSub: { color: COLORS.textMuted, fontSize: 11.5 },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: { height: '100%', borderRadius: 2 },
  retryChip: {
    padding: 6,
    borderRadius: 12,
    backgroundColor: COLORS.primaryMuted,
  },
  emptyBox: {
    alignItems: 'center',
    marginTop: 24,
    padding: 26,
    gap: 8,
  },
  emptyTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700', marginTop: 4 },
  emptySub: { color: COLORS.textMuted, fontSize: 13.5, textAlign: 'center', lineHeight: 20 },
  exploreBtn: {
    marginTop: 10,
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.pill,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  exploreBtnText: { color: COLORS.ctaText, fontWeight: '700', fontSize: 13.5 },
});
