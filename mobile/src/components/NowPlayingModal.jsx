import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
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
import { COLORS, MONO_FONT, RADII, SERIF_FONT } from '../theme/colors';
import { formatDurationMs, formatDurationSeconds } from '../utils/formatDuration';

const SPECTRUM_BAR_COUNT = 36;
const BAR_FACTORS = Array.from({ length: SPECTRUM_BAR_COUNT }, (_, i) =>
  0.42 + Math.abs(Math.sin(i * 0.72)) * 0.58
);

function AudioSpectrumRing({ isPlaying, accentColor, borderColor, children }) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isPlaying) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isPlaying, pulse]);

  const ringScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.985, 1.022],
  });

  return (
    <View style={styles.ringStage}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.spectrumHalo,
          { borderColor, transform: [{ scale: ringScale }] },
        ]}
      >
        {BAR_FACTORS.map((factor, idx) => {
          const deg = (idx * 360) / SPECTRUM_BAR_COUNT;
          const barLen = isPlaying ? Math.round(7 + factor * 11) : Math.round(5 + factor * 4);
          return (
            <View
              key={`bar-${idx}`}
              style={[
                styles.spectrumArm,
                { transform: [{ rotate: `${deg}deg` }] },
              ]}
            >
              <View
                style={[
                  styles.spectrumBar,
                  {
                    height: barLen,
                    backgroundColor: accentColor,
                    opacity: isPlaying ? 0.35 + factor * 0.55 : 0.22,
                  },
                ]}
              />
            </View>
          );
        })}
      </Animated.View>
      {children}
    </View>
  );
}

function buildLyricCadenceLines(track, upcomingTracks, positionSec, durationSec) {
  if (!track) return { prev: '', current: '', next: '' };
  if (Array.isArray(track.lyricsLines) && track.lyricsLines.length >= 3) {
    const ratio = durationSec > 0 ? positionSec / durationSec : 0;
    const activeIdx = Math.min(
      track.lyricsLines.length - 1,
      Math.max(0, Math.floor(ratio * track.lyricsLines.length))
    );
    return {
      prev: track.lyricsLines[activeIdx - 1] || `${track.artistName}`,
      current: track.lyricsLines[activeIdx] || track.title,
      next: track.lyricsLines[activeIdx + 1] || (upcomingTracks[0]?.title ? `Next: ${upcomingTracks[0].title}` : '—'),
    };
  }

  const mood = track.mood || track.genre || 'Studio Playback';
  const albumTag = track.albumName || `${mood} Session`;
  const nextTitle = upcomingTracks[0]?.title ? `Up Next • ${upcomingTracks[0].title}` : `${mood} • Full Track`;

  if (durationSec > 0 && positionSec / durationSec > 0.55) {
    return {
      prev: `${albumTag}`,
      current: `${track.title} — ${track.artistName}`,
      next: nextTitle,
    };
  }
  return {
    prev: `${mood} • ${formatDurationMs(track.durationMs)}`,
    current: `${track.title} — ${track.artistName}`,
    next: nextTitle,
  };
}

export function NowPlayingModal() {
  const { colors } = useTheme();
  const {
    currentTrack,
    upcomingTracks,
    isPlaying,
    shuffleEnabled,
    repeatMode,
    toggleShuffle,
    cycleRepeatMode,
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
  const { isHosting, isClientConnected, localSyncStatus, readySummary, connectedPeers } = useGroupSync();

  const [barWidth, setBarWidth] = useState(0);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [showQueue, setShowQueue] = useState(false);

  const lyrics = useMemo(
    () => buildLyricCadenceLines(currentTrack, upcomingTracks, positionSec, durationSec),
    [currentTrack, upcomingTracks, positionSec, durationSec]
  );

  if (!currentTrack) return null;

  const progressRatio = durationSec > 0 ? Math.min(1, Math.max(0, positionSec / durationSec)) : 0;
  const liked = isFavorite(currentTrack.id);
  const dlState = getTrackDownloadState(currentTrack);
  const isTrackDownloaded = dlState.status === 'DOWNLOADED';
  const isTrackDlBusy = dlState.status === 'DOWNLOADING' || dlState.status === 'QUEUED';
  const syncActive = isHosting || isClientConnected;

  let syncBannerLabel = `${grantedQualityKbps || 320} KBPS STUDIO`;
  let deviceFooterLabel = 'Solo Device • Ready to Sync';
  if (syncActive) {
    const pct = Math.min(100, Math.max(0, Math.round(Number(localSyncStatus?.downloadPct) || 0)));
    const devCount = (connectedPeers?.size || 0) + 1;
    deviceFooterLabel = `${devCount} Synced Devices`;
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

  const repeatLabel =
    repeatMode === 'one' ? 'REPEAT ONE' : repeatMode === 'all' ? 'REPEAT ALL' : 'REPEAT OFF';
  const repeatActive = repeatMode !== 'off';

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
            <Ionicons name="chevron-down" size={19} color={colors.text} />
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
                size={17}
                color={showQueue ? colors.primaryGlow : colors.textMuted}
              />
            </GlassPressable>
            <GlassPressable
              style={[styles.squareHeaderBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
              onPress={() => setSyncModalOpen(true)}
            >
              <Ionicons
                name="radio"
                size={17}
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
              <Ionicons name="add" size={19} color={colors.text} />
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
            <AudioSpectrumRing
              isPlaying={isPlaying}
              accentColor={syncActive ? colors.syncAccent : colors.primary}
              borderColor={syncActive ? colors.syncBorder : colors.glassBorder}
            >
              <View
                style={[
                  styles.vinylPlatterRing,
                  {
                    backgroundColor: colors.vinylBlack || '#0D0C0B',
                    borderColor: colors.glassBorder,
                  },
                ]}
              >
                <View
                  style={[
                    styles.vinylGrooveOuter,
                    { borderColor: colors.vinylGroove || colors.glassBorderSubtle },
                  ]}
                />
                <View
                  style={[
                    styles.vinylGrooveInner,
                    { borderColor: syncActive ? colors.syncBorder : colors.primaryMuted },
                  ]}
                />
              </View>
              <GlassSurface elevated style={styles.artworkFrame}>
                {currentTrack.albumArtUrl ? (
                  <Image source={{ uri: currentTrack.albumArtUrl }} style={styles.artwork} />
                ) : (
                  <View style={[styles.artworkFallback, { backgroundColor: colors.bgDeep }]}>
                    <Ionicons name="musical-notes" size={56} color={colors.primary} />
                  </View>
                )}
              </GlassSurface>
            </AudioSpectrumRing>
          </View>
        )}

        <GlassSurface
          leftAccentColor={syncActive ? colors.syncAccent : colors.primaryGlow}
          style={styles.metaCard}
        >
          <View style={styles.metaMain}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
              {currentTrack.title}
            </Text>
            <Text style={[styles.artist, { color: colors.primaryGlow }]} numberOfLines={1}>
              {currentTrack.artistName}{currentTrack.albumName ? ` • ${currentTrack.albumName}` : ''}
            </Text>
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
                size={14}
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
                    ? 'Q'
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
                size={18}
                color={liked ? colors.favorite : colors.textMuted}
              />
            </GlassPressable>
          </View>
        </GlassSurface>

        <View
          style={[
            styles.lyricsPanel,
            { backgroundColor: colors.glassFill, borderColor: colors.glassBorderSubtle },
          ]}
        >
          <Text style={[styles.lyricMuted, { color: colors.textSubtle }]} numberOfLines={1}>
            {lyrics.prev}
          </Text>
          <Text style={[styles.lyricActive, { color: colors.text }]} numberOfLines={1}>
            {lyrics.current}
          </Text>
          <Text style={[styles.lyricMuted, { color: colors.textSubtle }]} numberOfLines={1}>
            {lyrics.next}
          </Text>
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
            <Text style={[styles.repeatStatusHint, { color: repeatActive ? colors.primaryGlow : colors.textSubtle }]}>
              {repeatLabel}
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
            style={[
              styles.ctrlBtn,
              { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
              repeatActive && { backgroundColor: colors.primaryMuted, borderColor: colors.borderActive },
            ]}
            onPress={cycleRepeatMode}
            accessibilityLabel={`Repeat mode ${repeatMode}`}
          >
            <Ionicons
              name="repeat"
              size={18}
              color={repeatActive ? colors.primaryGlow : colors.textMuted}
            />
            {repeatMode === 'one' && (
              <View style={[styles.repeatOneBadge, { backgroundColor: colors.primaryGlow }]}>
                <Text style={[styles.repeatOneText, { color: colors.ctaText }]}>1</Text>
              </View>
            )}
            {repeatMode === 'all' && (
              <View style={[styles.repeatAllDot, { backgroundColor: colors.primaryGlow }]} />
            )}
          </GlassPressable>
        </View>

        <View style={styles.footerBarRow}>
          <GlassPressable
            style={[
              styles.footerDeviceBtn,
              {
                backgroundColor: syncActive ? colors.syncMuted : colors.glassFill,
                borderColor: syncActive ? colors.syncBorder : colors.glassBorder,
              },
            ]}
            onPress={() => setSyncModalOpen(true)}
          >
            <Ionicons
              name="radio"
              size={14}
              color={syncActive ? colors.syncAccent : colors.textMuted}
            />
            <Text
              style={[styles.footerBtnText, { color: syncActive ? colors.syncAccent : colors.textMuted }]}
              numberOfLines={1}
            >
              {deviceFooterLabel}
            </Text>
          </GlassPressable>

          <GlassPressable
            style={[
              styles.footerQueueBtn,
              { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
            ]}
            onPress={() => setShowQueue((p) => !p)}
          >
            <Text style={[styles.upNextCode, { color: colors.primaryGlow }]}>UP NEXT</Text>
            <Text style={[styles.footerBtnText, { color: colors.text }]} numberOfLines={1}>
              ({upcomingTracks.length})
            </Text>
            <Ionicons
              name={showQueue ? 'chevron-down' : 'chevron-up'}
              size={14}
              color={colors.textMuted}
            />
          </GlassPressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: 16,
    justifyContent: 'space-between',
    paddingBottom: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  squareHeaderBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActionGroup: {
    flexDirection: 'row',
    gap: 5,
  },
  telemetryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 34,
    borderRadius: RADII.control,
  },
  syncLed: { width: 6, height: 6, borderRadius: RADII.xs },
  headerLabel: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  artworkStage: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  ringStage: {
    width: 248,
    height: 248,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  spectrumHalo: {
    position: 'absolute',
    width: 244,
    height: 244,
    borderRadius: 122,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spectrumArm: {
    position: 'absolute',
    width: 244,
    height: 244,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  spectrumBar: {
    width: 2.5,
    borderRadius: 1,
    marginTop: 2,
  },
  artworkFrame: {
    padding: 4,
    borderRadius: RADII.card,
  },
  vinylPlatterRing: {
    position: 'absolute',
    width: 218,
    height: 218,
    borderRadius: 109,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vinylGrooveOuter: {
    position: 'absolute',
    width: 204,
    height: 204,
    borderRadius: 102,
    borderWidth: 1,
  },
  vinylGrooveInner: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 1,
  },
  artwork: {
    width: 168,
    height: 168,
    borderRadius: RADII.tile,
  },
  artworkFallback: {
    width: 168,
    height: 168,
    borderRadius: RADII.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueCard: {
    flex: 1,
    marginVertical: 8,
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
    paddingHorizontal: 11,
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
  queueItemActions: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 4 },
  metaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingRight: 11,
    paddingLeft: 14,
    gap: 10,
  },
  metaMain: { flex: 1 },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  artist: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  metaActionCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dlActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    height: 34,
    borderRadius: RADII.control,
    borderWidth: 1,
  },
  dlActionText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '800',
  },
  heartBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lyricsPanel: {
    borderWidth: 1,
    borderRadius: RADII.tile,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 3,
    alignItems: 'center',
  },
  lyricMuted: {
    fontSize: 11,
    fontWeight: '500',
  },
  lyricActive: {
    fontSize: 13,
    fontWeight: '800',
  },
  progressSection: { gap: 3 },
  scrubberHitArea: { paddingVertical: 8 },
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
    height: 15,
    borderRadius: RADII.xs,
  },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timeText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  repeatStatusHint: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  transportConsole: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  ctrlBtn: {
    width: 44,
    height: 44,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  mainPlayBtn: {
    flex: 1,
    maxWidth: 116,
    height: 48,
    borderRadius: RADII.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repeatOneBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 13,
    height: 13,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repeatOneText: {
    fontFamily: MONO_FONT,
    fontSize: 8.5,
    fontWeight: '900',
  },
  repeatAllDot: {
    position: 'absolute',
    bottom: 4,
    width: 6,
    height: 2.5,
  },
  footerBarRow: {
    flexDirection: 'row',
    gap: 6,
  },
  footerDeviceBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 10,
    height: 36,
  },
  footerQueueBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 10,
    height: 36,
  },
  upNextCode: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  footerBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    flexShrink: 1,
  },
});
