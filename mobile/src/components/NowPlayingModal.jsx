import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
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
  JewelButton,
} from './PureGlassUI';
import { useDownloads } from '../context/DownloadContext';
import { useGroupSync } from '../context/GroupSyncContext';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer, usePlayerProgress } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { lyricsService } from '../services/lyricsService';
import { MONO_FONT, RADII } from '../theme/colors';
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

function buildLyricCadenceLines(
  track,
  upcomingTracks,
  positionSec,
  durationSec,
  fetchedLyrics = null,
  activeLyricIdx = -1
) {
  if (!track) return { prev: '', current: '', next: '', hasRealLyrics: false, isSynced: false };

  const lines = fetchedLyrics?.lines;
  if (fetchedLyrics?.status === 'FOUND' && Array.isArray(lines) && lines.length > 0) {
    if (fetchedLyrics.isSynced) {
      const idx = activeLyricIdx >= 0 ? activeLyricIdx : 0;
      return {
        prev: idx > 0 ? lines[idx - 1].text : track.artistName,
        current: lines[idx]?.text || track.title,
        next:
          idx + 1 < lines.length
            ? lines[idx + 1].text
            : upcomingTracks[0]?.title
              ? `Next: ${upcomingTracks[0].title}`
              : '—',
        hasRealLyrics: true,
        isSynced: true,
      };
    }

    const ratio = durationSec > 0 ? Math.min(0.99, Math.max(0, positionSec / durationSec)) : 0;
    const estIdx = Math.min(lines.length - 1, Math.floor(ratio * lines.length));
    return {
      prev: estIdx > 0 ? lines[estIdx - 1].text : track.artistName,
      current: lines[estIdx]?.text || lines[0].text,
      next:
        estIdx + 1 < lines.length
          ? lines[estIdx + 1].text
          : upcomingTracks[0]?.title
            ? `Next: ${upcomingTracks[0].title}`
            : '—',
      hasRealLyrics: true,
      isSynced: false,
    };
  }

  const mood = track.mood || track.genre || 'Studio Playback';
  const albumTag = track.albumName || `${mood} Session`;
  const nextTitle = upcomingTracks[0]?.title
    ? `Up Next • ${upcomingTracks[0].title}`
    : `${mood} • Full Track`;

  if (durationSec > 0 && positionSec / durationSec > 0.55) {
    return {
      prev: `${albumTag}`,
      current: `${track.title} — ${track.artistName}`,
      next: nextTitle,
      hasRealLyrics: false,
      isSynced: false,
    };
  }
  return {
    prev: `${mood} • ${formatDurationMs(track.durationMs)}`,
    current: `${track.title} — ${track.artistName}`,
    next: nextTitle,
    hasRealLyrics: false,
    isSynced: false,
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
    activeQueueGenreLabel,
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
  const { isOffline, getTrackDownloadState, downloadTrack } = useDownloads();
  const { isHosting, isClientConnected, localSyncStatus, readySummary, connectedPeers } = useGroupSync();

  const [barWidth, setBarWidth] = useState(0);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState('DECK'); // 'DECK' | 'LYRICS' | 'QUEUE'
  const [lyricsState, setLyricsState] = useState({
    trackId: null,
    status: 'IDLE',
    isSynced: false,
    lines: [],
    source: null,
    cachedOffline: false,
  });

  const lyricsScrollRef = useRef(null);
  const manualLyricsScrollTsRef = useRef(0);

  const dlState = getTrackDownloadState(currentTrack);
  const isTrackDownloaded = dlState.status === 'DOWNLOADED';
  const isTrackDlBusy = dlState.status === 'DOWNLOADING' || dlState.status === 'QUEUED';

  const loadLyricsForActiveTrack = useCallback(
    async ({ forceRefresh = false } = {}) => {
      if (!currentTrack) return;
      const targetId = String(currentTrack.id);
      setLyricsState((prev) => ({
        trackId: targetId,
        status: 'LOADING',
        isSynced: false,
        lines: prev.trackId === targetId ? prev.lines : [],
        source: null,
        cachedOffline: false,
      }));

      const res = await lyricsService
        .getLyricsForTrack(currentTrack, {
          offlineOnly: isOffline,
          forceRefresh,
          pinOffline: isTrackDownloaded,
        })
        .catch(() => ({
          status: isOffline ? 'UNAVAILABLE_OFFLINE' : 'UNAVAILABLE',
          isSynced: false,
          lines: [],
          source: null,
          cachedOffline: false,
        }));

      setLyricsState((curr) => {
        if (String(currentTrack?.id) !== targetId && curr.trackId !== targetId) return curr;
        return {
          trackId: targetId,
          status: res.status || 'UNAVAILABLE',
          isSynced: Boolean(res.isSynced),
          lines: Array.isArray(res.lines) ? res.lines : [],
          source: res.source || null,
          cachedOffline: Boolean(res.cachedOffline),
        };
      });
    },
    [currentTrack, isOffline, isTrackDownloaded]
  );

  useEffect(() => {
    if (!currentTrack) return;
    loadLyricsForActiveTrack({ forceRefresh: false });
  }, [currentTrack?.id, loadLyricsForActiveTrack]);

  const activeLyricIdx = useMemo(() => {
    if (lyricsState.status !== 'FOUND' || !lyricsState.isSynced) return -1;
    return lyricsService.findActiveLyricIndex(lyricsState.lines, positionSec);
  }, [lyricsState.status, lyricsState.isSynced, lyricsState.lines, positionSec]);

  useEffect(() => {
    if (viewMode !== 'LYRICS' || activeLyricIdx < 0) return;
    if (Date.now() - manualLyricsScrollTsRef.current < 3500) return;
    const y = Math.max(0, activeLyricIdx * 42 - 96);
    lyricsScrollRef.current?.scrollTo?.({ y, animated: true });
  }, [viewMode, activeLyricIdx]);

  const lyricsPreview = useMemo(
    () =>
      buildLyricCadenceLines(
        currentTrack,
        upcomingTracks,
        positionSec,
        durationSec,
        lyricsState,
        activeLyricIdx
      ),
    [currentTrack, upcomingTracks, positionSec, durationSec, lyricsState, activeLyricIdx]
  );

  if (!currentTrack) return null;

  const progressRatio = durationSec > 0 ? Math.min(1, Math.max(0, positionSec / durationSec)) : 0;
  const liked = isFavorite(currentTrack.id);
  const syncActive = isHosting || isClientConnected;
  const accentGlow = syncActive ? colors.syncAccent : colors.primaryGlow;

  let syncBannerLabel = `${grantedQualityKbps || 320} KBPS JEWEL DECK`;
  let deviceFooterLabel = 'Solo Device';
  if (syncActive) {
    const pct = Math.min(100, Math.max(0, Math.round(Number(localSyncStatus?.downloadPct) || 0)));
    const devCount = (connectedPeers?.size || 0) + 1;
    deviceFooterLabel = `${devCount} Synced`;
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

  const toggleViewMode = (target) => {
    setViewMode((prev) => (prev === target ? 'DECK' : target));
  };

  return (
    <Modal visible={nowPlayingOpen} animationType="slide" presentationStyle="fullScreen">
      <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={['top', 'bottom', 'left', 'right']}>
        <GlassBackdrop variant={syncActive ? 'sync' : 'default'} />

        <View style={[styles.header, { borderBottomColor: colors.glassBorderSubtle }]}>
          <JewelButton
            style={[styles.squareHeaderBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
            onPress={() => setNowPlayingOpen(false)}
            accessibilityLabel="Minimize player"
          >
            <Ionicons name="chevron-down" size={19} color={colors.text} />
          </JewelButton>

          <GlassPressable
            style={[
              styles.telemetryBadge,
              {
                backgroundColor: syncActive ? colors.syncMuted : colors.glassFill,
                borderColor: syncActive ? colors.syncBorder : colors.glassBorder,
              },
            ]}
            active={syncActive}
            glowColor={colors.syncAccent}
            onPress={() => setSyncModalOpen(true)}
          >
            {syncActive && <View style={[styles.syncLed, { backgroundColor: colors.syncAccent }]} />}
            <Text style={[styles.headerLabel, { color: syncActive ? colors.syncAccent : colors.textMuted }]}>
              {syncBannerLabel}
            </Text>
          </GlassPressable>

          <View style={styles.headerActionGroup}>
            <JewelButton
              active={viewMode === 'LYRICS'}
              style={[
                styles.squareHeaderBtn,
                { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
                viewMode === 'LYRICS' && { backgroundColor: colors.primaryMuted },
              ]}
              onPress={() => toggleViewMode('LYRICS')}
              accessibilityLabel="Toggle lyrics"
            >
              <Ionicons
                name="musical-notes"
                size={16}
                color={viewMode === 'LYRICS' ? colors.primaryGlow : colors.textMuted}
              />
            </JewelButton>
            <JewelButton
              active={viewMode === 'QUEUE'}
              style={[
                styles.squareHeaderBtn,
                { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
                viewMode === 'QUEUE' && { backgroundColor: colors.primaryMuted },
              ]}
              onPress={() => toggleViewMode('QUEUE')}
              accessibilityLabel="Toggle queue"
            >
              <Ionicons
                name="list"
                size={17}
                color={viewMode === 'QUEUE' ? colors.primaryGlow : colors.textMuted}
              />
            </JewelButton>
            <JewelButton
              active={syncActive}
              glowColor={colors.syncAccent}
              style={[styles.squareHeaderBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
              onPress={() => setSyncModalOpen(true)}
              accessibilityLabel="Open multi-device sync"
            >
              <Ionicons
                name="radio"
                size={16}
                color={syncActive ? colors.syncAccent : colors.textMuted}
              />
            </JewelButton>
            <JewelButton
              style={[styles.squareHeaderBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
              onPress={() => {
                setNowPlayingOpen(false);
                openAddToPlaylist(currentTrack);
              }}
              accessibilityLabel="Add track to playlist"
            >
              <Ionicons name="add" size={18} color={colors.text} />
            </JewelButton>
          </View>
        </View>
        <HotspotSyncModal visible={syncModalOpen} onClose={() => setSyncModalOpen(false)} />

        {viewMode === 'QUEUE' ? (
          <GlassSurface elevated chamferAccent style={styles.drawerCard}>
            <View style={[styles.queueHeader, { borderBottomColor: colors.glassBorderSubtle }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.queueOverline, { color: colors.primaryGlow }]} numberOfLines={1}>
                  {activeQueueGenreLabel
                    ? `QUEUE // ${activeQueueGenreLabel.toUpperCase()} ONLY`
                    : 'QUEUE // SAME-LANGUAGE ENGINE'}
                </Text>
                <Text style={[styles.queueTitle, { color: colors.text }]}>
                  Upcoming ({upcomingTracks.length})
                </Text>
              </View>
              <JewelButton
                style={[styles.queueBackBox, { backgroundColor: colors.glassFillElevated, borderColor: colors.glassBorder }]}
                onPress={() => setViewMode('DECK')}
              >
                <Text style={[styles.queueBackText, { color: colors.text }]}>DECK</Text>
              </JewelButton>
            </View>

            <FlatList
              data={upcomingTracks}
              keyExtractor={(item, idx) => `${item.id}-${idx}`}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.queueListContent}
              ListEmptyComponent={
                <View style={styles.queueEmpty}>
                  <Ionicons name="musical-notes-outline" size={26} color={colors.textSubtle} />
                  <Text style={[styles.queueEmptyTitle, { color: colors.text }]}>
                    {activeQueueGenreLabel ? `Fetching ${activeQueueGenreLabel} matches...` : 'No upcoming tracks'}
                  </Text>
                  <Text style={[styles.queueEmptySub, { color: colors.textMuted }]}>
                    Tracks matching the active genre & state language will queue here automatically.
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
                      setViewMode('DECK');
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
        ) : viewMode === 'LYRICS' ? (
          <GlassSurface elevated chamferAccent style={styles.drawerCard}>
            <View style={[styles.queueHeader, { borderBottomColor: colors.glassBorderSubtle }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.queueOverline, { color: colors.primaryGlow }]} numberOfLines={1}>
                  {lyricsState.status === 'FOUND'
                    ? `${lyricsState.isSynced ? 'SYNCED LYRICS' : 'PLAIN LYRICS'} // ${
                        lyricsState.cachedOffline ? 'CACHED OFFLINE' : lyricsState.source || 'VERIFIED'
                      }`
                    : 'LYRICS // SYNCHRONIZED DECK'}
                </Text>
                <Text style={[styles.queueTitle, { color: colors.text }]} numberOfLines={1}>
                  {currentTrack.title}
                </Text>
              </View>
              <View style={styles.lyricsHeaderBtns}>
                {lyricsState.status !== 'LOADING' && (
                  <JewelButton
                    style={[styles.queueBackBox, { backgroundColor: colors.bgDeep, borderColor: colors.glassBorder }]}
                    onPress={() => loadLyricsForActiveTrack({ forceRefresh: true })}
                    accessibilityLabel="Refresh lyrics"
                  >
                    <Ionicons name="refresh" size={14} color={colors.primaryGlow} />
                  </JewelButton>
                )}
                <JewelButton
                  style={[styles.queueBackBox, { backgroundColor: colors.glassFillElevated, borderColor: colors.glassBorder }]}
                  onPress={() => setViewMode('DECK')}
                >
                  <Text style={[styles.queueBackText, { color: colors.text }]}>DECK</Text>
                </JewelButton>
              </View>
            </View>

            {lyricsState.status === 'LOADING' ? (
              <View style={styles.queueEmpty}>
                <ActivityIndicator size="large" color={colors.primaryGlow} />
                <Text style={[styles.queueEmptySub, { color: colors.textMuted }]}>
                  Fetching synchronized lyrics...
                </Text>
              </View>
            ) : lyricsState.status === 'FOUND' && lyricsState.lines.length > 0 ? (
              <ScrollView
                ref={lyricsScrollRef}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.lyricsScrollContent}
                onScrollBeginDrag={() => {
                  manualLyricsScrollTsRef.current = Date.now();
                }}
              >
                {lyricsState.lines.map((line, idx) => {
                  const isLineActive = lyricsState.isSynced && idx === activeLyricIdx;
                  const canSeekLine = typeof line.timeSec === 'number';
                  return (
                    <TouchableOpacity
                      key={`${idx}-${line.timeSec ?? 'p'}`}
                      disabled={!canSeekLine}
                      onPress={() => {
                        if (canSeekLine) {
                          seekTo(line.timeSec);
                        }
                      }}
                      activeOpacity={canSeekLine ? 0.72 : 1}
                      style={[
                        styles.lyricRow,
                        isLineActive && {
                          backgroundColor: colors.primaryMuted,
                          borderLeftColor: colors.primaryGlow,
                          borderLeftWidth: 3,
                        },
                      ]}
                    >
                      {canSeekLine && (
                        <Text
                          style={[
                            styles.lyricTimeStamp,
                            { color: isLineActive ? colors.primaryGlow : colors.textSubtle },
                          ]}
                        >
                          {formatDurationSeconds(line.timeSec)}
                        </Text>
                      )}
                      <Text
                        style={[
                          styles.lyricRowText,
                          {
                            color: isLineActive
                              ? colors.text
                              : lyricsState.isSynced
                                ? colors.textMuted
                                : colors.text,
                            fontWeight: isLineActive ? '800' : '600',
                          },
                        ]}
                      >
                        {line.text}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : (
              <View style={styles.queueEmpty}>
                <Ionicons name="document-text-outline" size={28} color={colors.textSubtle} />
                <Text style={[styles.queueEmptyTitle, { color: colors.text }]}>
                  {lyricsState.status === 'UNAVAILABLE_OFFLINE'
                    ? 'Lyrics Not Cached Offline'
                    : 'No Lyrics Available'}
                </Text>
                <Text style={[styles.queueEmptySub, { color: colors.textMuted }]}>
                  {lyricsState.status === 'UNAVAILABLE_OFFLINE'
                    ? 'Connect to the internet once while playing or downloading this song to save lyrics for offline listening.'
                    : 'No verified lyrics were found for this recording yet.'}
                </Text>
                {!isOffline && (
                  <JewelButton
                    style={[styles.retryLyricsBtn, { backgroundColor: colors.ctaBg }]}
                    onPress={() => loadLyricsForActiveTrack({ forceRefresh: true })}
                  >
                    <Text style={[styles.queueBackText, { color: colors.ctaText }]}>RETRY LYRICS</Text>
                  </JewelButton>
                )}
              </View>
            )}
          </GlassSurface>
        ) : (
          <View style={styles.artworkStage}>
            <AudioSpectrumRing
              isPlaying={isPlaying}
              accentColor={accentGlow}
              borderColor={syncActive ? colors.syncBorder : colors.glassBorder}
            >
              <GlassSurface elevated chamferAccent accentColor={syncActive ? colors.syncBorder : colors.borderActive} style={styles.artworkFrame}>
                {currentTrack.albumArtUrl ? (
                  <Image source={{ uri: currentTrack.albumArtUrl }} style={styles.artwork} />
                ) : (
                  <View style={[styles.artworkFallback, { backgroundColor: colors.bgDeep }]}>
                    <Ionicons name="musical-notes" size={60} color={colors.primaryGlow} />
                  </View>
                )}
              </GlassSurface>
            </AudioSpectrumRing>
          </View>
        )}

        <GlassSurface
          leftAccentColor={accentGlow}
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
            <JewelButton
              active={isTrackDownloaded}
              glowColor={colors.syncAccent}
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
            </JewelButton>

            <JewelButton
              active={liked}
              glowColor={colors.favorite}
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
            </JewelButton>
          </View>
        </GlassSurface>

        <JewelButton
          active={viewMode === 'LYRICS'}
          style={[
            styles.lyricsPanel,
            { backgroundColor: colors.glassFill, borderColor: colors.glassBorderSubtle },
          ]}
          onPress={() => toggleViewMode('LYRICS')}
          accessibilityLabel="Open full lyrics view"
        >
          <Text style={[styles.lyricMuted, { color: colors.textSubtle }]} numberOfLines={1}>
            {lyricsPreview.prev}
          </Text>
          <Text
            style={[
              styles.lyricActive,
              { color: lyricsPreview.hasRealLyrics ? colors.primaryGlow : colors.text },
            ]}
            numberOfLines={1}
          >
            {lyricsPreview.current}
          </Text>
          <Text style={[styles.lyricMuted, { color: colors.textSubtle }]} numberOfLines={1}>
            {lyricsPreview.next}
          </Text>
        </JewelButton>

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
                    backgroundColor: accentGlow,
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
          <JewelButton
            active={shuffleEnabled}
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
          </JewelButton>

          <JewelButton
            style={[styles.ctrlBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
            onPress={skipPrevious}
            accessibilityLabel="Previous track"
          >
            <Ionicons name="play-skip-back" size={20} color={colors.text} />
          </JewelButton>

          <JewelButton
            active={isPlaying}
            glowColor={accentGlow}
            style={[
              styles.mainPlayBtn,
              { backgroundColor: syncActive ? colors.syncAccent : colors.ctaBg, borderColor: accentGlow },
            ]}
            onPress={togglePlayPause}
            scaleTo={0.96}
            accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
          >
            {isBuffering && !isPlaying ? (
              <ActivityIndicator size="small" color={colors.ctaText} />
            ) : (
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={26} color={colors.ctaText} />
            )}
          </JewelButton>

          <JewelButton
            style={[styles.ctrlBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
            onPress={skipNext}
            accessibilityLabel="Next track"
          >
            <Ionicons name="play-skip-forward" size={20} color={colors.text} />
          </JewelButton>

          <JewelButton
            active={repeatActive}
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
          </JewelButton>
        </View>

        <View style={styles.footerBarRow}>
          <JewelButton
            active={syncActive}
            glowColor={colors.syncAccent}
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
          </JewelButton>

          <JewelButton
            active={viewMode === 'LYRICS'}
            style={[
              styles.footerLyricsBtn,
              {
                backgroundColor: viewMode === 'LYRICS' ? colors.primaryMuted : colors.glassFill,
                borderColor: viewMode === 'LYRICS' ? colors.borderActive : colors.glassBorder,
              },
            ]}
            onPress={() => toggleViewMode('LYRICS')}
          >
            <Ionicons
              name="text"
              size={13}
              color={viewMode === 'LYRICS' ? colors.primaryGlow : colors.textMuted}
            />
            <Text
              style={[
                styles.upNextCode,
                { color: viewMode === 'LYRICS' ? colors.primaryGlow : colors.textMuted },
              ]}
            >
              LYRICS
            </Text>
          </JewelButton>

          <JewelButton
            active={viewMode === 'QUEUE'}
            style={[
              styles.footerQueueBtn,
              {
                backgroundColor: viewMode === 'QUEUE' ? colors.primaryMuted : colors.glassFill,
                borderColor: viewMode === 'QUEUE' ? colors.borderActive : colors.glassBorder,
              },
            ]}
            onPress={() => toggleViewMode('QUEUE')}
          >
            <Text style={[styles.upNextCode, { color: colors.primaryGlow }]}>UP NEXT</Text>
            <Text style={[styles.footerBtnText, { color: colors.text }]} numberOfLines={1}>
              ({upcomingTracks.length})
            </Text>
            <Ionicons
              name={viewMode === 'QUEUE' ? 'chevron-down' : 'chevron-up'}
              size={13}
              color={colors.textMuted}
            />
          </JewelButton>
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
    paddingBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
    gap: 6,
  },
  squareHeaderBtn: {
    width: 33,
    height: 33,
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
    paddingHorizontal: 9,
    height: 33,
    borderRadius: RADII.control,
    flexShrink: 1,
  },
  syncLed: { width: 6, height: 6, borderRadius: RADII.xs },
  headerLabel: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  artworkStage: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  ringStage: {
    width: 244,
    height: 244,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  spectrumHalo: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spectrumArm: {
    position: 'absolute',
    width: 240,
    height: 240,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  spectrumBar: {
    width: 2.5,
    borderRadius: 1,
    marginTop: 2,
  },
  artworkFrame: {
    padding: 5,
    borderRadius: RADII.card,
  },
  artwork: {
    width: 186,
    height: 186,
    borderRadius: RADII.tile,
  },
  artworkFallback: {
    width: 186,
    height: 186,
    borderRadius: RADII.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerCard: {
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
    gap: 8,
  },
  lyricsHeaderBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  queueOverline: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  queueTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    marginTop: 2,
  },
  queueBackBox: {
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: RADII.control,
  },
  queueBackText: {
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '800',
  },
  queueListContent: { gap: 6, paddingBottom: 8 },
  queueEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    paddingHorizontal: 16,
    gap: 8,
  },
  queueEmptyTitle: { fontSize: 15, fontWeight: '700' },
  queueEmptySub: { fontSize: 12.5, textAlign: 'center', lineHeight: 18 },
  retryLyricsBtn: {
    marginTop: 6,
    paddingHorizontal: 14,
    height: 34,
    borderRadius: RADII.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lyricsScrollContent: {
    gap: 4,
    paddingVertical: 4,
    paddingBottom: 16,
  },
  lyricRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: RADII.tile,
  },
  lyricTimeStamp: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    paddingTop: 2,
    width: 36,
  },
  lyricRowText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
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
    paddingVertical: 10,
    paddingRight: 11,
    paddingLeft: 14,
    gap: 10,
  },
  metaMain: { flex: 1 },
  title: {
    fontSize: 17.5,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  artist: {
    fontSize: 12.5,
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
    paddingVertical: 8,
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
    borderWidth: 1,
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
    flex: 1.25,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 9,
    height: 36,
  },
  footerLyricsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 10,
    height: 36,
  },
  footerQueueBtn: {
    flex: 1.15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 9,
    height: 36,
  },
  upNextCode: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  footerBtnText: {
    fontSize: 11,
    fontWeight: '700',
    flexShrink: 1,
  },
});
