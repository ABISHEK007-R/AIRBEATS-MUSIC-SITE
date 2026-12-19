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
import { ROMAN_SCRIPT_MODES, lyricsService } from '../services/lyricsService';
import { MONO_FONT, RADII } from '../theme/colors';
import { formatDurationMs, formatDurationSeconds } from '../utils/formatDuration';

const SPECTRUM_BAR_COUNT = 64;
const BAR_FACTORS = Array.from({ length: SPECTRUM_BAR_COUNT }, (_, i) =>
  0.34 + Math.abs(Math.sin(i * 0.68) * Math.cos(i * 0.27)) * 0.66
);

function AudioSpectrumRing({ isPlaying, accentColor, secondaryColor, borderColor, children }) {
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
          duration: 850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 850,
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
    outputRange: [0.985, 1.028],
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
          const barLen = isPlaying ? Math.round(7 + factor * 16) : Math.round(5 + factor * 6);
          const barColor = idx % 2 === 0 ? accentColor : secondaryColor || accentColor;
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
                    backgroundColor: barColor,
                    opacity: isPlaying ? 0.42 + factor * 0.56 : 0.25,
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
    const idx =
      activeLyricIdx >= 0
        ? Math.min(lines.length - 1, activeLyricIdx)
        : lyricsService.estimatePlainLyricIndex(lines, positionSec, durationSec || track.durationMs / 1000);
    const safeIdx = Math.max(0, idx);
    return {
      prev: safeIdx > 0 ? lines[safeIdx - 1].text : track.artistName,
      current: lines[safeIdx]?.text || lines[0].text,
      next:
        safeIdx + 1 < lines.length
          ? lines[safeIdx + 1].text
          : upcomingTracks[0]?.title
            ? `Next: ${upcomingTracks[0].title}`
            : '—',
      hasRealLyrics: true,
      isSynced: Boolean(fetchedLyrics.isSynced),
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
    isOfflineQueue,
    offlineQueueFinished,
    setNowPlayingOpen,
    replayOfflineQueue,
    switchOfflineQueueToOnline,
    playFromUpcoming,
    removeUpcomingTrack,
    moveUpcomingTrack,
    queueNextTrack,
    togglePlayPause,
    skipNext,
    skipPrevious,
    seekTo,
  } = usePlayer();
  const { positionSec, durationSec, isBuffering } = usePlayerProgress();
  const { isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { isOffline, getTrackDownloadState, downloadTrack } = useDownloads();
  const {
    isHosting,
    isClientConnected,
    localSyncStatus,
    readySummary,
    connectedPeers,
    preselectedNext,
    clearPreselectedNextTrack,
  } = useGroupSync();

  const [barWidth, setBarWidth] = useState(0);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState('DECK'); // 'DECK' | 'LYRICS' | 'QUEUE'
  const [lyricsLang, setLyricsLang] = useState('original'); // 'original' | 'roman' | 'tanglish' | 'tenlish' | 'hinglish' | ...
  const [userPausedAutoScroll, setUserPausedAutoScroll] = useState(false);
  const [livePositionSec, setLivePositionSec] = useState(0);
  const [lyricsState, setLyricsState] = useState({
    trackId: null,
    status: 'IDLE',
    isSynced: false,
    lines: [],
    source: null,
    cachedOffline: false,
    activeLang: 'original',
    romanLabel: 'Romanized',
    scriptNotice: null,
  });

  const lyricsScrollRef = useRef(null);
  const lyricRowLayoutsRef = useRef({});
  const lyricsViewportHeightRef = useRef(260);
  const manualLyricsScrollTsRef = useRef(0);
  const manualResumeTimerRef = useRef(null);
  const livePosSyncRef = useRef({ baseSec: 0, baseTs: Date.now() });

  const dlState = getTrackDownloadState(currentTrack);
  const isTrackDownloaded = dlState.status === 'DOWNLOADED';
  const isTrackDlBusy = dlState.status === 'DOWNLOADING' || dlState.status === 'QUEUED';
  const effectiveDurationSec = durationSec > 0 ? durationSec : (currentTrack?.durationMs || 0) / 1000;

  // Load persisted lyrics language preference once
  useEffect(() => {
    lyricsService.getPreferredLanguage().then(setLyricsLang).catch(() => {});
    return () => {
      if (manualResumeTimerRef.current) clearTimeout(manualResumeTimerRef.current);
    };
  }, []);

  // Synchronize smooth local playback clock for frame-accurate lyric scrolling
  useEffect(() => {
    livePosSyncRef.current = { baseSec: positionSec, baseTs: Date.now() };
    setLivePositionSec(positionSec);
  }, [positionSec, currentTrack?.id]);

  useEffect(() => {
    if (!nowPlayingOpen || !isPlaying || isBuffering || !currentTrack) return undefined;
    const timer = setInterval(() => {
      const { baseSec, baseTs } = livePosSyncRef.current;
      const extrapolated = baseSec + (Date.now() - baseTs) / 1000;
      const bounded =
        effectiveDurationSec > 0 ? Math.min(effectiveDurationSec, extrapolated) : extrapolated;
      setLivePositionSec(Math.max(0, bounded));
    }, 160);
    return () => clearInterval(timer);
  }, [nowPlayingOpen, isPlaying, isBuffering, currentTrack?.id, effectiveDurationSec]);

  const loadLyricsForActiveTrack = useCallback(
    async ({ forceRefresh = false, targetLanguage = null } = {}) => {
      if (!currentTrack) return;
      const targetId = String(currentTrack.id);
      const requestedLang = targetLanguage || lyricsLang;
      lyricRowLayoutsRef.current = {};

      setLyricsState((prev) => ({
        trackId: targetId,
        status: 'LOADING',
        isSynced: false,
        lines: prev.trackId === targetId ? prev.lines : [],
        source: null,
        cachedOffline: false,
        activeLang: requestedLang,
        romanLabel: prev.romanLabel || 'Romanized',
        scriptNotice: null,
      }));

      const res = await lyricsService
        .getLyricsForTrack(currentTrack, {
          offlineOnly: isOffline || isOfflineQueue,
          forceRefresh,
          pinOffline: isTrackDownloaded,
          targetLanguage: requestedLang,
        })
        .catch(() => ({
          status: isOffline || isOfflineQueue ? 'UNAVAILABLE_OFFLINE' : 'UNAVAILABLE',
          isSynced: false,
          lines: [],
          source: null,
          cachedOffline: false,
          activeLang: requestedLang,
          romanLabel: 'Romanized',
          scriptNotice: null,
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
          activeLang: res.activeLang || requestedLang,
          romanLabel: res.romanLabel || 'Romanized',
          scriptNotice: res.scriptNotice || null,
        };
      });
    },
    [currentTrack, isOffline, isOfflineQueue, isTrackDownloaded, lyricsLang]
  );

  useEffect(() => {
    if (!currentTrack) return;
    manualLyricsScrollTsRef.current = 0;
    setUserPausedAutoScroll(false);
    loadLyricsForActiveTrack({ forceRefresh: false, targetLanguage: lyricsLang });
  }, [currentTrack?.id, loadLyricsForActiveTrack, lyricsLang]);

  const handleToggleLyricsLanguage = useCallback(
    async (nextMode) => {
      const normalized = lyricsService.normalizeLyricsScriptMode(nextMode);
      manualLyricsScrollTsRef.current = 0;
      setUserPausedAutoScroll(false);
      setLyricsLang(normalized);
      await lyricsService.setPreferredLanguage(normalized);
      loadLyricsForActiveTrack({ forceRefresh: false, targetLanguage: normalized });
    },
    [loadLyricsForActiveTrack]
  );

  // Active lyric index updates dynamically for BOTH synced LRC timestamps AND estimated plain lyrics
  const activeLyricIdx = useMemo(() => {
    if (lyricsState.status !== 'FOUND' || !Array.isArray(lyricsState.lines) || lyricsState.lines.length === 0) {
      return -1;
    }
    if (lyricsState.isSynced) {
      return lyricsService.findActiveLyricIndex(lyricsState.lines, livePositionSec);
    }
    return lyricsService.estimatePlainLyricIndex(
      lyricsState.lines,
      livePositionSec,
      effectiveDurationSec
    );
  }, [lyricsState.status, lyricsState.isSynced, lyricsState.lines, livePositionSec, effectiveDurationSec]);

  const scrollToActiveLyric = useCallback((idx) => {
    if (idx < 0 || !lyricsScrollRef.current) return;
    const measured = lyricRowLayoutsRef.current[idx];
    const viewH = Math.max(180, lyricsViewportHeightRef.current || 260);
    const targetY = measured
      ? Math.max(0, measured.y - viewH * 0.36 + measured.height * 0.5)
      : Math.max(0, idx * 44 - viewH * 0.36);
    lyricsScrollRef.current.scrollTo?.({ y: targetY, animated: true });
  }, []);

  useEffect(() => {
    if (viewMode !== 'LYRICS' || activeLyricIdx < 0) return undefined;
    if (Date.now() - manualLyricsScrollTsRef.current < 3200) return undefined;
    scrollToActiveLyric(activeLyricIdx);
    const settleTimer = setTimeout(() => {
      if (Date.now() - manualLyricsScrollTsRef.current >= 3200) {
        scrollToActiveLyric(activeLyricIdx);
      }
    }, 90);
    return () => clearTimeout(settleTimer);
  }, [viewMode, activeLyricIdx, lyricsState.activeLang, scrollToActiveLyric]);

  const handleLyricsDragStart = useCallback(() => {
    manualLyricsScrollTsRef.current = Date.now();
    setUserPausedAutoScroll(true);
    if (manualResumeTimerRef.current) clearTimeout(manualResumeTimerRef.current);
    manualResumeTimerRef.current = setTimeout(() => {
      setUserPausedAutoScroll(false);
    }, 3300);
  }, []);

  const resumeAutoFollow = useCallback(() => {
    manualLyricsScrollTsRef.current = 0;
    setUserPausedAutoScroll(false);
    if (activeLyricIdx >= 0) scrollToActiveLyric(activeLyricIdx);
  }, [activeLyricIdx, scrollToActiveLyric]);

  const lyricsPreview = useMemo(
    () =>
      buildLyricCadenceLines(
        currentTrack,
        upcomingTracks,
        livePositionSec,
        effectiveDurationSec,
        lyricsState,
        activeLyricIdx
      ),
    [currentTrack, upcomingTracks, livePositionSec, effectiveDurationSec, lyricsState, activeLyricIdx]
  );

  if (!currentTrack) return null;

  const progressRatio =
    effectiveDurationSec > 0
      ? Math.min(1, Math.max(0, livePositionSec / effectiveDurationSec))
      : 0;
  const liked = isFavorite(currentTrack.id);
  const syncActive = isHosting || isClientConnected;
  const accentGlow = syncActive ? colors.syncAccent : colors.primary;

  let syncBannerLabel = isOfflineQueue
    ? 'OFFLINE QUEUE • LOCAL ONLY'
    : `${grantedQualityKbps || 320} KBPS STUDIO AUDIO`;
  let deviceFooterLabel = 'Solo Device';
  if (syncActive) {
    const pct = Math.min(100, Math.max(0, Math.round(Number(localSyncStatus?.downloadPct) || 0)));
    const peerCount = Array.isArray(connectedPeers) ? connectedPeers.length : connectedPeers?.size || 0;
    const devCount = peerCount + 1;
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
  const trackOrigLangLabel = currentTrack.language && currentTrack.language !== 'unknown'
    ? currentTrack.language.toUpperCase()
    : 'ORIGINAL';

  const handleScrub = (evt) => {
    if (!barWidth || effectiveDurationSec <= 0) return;
    const x = evt.nativeEvent?.locationX ?? 0;
    const ratio = Math.min(1, Math.max(0, x / barWidth));
    const nextSec = ratio * effectiveDurationSec;
    livePosSyncRef.current = { baseSec: nextSec, baseTs: Date.now() };
    setLivePositionSec(nextSec);
    seekTo(nextSec);
  };

  const toggleViewMode = (target) => {
    setViewMode((prev) => {
      const next = prev === target ? 'DECK' : target;
      if (next === 'LYRICS') {
        manualLyricsScrollTsRef.current = 0;
        setUserPausedAutoScroll(false);
        setTimeout(() => {
          if (activeLyricIdx >= 0) scrollToActiveLyric(activeLyricIdx);
        }, 90);
      }
      return next;
    });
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

          <View style={styles.headerCenter}>
            <Text style={[styles.nowPlayingEyebrow, { color: colors.textMuted }]}>NOW PLAYING</Text>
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
              <Ionicons
                name={syncActive ? 'radio' : 'sparkles'}
                size={10}
                color={syncActive ? colors.syncAccent : colors.primary}
              />
              <Text style={[styles.headerLabel, { color: syncActive ? colors.syncAccent : colors.textMuted }]}>
                {syncBannerLabel}
              </Text>
            </GlassPressable>
          </View>

          <View style={styles.headerActionGroup}>
            <JewelButton
              active={viewMode === 'LYRICS'}
              glowColor={colors.primary}
              style={[
                styles.squareHeaderBtn,
                { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
                viewMode === 'LYRICS' && { backgroundColor: colors.primaryMuted },
              ]}
              onPress={() => toggleViewMode('LYRICS')}
              accessibilityLabel="Toggle lyrics view"
            >
              <Ionicons
                name="musical-notes"
                size={16}
                color={viewMode === 'LYRICS' ? colors.primary : colors.textMuted}
              />
            </JewelButton>
            <JewelButton
              style={[styles.squareHeaderBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
              onPress={() => {
                setNowPlayingOpen(false);
                openAddToPlaylist(currentTrack);
              }}
              accessibilityLabel="Add to playlist"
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
                <Text style={[styles.queueOverline, { color: colors.primary }]} numberOfLines={1}>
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

            {preselectedNext?.track && (
              <View
                style={[
                  styles.preselectBanner,
                  {
                    backgroundColor: colors.syncMuted,
                    borderColor: colors.syncBorder,
                  },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.preselectEyebrow, { color: colors.syncAccent }]}>
                    {preselectedNext.hostReadyState === 'READY'
                      ? 'GAPLESS NEXT // READY NEXT'
                      : 'GAPLESS NEXT // PRELOADING...'}
                  </Text>
                  <Text style={[styles.preselectTitle, { color: colors.text }]} numberOfLines={1}>
                    {preselectedNext.track.title} • {preselectedNext.track.artistName}
                  </Text>
                </View>
                {isHosting && (
                  <TouchableOpacity
                    onPress={clearPreselectedNextTrack}
                    style={[styles.preselectClearBtn, { borderColor: colors.syncBorder }]}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <Text style={[styles.preselectClearText, { color: colors.syncAccent }]}>Clear</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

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
                        <Ionicons name="musical-note" size={16} color={colors.primary} />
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
                    {isHosting && (
                      <TouchableOpacity
                        onPress={() => queueNextTrack(item)}
                        hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                        accessibilityLabel="Pin as gapless next song"
                      >
                        <Ionicons
                          name="radio-outline"
                          size={16}
                          color={
                            String(preselectedNext?.track?.id || '') === String(item.id)
                              ? colors.syncAccent
                              : colors.primaryGlow
                          }
                        />
                      </TouchableOpacity>
                    )}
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
                <Text style={[styles.queueOverline, { color: colors.primary }]} numberOfLines={1}>
                  {lyricsState.status === 'FOUND'
                    ? `${lyricsState.isSynced ? 'TIMESTAMP SYNCED' : 'AUTO-PACED LYRICS'} • ${
                        lyricsState.cachedOffline ? 'OFFLINE READY' : lyricsState.source || 'VERIFIED'
                      }`
                    : 'LYRICS // SYNCHRONIZED DECK'}
                </Text>
                <Text style={[styles.queueTitle, { color: colors.text }]} numberOfLines={1}>
                  {currentTrack.title}
                </Text>
              </View>
              <View style={styles.lyricsHeaderBtns}>
                {userPausedAutoScroll && lyricsState.status === 'FOUND' && (
                  <JewelButton
                    active
                    glowColor={colors.primary}
                    style={[styles.queueBackBox, { backgroundColor: colors.primaryMuted, borderColor: colors.borderActive }]}
                    onPress={resumeAutoFollow}
                  >
                    <Text style={[styles.queueBackText, { color: colors.primary }]}>FOLLOW</Text>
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

            <View style={styles.langToggleBar}>
              <ScrollView
                style={{ flex: 1 }}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.langPillsRow}
              >
                {ROMAN_SCRIPT_MODES.map((mode) => {
                  const isActive =
                    lyricsLang === mode.id ||
                    (lyricsLang === 'roman' &&
                      mode.id !== 'original' &&
                      mode.label.toLowerCase() === String(lyricsState.romanLabel || '').toLowerCase());
                  const chipLabel = mode.id === 'original' ? trackOrigLangLabel : mode.label.toUpperCase();
                  return (
                    <JewelButton
                      key={mode.id}
                      active={isActive}
                      glowColor={colors.primaryGlow}
                      style={[
                        styles.langSwitchBtn,
                        {
                          backgroundColor: isActive ? colors.primaryMuted : colors.bgDeep,
                          borderColor: isActive ? colors.borderActive : colors.glassBorderSubtle,
                        },
                      ]}
                      onPress={() => handleToggleLyricsLanguage(mode.id)}
                    >
                      <Text
                        style={[
                          styles.langSwitchText,
                          { color: isActive ? colors.text : colors.textMuted },
                        ]}
                      >
                        {chipLabel}
                      </Text>
                    </JewelButton>
                  );
                })}
              </ScrollView>

              {lyricsState.status !== 'LOADING' && (
                <TouchableOpacity
                  onPress={() => loadLyricsForActiveTrack({ forceRefresh: true, targetLanguage: lyricsLang })}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="refresh" size={16} color={colors.textMuted} />
                </TouchableOpacity>
              )}
            </View>

            {lyricsState.scriptNotice ? (
              <View
                style={[
                  styles.fallbackNoticeBar,
                  { backgroundColor: colors.bgDeep, borderColor: colors.glassBorderSubtle },
                ]}
              >
                <Ionicons name="language-outline" size={13} color={colors.gold} />
                <Text style={[styles.fallbackNoticeText, { color: colors.textMuted }]} numberOfLines={2}>
                  {lyricsState.scriptNotice}
                </Text>
              </View>
            ) : null}

            {lyricsState.status === 'LOADING' ? (
              <View style={styles.queueEmpty}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={[styles.queueEmptySub, { color: colors.textMuted }]}>
                  {lyricsLang !== 'original'
                    ? 'Preparing Romanized lyrics & sync timings...'
                    : 'Fetching synchronized lyrics...'}
                </Text>
              </View>
            ) : lyricsState.status === 'FOUND' && lyricsState.lines.length > 0 ? (
              <ScrollView
                ref={lyricsScrollRef}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.lyricsScrollContent}
                onLayout={(e) => {
                  lyricsViewportHeightRef.current = e.nativeEvent.layout.height;
                  if (activeLyricIdx >= 0) {
                    setTimeout(() => scrollToActiveLyric(activeLyricIdx), 60);
                  }
                }}
                onContentSizeChange={() => {
                  if (activeLyricIdx >= 0 && Date.now() - manualLyricsScrollTsRef.current >= 3200) {
                    scrollToActiveLyric(activeLyricIdx);
                  }
                }}
                onScrollBeginDrag={handleLyricsDragStart}
              >
                {lyricsState.lines.map((line, idx) => {
                  const isLineActive = idx === activeLyricIdx;
                  const canSeekLine = typeof line.timeSec === 'number';
                  return (
                    <TouchableOpacity
                      key={`${idx}-${line.timeSec ?? 'p'}-${lyricsState.activeLang}`}
                      disabled={!canSeekLine}
                      onLayout={(e) => {
                        lyricRowLayoutsRef.current[idx] = {
                          y: e.nativeEvent.layout.y,
                          height: e.nativeEvent.layout.height,
                        };
                      }}
                      onPress={() => {
                        if (canSeekLine) {
                          livePosSyncRef.current = { baseSec: line.timeSec, baseTs: Date.now() };
                          setLivePositionSec(line.timeSec);
                          seekTo(line.timeSec);
                          resumeAutoFollow();
                        }
                      }}
                      activeOpacity={canSeekLine ? 0.72 : 1}
                      style={[
                        styles.lyricRow,
                        isLineActive && {
                          backgroundColor: colors.primaryMuted,
                          borderLeftColor: colors.primary,
                          borderLeftWidth: 3,
                        },
                      ]}
                    >
                      {canSeekLine && (
                        <Text
                          style={[
                            styles.lyricTimeStamp,
                            { color: isLineActive ? colors.primary : colors.textSubtle },
                          ]}
                        >
                          {formatDurationSeconds(line.timeSec)}
                        </Text>
                      )}
                      <Text
                        style={[
                          styles.lyricRowText,
                          {
                            color: isLineActive ? colors.text : colors.textMuted,
                            fontWeight: isLineActive ? '800' : '600',
                            opacity: isLineActive ? 1 : 0.74,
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
                    ? 'Connect to the internet once while playing or downloading this song to save lyrics offline.'
                    : 'No verified lyrics were found for this recording yet.'}
                </Text>
                {!isOffline && (
                  <JewelButton
                    style={[styles.retryLyricsBtn, { backgroundColor: colors.ctaBg }]}
                    onPress={() => loadLyricsForActiveTrack({ forceRefresh: true, targetLanguage: lyricsLang })}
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
              secondaryColor={colors.primaryGlow}
              borderColor={syncActive ? colors.syncBorder : colors.glassBorder}
            >
              <View
                style={[
                  styles.artworkFrame,
                  {
                    backgroundColor: colors.bgDeep,
                    borderColor: syncActive ? colors.syncBorder : colors.borderActive,
                  },
                ]}
              >
                {currentTrack.albumArtUrl ? (
                  <Image source={{ uri: currentTrack.albumArtUrl }} style={styles.artwork} />
                ) : (
                  <View style={[styles.artworkFallback, { backgroundColor: colors.bgDeep }]}>
                    <Ionicons name="musical-notes" size={62} color={colors.primary} />
                  </View>
                )}
              </View>
            </AudioSpectrumRing>
          </View>
        )}

        <View style={styles.metaRow}>
          <View style={styles.metaMain}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
              {currentTrack.title}
            </Text>
            <Text style={[styles.artist, { color: colors.textMuted }]} numberOfLines={1}>
              {currentTrack.artistName}{currentTrack.albumName ? ` • ${currentTrack.albumName}` : ''}
            </Text>
          </View>
          <View style={styles.metaActionCol}>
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
          </View>
        </View>

        <GlassPressable
          style={[
            styles.lyricsPanel,
            { backgroundColor: colors.glassFill, borderColor: colors.glassBorderSubtle },
          ]}
          onPress={() => toggleViewMode('LYRICS')}
          accessibilityLabel="Open synchronized lyrics"
        >
          <Text style={[styles.lyricMuted, { color: colors.textSubtle }]} numberOfLines={1}>
            {lyricsPreview.prev}
          </Text>
          <Text
            style={[
              styles.lyricActive,
              { color: lyricsPreview.hasRealLyrics ? colors.text : colors.text },
            ]}
            numberOfLines={1}
          >
            {lyricsPreview.current}
          </Text>
          <Text style={[styles.lyricMuted, { color: colors.textSubtle }]} numberOfLines={1}>
            {lyricsPreview.next}
          </Text>
        </GlassPressable>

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
                    backgroundColor: colors.text,
                    borderColor: accentGlow,
                  },
                ]}
              />
            </View>
          </Pressable>

          <View style={styles.timeRow}>
            <Text style={[styles.timeText, { color: colors.textMuted }]}>
              {formatDurationSeconds(livePositionSec)}
            </Text>
            <Text style={[styles.repeatStatusHint, { color: repeatActive ? colors.primary : colors.textSubtle }]}>
              {repeatLabel}
            </Text>
            <Text style={[styles.timeText, { color: colors.textMuted }]}>
              {formatDurationSeconds(effectiveDurationSec)}
            </Text>
          </View>
        </View>

        {offlineQueueFinished && (
          <View
            style={[
              styles.offlineDoneCard,
              { backgroundColor: colors.glassFillElevated, borderColor: colors.syncBorder },
            ]}
          >
            <Text style={[styles.offlineDoneText, { color: colors.text }]}>
              Offline queue finished — tap to replay or switch to online
            </Text>
            <View style={styles.offlineDoneActions}>
              <JewelButton
                active
                style={[styles.offlineDoneBtn, { backgroundColor: colors.syncAccent, borderColor: colors.syncBorder }]}
                onPress={replayOfflineQueue}
              >
                <Text style={[styles.offlineDoneBtnText, { color: colors.ctaText }]}>Replay Offline</Text>
              </JewelButton>
              <JewelButton
                style={[styles.offlineDoneBtn, { backgroundColor: colors.bgDeep, borderColor: colors.glassBorder }]}
                onPress={switchOfflineQueueToOnline}
              >
                <Text style={[styles.offlineDoneBtnText, { color: colors.text }]}>Switch to Online</Text>
              </JewelButton>
            </View>
          </View>
        )}

        <View style={styles.transportConsole}>
          <JewelButton
            active={shuffleEnabled}
            style={[
              styles.ctrlBtn,
              { backgroundColor: 'transparent', borderColor: shuffleEnabled ? colors.borderActive : colors.glassBorderSubtle },
              shuffleEnabled && { backgroundColor: colors.primaryMuted },
            ]}
            onPress={toggleShuffle}
            accessibilityLabel={shuffleEnabled ? 'Disable shuffle' : 'Enable shuffle'}
          >
            <Ionicons
              name="shuffle"
              size={19}
              color={shuffleEnabled ? colors.primary : colors.textMuted}
            />
          </JewelButton>

          <JewelButton
            style={[styles.ctrlBtn, { backgroundColor: 'transparent', borderColor: colors.glassBorderSubtle }]}
            onPress={skipPrevious}
            accessibilityLabel="Previous track"
          >
            <Ionicons name="play-skip-back" size={22} color={colors.text} />
          </JewelButton>

          <JewelButton
            active={isPlaying}
            chamfered={false}
            glowColor={accentGlow}
            style={[
              styles.mainPlayDisc,
              {
                backgroundColor: colors.bgDeep,
                borderColor: accentGlow,
                shadowColor: accentGlow,
              },
            ]}
            onPress={togglePlayPause}
            scaleTo={0.95}
            accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
          >
            {isBuffering && !isPlaying ? (
              <ActivityIndicator size="small" color={accentGlow} />
            ) : (
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={26} color={colors.text} />
            )}
          </JewelButton>

          <JewelButton
            style={[styles.ctrlBtn, { backgroundColor: 'transparent', borderColor: colors.glassBorderSubtle }]}
            onPress={skipNext}
            accessibilityLabel="Next track"
          >
            <Ionicons name="play-skip-forward" size={22} color={colors.text} />
          </JewelButton>

          <JewelButton
            active={repeatActive}
            style={[
              styles.ctrlBtn,
              { backgroundColor: 'transparent', borderColor: repeatActive ? colors.borderActive : colors.glassBorderSubtle },
              repeatActive && { backgroundColor: colors.primaryMuted },
            ]}
            onPress={cycleRepeatMode}
            accessibilityLabel={`Repeat mode ${repeatMode}`}
          >
            <Ionicons
              name="repeat"
              size={19}
              color={repeatActive ? colors.primary : colors.textMuted}
            />
            {repeatMode === 'one' && (
              <View style={[styles.repeatOneBadge, { backgroundColor: colors.primary }]}>
                <Text style={[styles.repeatOneText, { color: colors.ctaText }]}>1</Text>
              </View>
            )}
            {repeatMode === 'all' && (
              <View style={[styles.repeatAllDot, { backgroundColor: colors.primary }]} />
            )}
          </JewelButton>
        </View>

        <View
          style={[
            styles.footerBarRow,
            { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
          ]}
        >
          <TouchableOpacity
            style={styles.footerDeviceBtn}
            onPress={() => setSyncModalOpen(true)}
            activeOpacity={0.8}
          >
            <Ionicons
              name={syncActive ? 'radio' : 'headset-outline'}
              size={16}
              color={syncActive ? colors.syncAccent : colors.textMuted}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.footerSubLabel, { color: colors.textSubtle }]}>Devices:</Text>
              <Text
                style={[styles.footerBtnText, { color: syncActive ? colors.syncAccent : colors.text }]}
                numberOfLines={1}
              >
                {deviceFooterLabel}
              </Text>
            </View>
          </TouchableOpacity>

          <View style={[styles.footerDividerV, { backgroundColor: colors.glassBorderSubtle }]} />

          <TouchableOpacity
            style={styles.footerQueueBtn}
            onPress={() => toggleViewMode('QUEUE')}
            activeOpacity={0.8}
          >
            <Ionicons name="list" size={16} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.footerSubLabel, { color: colors.textSubtle }]}>Up Next:</Text>
              <Text style={[styles.footerBtnText, { color: colors.text }]} numberOfLines={1}>
                {upcomingTracks.length} {upcomingTracks.length === 1 ? 'track' : 'tracks'}
              </Text>
            </View>
          </TouchableOpacity>

          <View style={[styles.footerDividerV, { backgroundColor: colors.glassBorderSubtle }]} />

          <TouchableOpacity
            style={[
              styles.footerLyricsBtn,
              viewMode === 'LYRICS' && { backgroundColor: colors.primaryMuted },
            ]}
            onPress={() => toggleViewMode('LYRICS')}
            activeOpacity={0.8}
          >
            <Ionicons
              name="options-outline"
              size={17}
              color={viewMode === 'LYRICS' ? colors.primary : colors.textMuted}
            />
            <Text
              style={[
                styles.upNextCode,
                { color: viewMode === 'LYRICS' ? colors.primary : colors.textMuted },
              ]}
            >
              LYRICS
            </Text>
          </TouchableOpacity>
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
    paddingBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 6,
  },
  squareHeaderBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  nowPlayingEyebrow: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  headerActionGroup: {
    flexDirection: 'row',
    gap: 5,
  },
  telemetryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    paddingHorizontal: 9,
    height: 24,
    borderRadius: RADII.control,
  },
  headerLabel: {
    fontFamily: MONO_FONT,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  artworkStage: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  ringStage: {
    width: 246,
    height: 246,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  spectrumHalo: {
    position: 'absolute',
    width: 242,
    height: 242,
    borderRadius: 121,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spectrumArm: {
    position: 'absolute',
    width: 242,
    height: 242,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  spectrumBar: {
    width: 2,
    borderRadius: 1,
    marginTop: 2,
  },
  artworkFrame: {
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  artwork: {
    width: 184,
    height: 184,
    borderRadius: 11,
  },
  artworkFallback: {
    width: 184,
    height: 184,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerCard: {
    flex: 1,
    marginVertical: 8,
    padding: 12,
    gap: 8,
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
  langToggleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  langPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 8,
  },
  langSwitchBtn: {
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 10,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langSwitchText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  fallbackNoticeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.xs,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  fallbackNoticeText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
  },
  queueOverline: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  queueTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
  },
  queueBackBox: {
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 30,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: RADII.control,
  },
  queueBackText: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '800',
  },
  queueListContent: { gap: 6, paddingBottom: 8 },
  offlineDoneCard: {
    borderWidth: 1,
    borderRadius: RADII.tile,
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 7,
    marginBottom: 4,
  },
  offlineDoneText: {
    fontSize: 11.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  offlineDoneActions: {
    flexDirection: 'row',
    gap: 8,
  },
  offlineDoneBtn: {
    flex: 1,
    height: 32,
    borderWidth: 1,
    borderRadius: RADII.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offlineDoneBtnText: {
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '800',
  },
  preselectBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.tile,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
    gap: 8,
  },
  preselectEyebrow: {
    fontFamily: MONO_FONT,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  preselectTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  preselectClearBtn: {
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  preselectClearText: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '800',
  },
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
    paddingBottom: 20,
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
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 2,
  },
  metaMain: { flex: 1 },
  title: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.35,
  },
  artist: {
    fontSize: 13,
    fontWeight: '600',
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
    borderRadius: RADII.card,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 3,
    alignItems: 'center',
  },
  lyricMuted: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  lyricActive: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  progressSection: { gap: 2 },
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
    marginLeft: -6,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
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
    gap: 8,
  },
  ctrlBtn: {
    width: 42,
    height: 42,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  mainPlayDisc: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2.2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 14,
    elevation: 10,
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
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.card,
    height: 46,
    overflow: 'hidden',
  },
  footerDeviceBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    height: '100%',
  },
  footerDividerV: {
    width: 1,
    height: 26,
  },
  footerQueueBtn: {
    flex: 1.15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    height: '100%',
  },
  footerLyricsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 11,
    height: '100%',
  },
  footerSubLabel: {
    fontSize: 9.5,
    fontWeight: '600',
  },
  upNextCode: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  footerBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    flexShrink: 1,
  },
});
