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
import { COLORS, MONO_FONT, RADII } from '../theme/colors';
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

  let syncBannerLabel = `${grantedQualityKbps || 320} KBPS STUDIO`;
  if (syncActive) {
    const pct = Math.min(100, Math.max(0, Math.round(Number(localSyncStatus?.downloadPct) || 0)));
    if (localSyncStatus?.readyState === 'DOWNLOADING') {
      syncBannerLabel = `BUFFERING ${pct}% • START AT 30%`;
    } else if (pct < 100) {
      syncBannerLabel = `SYNCED • BG CACHE ${pct}%`;
    } else if (readySummary?.totalCount > 1) {
      syncBannerLabel = `SYNCED • ${readySummary.readyCount}/${readySummary.totalCount} READY`;
    } else {
      syncBannerLabel = 'WI-FI SYNC ACTIVE';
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

        <View style={[styles.header, { borderBottomColor: colors.glassBorderSubtle }]}>
          <GlassPressable
            style={[styles.squareHeaderBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
            onPress={() => setNowPlayingOpen(false)}
          >
            <Ionicons name="chevron-down" size={20} color={colors.text} />
          </GlassPressable>

          <GlassPressable
            style={[
              styles.telemetryBadge,
              {
                backgroundColor: syncActive ? colors.syncMuted : colors.glassFill,
                borderColor: syncActive ? colors.syncBorder : colors.glassBorder,
              },
            ]}
            onPress={() => setSyncModalOpen(true)}
          >
            {syncActive && <View style={[styles.syncLed, { backgroundColor: colors.syncAccent }]} />}
            <Text style={[styles.headerLabel, { color: syncActive ? colors.syncAccent : colors.textMuted }]}>
              {syncBannerLabel}
            </Text>
          </GlassPressable>

          <View style={styles.headerActionGroup}>
            <GlassPressable
              style={[
                styles.squareHeaderBtn,
                { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
                showQueue && { backgroundColor: colors.primaryMuted, borderColor: colors.borderActive },
              ]}
              onPress={() => setShowQueue((prev) => !prev)}
            >
              <Ionicons
                name="list"
                size={18}
                color={showQueue ? colors.primaryGlow : colors.textMuted}
              />
            </GlassPressable>
            <GlassPressable
              style={[styles.squareHeaderBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
              onPress={() => setSyncModalOpen(true)}
            >
              <Ionicons
                name="radio"
                size={18}
                color={syncActive ? colors.syncAccent : colors.textMuted}
              />
            </GlassPressable>
            <GlassPressable
              style={[styles.squareHeaderBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
              onPress={() => {
                setNowPlayingOpen(false);
                openAddToPlaylist(currentTrack);
              }}
            >
              <Ionicons name="add" size={20} color={colors.text} />
            </GlassPressable>
          </View>
        </View>
        <HotspotSyncModal visible={syncModalOpen} onClose={() => setSyncModalOpen(false)} />

        {showQueue ? (
          <GlassSurface elevated style={styles.queueCard}>
            <View style={[styles.queueHeader, { borderBottomColor: colors.glassBorderSubtle }]}>
              <View>
                <Text style={[styles.queueOverline, { color: colors.primaryGlow }]}>
                  QUEUE // SAME-LANGUAGE ENGINE
                </Text>
                <Text style={[styles.queueTitle, { color: colors.text }]}>
                  Upcoming ({upcomingTracks.length})
                </Text>
              </View>
              <GlassPressable
                style={[styles.queueBackBox, { backgroundColor: colors.glassFillElevated, borderColor: colors.glassBorder }]}
                onPress={() => setShowQueue(false)}
              >
                <Text style={[styles.queueBackText, { color: colors.text }]}>DECK</Text>
              </GlassPressable>
            </View>

            <FlatList
              data={upcomingTracks}
              keyExtractor={(item, idx) => `${item.id}-${idx}`}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.queueListContent}
              ListEmptyComponent={
                <View style={styles.queueEmpty}>
                  <Ionicons name="musical-notes-outline" size={26} color={colors.textSubtle} />
                  <Text style={[styles.queueEmptyTitle, { color: colors.text }]}>Building upcoming queue...</Text>
                  <Text style={[styles.queueEmptySub, { color: colors.textMuted }]}>
                    Same-language tracks by this artist or matching mood will load here automatically.
                  </Text>
                </View>
              }
              renderItem={({ item, index }) => (
                <View
                  style={[
                    styles.queueItemRow,
                    { backgroundColor: colors.bgDeep, borderColor: colors.glassBorderSubtle },
                  ]}
                >
                  <TouchableOpacity
                    style={styles.queueItemMain}
                    onPress={() => {
                      playFromUpcoming(item);
                      setShowQueue(false);
                    }}
                    activeOpacity={0.78}
                  >
                    <Text style={[styles.queueIndex, { color: colors.textSubtle }]}>
                      {String(index + 1).padStart(2, '0')}
                    </Text>
                    {item.albumArtUrl ? (
                      <Image source={{ uri: item.albumArtUrl }} style={styles.queueArt} />
                    ) : (
                      <View style={[styles.queueArtFallback, { backgroundColor: colors.primaryMuted }]}>
                        <Ionicons name="musical-note" size={16} color={colors.primaryGlow} />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.queueItemTitle, { color: colors.text }]} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={[styles.queueItemMeta, { color: colors.textMuted }]} numberOfLines={1}>
                        {item.artistName} • {formatDurationMs(item.durationMs)}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  <View style={styles.queueItemActions}>
                    <TouchableOpacity
                      disabled={index === 0}
                      onPress={() => moveUpcomingTrack(item.id, 'up')}
                      style={{ opacity: index === 0 ? 0.3 : 1 }}
                    >
                      <Ionicons name="chevron-up" size={17} color={colors.textMuted} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      disabled={index === upcomingTracks.length - 1}
                      onPress={() => moveUpcomingTrack(item.id, 'down')}
                      style={{ opacity: index === upcomingTracks.length - 1 ? 0.3 : 1 }}
                    >
                      <Ionicons name="chevron-down" size={17} color={colors.textMuted} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => removeUpcomingTrack(item.id)}>
                      <Ionicons name="close" size={17} color={colors.danger} />
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            />
          </GlassSurface>
        ) : (
          <View style={styles.artworkStage}>
            <GlassSurface elevated style={styles.artworkFrame}>
              {currentTrack.albumArtUrl ? (
                <Image source={{ uri: currentTrack.albumArtUrl }} style={styles.artwork} />
              ) : (
                <View style={[styles.artworkFallback, { backgroundColor: colors.bgDeep }]}>
                  <Ionicons name="musical-notes" size={72} color={colors.primaryGlow} />
                </View>
              )}
            </GlassSurface>
          </View>
        )}

        <GlassSurface
          leftAccentColor={syncActive ? colors.syncAccent : colors.primaryGlow}
          style={styles.metaCard}
        >
          <View style={styles.metaMain}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
              {currentTrack.title}
            </Text>
            <Text style={[styles.artist, { color: colors.primaryGlow }]} numberOfLines={1}>
              {currentTrack.artistName}
            </Text>
            {currentTrack.albumName ? (
              <Text style={[styles.album, { color: colors.textSubtle }]} numberOfLines={1}>
                {currentTrack.albumName}
              </Text>
            ) : null}
          </View>
          <View style={styles.metaActionCol}>
            <GlassPressable
              style={[
                styles.dlActionBtn,
                { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
                isTrackDownloaded && { backgroundColor: colors.syncMuted, borderColor: colors.syncBorder },
              ]}
              disabled={isTrackDownloaded || isTrackDlBusy}
              onPress={() => downloadTrack(currentTrack).catch(() => {})}
            >
              <Ionicons
                name={isTrackDownloaded ? 'checkmark-done' : 'arrow-down'}
                size={15}
                color={isTrackDownloaded ? colors.syncAccent : colors.text}
              />
              <Text
                style={[
                  styles.dlActionText,
                  { color: isTrackDownloaded ? colors.syncAccent : colors.text },
                ]}
              >
                {isTrackDownloaded
                  ? 'SAVED'
                  : dlState.status === 'QUEUED'
                    ? 'QUEUE'
                    : dlState.status === 'DOWNLOADING'
                      ? `${dlState.progressPct}%`
                      : 'SAVE'}
              </Text>
            </GlassPressable>

            <GlassPressable
              style={[
                styles.heartBtn,
                { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
                liked && { backgroundColor: colors.favoriteMuted, borderColor: colors.favorite },
              ]}
              onPress={() => toggleFavorite(currentTrack)}
            >
              <Ionicons
                name={liked ? 'heart' : 'heart-outline'}
                size={19}
                color={liked ? colors.favorite : colors.textMuted}
              />
            </GlassPressable>
          </View>
        </GlassSurface>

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
                    backgroundColor: syncActive ? colors.syncAccent : colors.primaryGlow,
                  },
                ]}
              />
              <View
                style={[
                  styles.scrubberCap,
                  {
                    left: `${progressRatio * 100}%`,
                    backgroundColor: syncActive ? colors.syncAccent : colors.ctaBg,
                  },
                ]}
              />
            </View>
          </Pressable>

          <View style={styles.timeRow}>
            <Text style={[styles.timeText, { color: colors.textMuted }]}>
              {formatDurationSeconds(positionSec)}
            </Text>
            <Text style={[styles.timeText, { color: colors.textMuted }]}>
              {formatDurationSeconds(durationSec)}
            </Text>
          </View>
        </View>

        <View style={styles.transportConsole}>
          <GlassPressable
            style={[
              styles.ctrlBtn,
              { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
              shuffleEnabled && { backgroundColor: colors.primaryMuted, borderColor: colors.borderActive },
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
            style={[styles.ctrlBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
            onPress={() => seekTo(Math.max(0, positionSec - 15))}
          >
            <Text style={[styles.seekLabel, { color: colors.textMuted }]}>-15</Text>
          </GlassPressable>

          <GlassPressable
            style={[styles.ctrlBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
            onPress={skipPrevious}
          >
            <Ionicons name="play-skip-back" size={20} color={colors.text} />
          </GlassPressable>

          <GlassPressable
            style={[
              styles.mainPlayBtn,
              { backgroundColor: syncActive ? colors.syncAccent : colors.ctaBg },
            ]}
            onPress={togglePlayPause}
            scaleTo={0.96}
          >
            {isBuffering && !isPlaying ? (
              <ActivityIndicator size="small" color={colors.ctaText} />
            ) : (
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={26} color={colors.ctaText} />
            )}
          </GlassPressable>

          <GlassPressable
            style={[styles.ctrlBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
            onPress={skipNext}
          >
            <Ionicons name="play-skip-forward" size={20} color={colors.text} />
          </GlassPressable>

          <GlassPressable
            style={[styles.ctrlBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
            onPress={() => seekTo(Math.min(durationSec, positionSec + 15))}
          >
            <Text style={[styles.seekLabel, { color: colors.textMuted }]}>+15</Text>
          </GlassPressable>
        </View>

        <GlassPressable
          style={[
            styles.upNextStrip,
            { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
          ]}
          onPress={() => setShowQueue((p) => !p)}
        >
          <Text style={[styles.upNextCode, { color: colors.primaryGlow }]}>NEXT</Text>
          <Text style={[styles.upNextText, { color: colors.textMuted }]} numberOfLines={1}>
            {upcomingTracks[0]
              ? `(${upcomingTracks.length}) ${upcomingTracks[0].title}`
              : 'Auto-curating same-language queue...'}
          </Text>
          <Ionicons
            name={showQueue ? 'chevron-down' : 'chevron-up'}
            size={15}
            color={colors.textMuted}
          />
        </GlassPressable>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: 20,
    justifyContent: 'space-between',
    paddingBottom: 22,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  squareHeaderBtn: {
    width: 38,
    height: 38,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActionGroup: {
    flexDirection: 'row',
    gap: 9,
  },
  telemetryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 36,
    borderRadius: RADII.control,
  },
  syncLed: { width: 6, height: 6, borderRadius: RADII.xs },
  headerLabel: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  artworkStage: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  artworkFrame: {
    padding: 4,
    borderRadius: RADII.card,
  },
  artwork: {
    width: 280,
    height: 280,
    borderRadius: RADII.tile,
  },
  artworkFallback: {
    width: 280,
    height: 280,
    borderRadius: RADII.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueCard: {
    flex: 1,
    marginVertical: 10,
    padding: 12,
    gap: 10,
  },
  queueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  queueOverline: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1,
  },
  queueTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginTop: 2,
  },
  queueBackBox: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.control,
  },
  queueBackText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '800',
  },
  queueListContent: { gap: 6, paddingBottom: 8 },
  queueEmpty: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
    gap: 8,
  },
  queueEmptyTitle: { fontSize: 15, fontWeight: '700' },
  queueEmptySub: { fontSize: 12.5, textAlign: 'center', lineHeight: 18 },
  queueItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.tile,
    padding: 8,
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
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
  },
  queueArt: { width: 36, height: 36, borderRadius: RADII.xs },
  queueArtFallback: {
    width: 36,
    height: 36,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueItemTitle: { fontSize: 13, fontWeight: '700' },
  queueItemMeta: { fontSize: 11, marginTop: 1 },
  queueItemActions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: 4 },
  metaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingRight: 14,
    paddingLeft: 17,
    gap: 14,
  },
  metaMain: { flex: 1 },
  title: {
    fontSize: 19.5,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  artist: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 3,
  },
  album: {
    fontSize: 11.5,
    marginTop: 2,
  },
  metaActionCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dlActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: RADII.control,
    borderWidth: 1,
  },
  dlActionText: {
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '800',
  },
  heartBtn: {
    width: 38,
    height: 38,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressSection: { gap: 4 },
  scrubberHitArea: { paddingVertical: 10 },
  progressTrack: {
    height: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    position: 'relative',
    justifyContent: 'center',
  },
  progressFill: { height: '100%' },
  scrubberCap: {
    position: 'absolute',
    marginLeft: -5,
    width: 10,
    height: 16,
    borderRadius: RADII.xs,
  },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  timeText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  transportConsole: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 9,
  },
  ctrlBtn: {
    width: 44,
    height: 46,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seekLabel: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '800',
  },
  mainPlayBtn: {
    flex: 1,
    height: 50,
    borderRadius: RADII.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upNextStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  upNextCode: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  upNextText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
});
