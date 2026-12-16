import React, { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { HotspotSyncModal } from './HotspotSyncModal';
import {
  GlassBackdrop,
  GlassPressable,
  GlassSurface,
} from './PureGlassUI';
import { useDownloads } from '../context/DownloadContext';
import { useGroupSync } from '../context/GroupSyncContext';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer, usePlayerProgress } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { COLORS, GLASS_SHADOWS, RADII } from '../theme/colors';
import { formatDurationMs, formatDurationSeconds } from '../utils/formatDuration';

export function NowPlayingModal() {
  const { colors } = useTheme();
  const {
    currentTrack,
    upcomingTracks,
    isPlaying,
    shuffleEnabled,
    toggleShuffle,
    grantedQualityKbps,
    nowPlayingOpen,
    setNowPlayingOpen,
    playFromUpcoming,
    removeUpcomingTrack,
    moveUpcomingTrack,
    togglePlayPause,
    skipNext,
    skipPrevious,
    seekTo,
  } = usePlayer();
  const { positionSec, durationSec, isBuffering } = usePlayerProgress();
  const { isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { getTrackDownloadState, downloadTrack } = useDownloads();
  const { isHosting, isClientConnected, localSyncStatus, readySummary } = useGroupSync();

  const [barWidth, setBarWidth] = useState(0);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [showQueue, setShowQueue] = useState(false);

  if (!currentTrack) return null;

  const progressRatio = durationSec > 0 ? Math.min(1, Math.max(0, positionSec / durationSec)) : 0;
  const liked = isFavorite(currentTrack.id);
  const dlState = getTrackDownloadState(currentTrack);
  const isTrackDownloaded = dlState.status === 'DOWNLOADED';
  const isTrackDlBusy = dlState.status === 'DOWNLOADING' || dlState.status === 'QUEUED';
  const syncActive = isHosting || isClientConnected;

  let syncBannerLabel = `${grantedQualityKbps || 320} kbps Audio`;
  if (syncActive) {
    const pct = Math.min(100, Math.max(0, Math.round(Number(localSyncStatus?.downloadPct) || 0)));
    if (localSyncStatus?.readyState === 'DOWNLOADING') {
      syncBannerLabel = `Buffering ${pct}% (Starts at 30%)`;
    } else if (pct < 100) {
      syncBannerLabel = `Synced • Background ${pct}%`;
    } else if (readySummary?.totalCount > 1) {
      syncBannerLabel = `Synced • ${readySummary.readyCount}/${readySummary.totalCount} Ready`;
    } else {
      syncBannerLabel = 'Wi-Fi Sync Active';
    }
  }

  const handleScrub = (evt) => {
    if (!barWidth || durationSec <= 0) return;
    const x = evt.nativeEvent?.locationX ?? 0;
    const ratio = Math.min(1, Math.max(0, x / barWidth));
    seekTo(ratio * durationSec);
  };

  return (
    <Modal visible={nowPlayingOpen} animationType="slide" presentationStyle="fullScreen">
      <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={['top', 'bottom', 'left', 'right']}>
        <GlassBackdrop variant={syncActive ? 'sync' : 'default'} />

        <View style={styles.header}>
          <GlassPressable style={styles.headerBtn} onPress={() => setNowPlayingOpen(false)}>
            <Ionicons name="chevron-down" size={22} color={COLORS.text} />
          </GlassPressable>

          <GlassPressable
            style={[styles.statusChip, syncActive && { borderColor: COLORS.syncBorder }]}
            onPress={() => setSyncModalOpen(true)}
          >
            {syncActive && <View style={styles.syncDot} />}
            <Text style={[styles.headerLabel, syncActive && { color: COLORS.syncAccent }]}>
              {syncBannerLabel}
            </Text>
          </GlassPressable>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <GlassPressable
              style={[styles.headerBtn, showQueue && styles.headerBtnActive]}
              onPress={() => setShowQueue((prev) => !prev)}
            >
              <Ionicons
                name="list"
                size={19}
                color={showQueue ? COLORS.primaryGlow : COLORS.textMuted}
              />
            </GlassPressable>
            <GlassPressable style={styles.headerBtn} onPress={() => setSyncModalOpen(true)}>
              <Ionicons
                name="radio"
                size={19}
                color={syncActive ? COLORS.syncAccent : COLORS.textMuted}
              />
            </GlassPressable>
            <GlassPressable
              style={styles.headerBtn}
              onPress={() => {
                setNowPlayingOpen(false);
                openAddToPlaylist(currentTrack);
              }}
            >
              <Ionicons name="add" size={21} color={COLORS.text} />
            </GlassPressable>
          </View>
        </View>
        <HotspotSyncModal visible={syncModalOpen} onClose={() => setSyncModalOpen(false)} />

        {showQueue ? (
          <GlassSurface elevated style={styles.queueCard}>
            <View style={styles.queueHeader}>
              <View>
                <Text style={styles.queueOverline}>SMART SAME-LANGUAGE QUEUE</Text>
                <Text style={styles.queueTitle}>
                  Upcoming Songs ({upcomingTracks.length})
                </Text>
              </View>
              <GlassPressable style={styles.queueBackPill} onPress={() => setShowQueue(false)}>
                <Text style={styles.queueBackText}>Player</Text>
              </GlassPressable>
            </View>

            <FlatList
              data={upcomingTracks}
              keyExtractor={(item, idx) => `${item.id}-${idx}`}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.queueListContent}
              ListEmptyComponent={
                <View style={styles.queueEmpty}>
                  <Ionicons name="musical-notes-outline" size={28} color={COLORS.textSubtle} />
                  <Text style={styles.queueEmptyTitle}>Building upcoming songs...</Text>
                  <Text style={styles.queueEmptySub}>
                    Related same-language tracks by this artist or mood will appear here automatically.
                  </Text>
                </View>
              }
              renderItem={({ item, index }) => (
                <View style={styles.queueItemRow}>
                  <TouchableOpacity
                    style={styles.queueItemMain}
                    onPress={() => {
                      playFromUpcoming(item);
                      setShowQueue(false);
                    }}
                    activeOpacity={0.78}
                  >
                    <Text style={styles.queueIndex}>{String(index + 1).padStart(2, '0')}</Text>
                    {item.albumArtUrl ? (
                      <Image source={{ uri: item.albumArtUrl }} style={styles.queueArt} />
                    ) : (
                      <View style={styles.queueArtFallback}>
                        <Ionicons name="musical-note" size={16} color={COLORS.primaryGlow} />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.queueItemTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={styles.queueItemMeta} numberOfLines={1}>
                        {item.artistName} • {formatDurationMs(item.durationMs)}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  <View style={styles.queueItemActions}>
                    <TouchableOpacity
                      disabled={index === 0}
                      onPress={() => moveUpcomingTrack(item.id, 'up')}
                      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                      style={{ opacity: index === 0 ? 0.3 : 1 }}
                    >
                      <Ionicons name="chevron-up" size={18} color={COLORS.textMuted} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      disabled={index === upcomingTracks.length - 1}
                      onPress={() => moveUpcomingTrack(item.id, 'down')}
                      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                      style={{ opacity: index === upcomingTracks.length - 1 ? 0.3 : 1 }}
                    >
                      <Ionicons name="chevron-down" size={18} color={COLORS.textMuted} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => removeUpcomingTrack(item.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                    >
                      <Ionicons name="close-circle-outline" size={18} color={COLORS.danger} />
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            />
          </GlassSurface>
        ) : (
          <View style={styles.artworkStage}>
            <GlassSurface elevated noPadding style={styles.artworkCard}>
              {currentTrack.albumArtUrl ? (
                <Image source={{ uri: currentTrack.albumArtUrl }} style={styles.artwork} />
              ) : (
                <View style={styles.artworkFallback}>
                  <Ionicons name="musical-notes" size={76} color={COLORS.primaryGlow} />
                </View>
              )}
            </GlassSurface>
          </View>
        )}

        <View style={styles.metaRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={2}>
              {currentTrack.title}
            </Text>
            <Text style={styles.artist} numberOfLines={1}>
              {currentTrack.artistName}
            </Text>
            {currentTrack.albumName ? (
              <Text style={styles.album} numberOfLines={1}>
                {currentTrack.albumName}
              </Text>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <GlassPressable
              style={[
                styles.dlActionBtn,
                isTrackDownloaded && styles.dlActionDone,
              ]}
              disabled={isTrackDownloaded || isTrackDlBusy}
              onPress={() => downloadTrack(currentTrack).catch(() => {})}
            >
              <Ionicons
                name={isTrackDownloaded ? 'checkmark-done' : 'arrow-down-circle-outline'}
                size={17}
                color={isTrackDownloaded ? COLORS.syncAccent : COLORS.text}
              />
              <Text
                style={[
                  styles.dlActionText,
                  isTrackDownloaded && { color: COLORS.syncAccent },
                ]}
              >
                {isTrackDownloaded
                  ? 'Downloaded'
                  : dlState.status === 'QUEUED'
                    ? 'Queued'
                    : dlState.status === 'DOWNLOADING'
                      ? `${dlState.progressPct}%`
                      : 'Save'}
              </Text>
            </GlassPressable>

            <GlassPressable
              style={[styles.heartBtn, liked && styles.heartBtnActive]}
              onPress={() => toggleFavorite(currentTrack)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons
                name={liked ? 'heart' : 'heart-outline'}
                size={22}
                color={liked ? COLORS.favorite : COLORS.textMuted}
              />
            </GlassPressable>
          </View>
        </View>

        <View style={styles.progressSection}>
          <Pressable
            onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
            onPress={handleScrub}
            style={styles.scrubberHitArea}
          >
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${progressRatio * 100}%`,
                    backgroundColor: syncActive ? COLORS.syncAccent : COLORS.primaryGlow,
                  },
                ]}
              />
              <View
                style={[
                  styles.scrubberThumb,
                  {
                    left: `${progressRatio * 100}%`,
                    backgroundColor: syncActive ? COLORS.syncAccent : COLORS.ctaBg,
                  },
                ]}
              />
            </View>
          </Pressable>

          <View style={styles.timeRow}>
            <Text style={styles.timeText}>{formatDurationSeconds(positionSec)}</Text>
            <Text style={styles.timeText}>{formatDurationSeconds(durationSec)}</Text>
          </View>
        </View>

        <View style={styles.controls}>
          <GlassPressable
            style={[
              styles.shuffleBtn,
              shuffleEnabled && {
                backgroundColor: colors.primaryMuted,
                borderColor: colors.borderActive,
              },
            ]}
            onPress={toggleShuffle}
            accessibilityLabel={shuffleEnabled ? 'Disable shuffle' : 'Enable shuffle'}
          >
            <Ionicons
              name="shuffle"
              size={18}
              color={shuffleEnabled ? colors.primaryGlow : colors.textMuted}
            />
          </GlassPressable>

          <GlassPressable
            style={styles.seekBtn}
            onPress={() => seekTo(Math.max(0, positionSec - 15))}
          >
            <Ionicons name="play-back-outline" size={16} color={COLORS.textMuted} />
            <Text style={styles.seekLabel}>15s</Text>
          </GlassPressable>

          <GlassPressable style={styles.skipBtn} onPress={skipPrevious}>
            <Ionicons name="play-skip-back" size={25} color={COLORS.text} />
          </GlassPressable>

          <GlassPressable
            style={[
              styles.playBtn,
              syncActive && { backgroundColor: COLORS.syncAccent },
            ]}
            onPress={togglePlayPause}
            scaleTo={0.93}
          >
            {isBuffering && !isPlaying ? (
              <ActivityIndicator size="large" color={COLORS.ctaText} />
            ) : (
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={30} color={COLORS.ctaText} />
            )}
          </GlassPressable>

          <GlassPressable style={styles.skipBtn} onPress={skipNext}>
            <Ionicons name="play-skip-forward" size={25} color={COLORS.text} />
          </GlassPressable>

          <GlassPressable
            style={styles.seekBtn}
            onPress={() => seekTo(Math.min(durationSec, positionSec + 15))}
          >
            <Text style={styles.seekLabel}>15s</Text>
            <Ionicons name="play-forward-outline" size={16} color={COLORS.textMuted} />
          </GlassPressable>
        </View>

        <GlassPressable style={styles.upNextStrip} onPress={() => setShowQueue((p) => !p)}>
          <Ionicons name="musical-notes" size={14} color={COLORS.primaryGlow} />
          <Text style={styles.upNextText} numberOfLines={1}>
            {upcomingTracks[0]
              ? `Up Next (${upcomingTracks.length}): ${upcomingTracks[0].title}`
              : 'Upcoming Song List (Auto-curating...)'}
          </Text>
          <Ionicons
            name={showQueue ? 'chevron-down' : 'chevron-up'}
            size={15}
            color={COLORS.textMuted}
          />
        </GlassPressable>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 24,
    justifyContent: 'space-between',
    paddingBottom: 28,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBtnActive: {
    backgroundColor: COLORS.primaryMuted,
    borderColor: COLORS.borderActive,
  },
  queueCard: {
    flex: 1,
    marginVertical: 10,
    padding: 14,
    gap: 10,
  },
  queueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  queueOverline: {
    color: COLORS.primaryGlow,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  queueTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '800',
  },
  queueBackPill: {
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  queueBackText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
  },
  queueListContent: {
    gap: 8,
    paddingBottom: 8,
  },
  queueEmpty: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 18,
    gap: 8,
  },
  queueEmptyTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
  },
  queueEmptySub: {
    color: COLORS.textMuted,
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  queueItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgDeep,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: 14,
    padding: 9,
    gap: 8,
  },
  queueItemMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  queueIndex: {
    width: 22,
    color: COLORS.textSubtle,
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  queueArt: {
    width: 38,
    height: 38,
    borderRadius: 9,
  },
  queueArtFallback: {
    width: 38,
    height: 38,
    borderRadius: 9,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueItemTitle: {
    color: COLORS.text,
    fontSize: 13.5,
    fontWeight: '700',
  },
  queueItemMeta: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    marginTop: 1,
  },
  queueItemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  upNextStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  upNextText: {
    flex: 1,
    color: COLORS.textMuted,
    fontSize: 12.5,
    fontWeight: '600',
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  syncDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.syncAccent },
  headerLabel: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  artworkStage: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 6,
  },
  artworkCard: {
    padding: 5,
    borderRadius: 24,
    ...GLASS_SHADOWS.glow,
  },
  artwork: {
    width: 274,
    height: 274,
    borderRadius: 18,
    backgroundColor: COLORS.surfaceElevated,
  },
  artworkFallback: {
    width: 274,
    height: 274,
    borderRadius: 18,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dlActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    height: 38,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dlActionDone: {
    backgroundColor: COLORS.syncMuted,
    borderColor: COLORS.syncBorder,
  },
  dlActionText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  title: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  artist: {
    color: COLORS.primaryGlow,
    fontSize: 15.5,
    fontWeight: '600',
    marginTop: 4,
  },
  album: {
    color: COLORS.textSubtle,
    fontSize: 12.5,
    marginTop: 2,
  },
  heartBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartBtnActive: {
    backgroundColor: COLORS.favoriteMuted,
    borderColor: 'rgba(255, 84, 120, 0.35)',
  },
  progressSection: {
    gap: 6,
  },
  scrubberHitArea: {
    paddingVertical: 12,
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    position: 'relative',
    justifyContent: 'center',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  scrubberThumb: {
    position: 'absolute',
    marginLeft: -7,
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  timeText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  shuffleBtn: {
    width: 38,
    height: 38,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seekBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADII.pill,
  },
  seekLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  skipBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtn: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: COLORS.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
    ...GLASS_SHADOWS.glow,
  },
});
