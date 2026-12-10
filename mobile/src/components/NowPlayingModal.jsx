import React, { useState } from 'react';
import {
  ActivityIndicator,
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
  AcrylicCard,
  FluidPressable,
  LivingAmbientBackdrop,
} from './LivingFlowUI';
import { useGroupSync } from '../context/GroupSyncContext';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer, usePlayerProgress } from '../context/PlayerContext';
import { COLORS, LIVING_SHADOWS, RADII } from '../theme/colors';
import { formatDurationSeconds } from '../utils/formatDuration';

export function NowPlayingModal() {
  const {
    currentTrack,
    isPlaying,
    grantedQualityKbps,
    nowPlayingOpen,
    setNowPlayingOpen,
    togglePlayPause,
    skipNext,
    skipPrevious,
    seekTo,
  } = usePlayer();
  const { positionSec, durationSec, isBuffering } = usePlayerProgress();
  const { isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { isHosting, isClientConnected, localSyncStatus, readySummary } = useGroupSync();

  const [barWidth, setBarWidth] = useState(0);
  const [syncModalOpen, setSyncModalOpen] = useState(false);

  if (!currentTrack) return null;

  const progressRatio = durationSec > 0 ? Math.min(1, Math.max(0, positionSec / durationSec)) : 0;
  const liked = isFavorite(currentTrack.id);
  const syncActive = isHosting || isClientConnected;

  let syncBannerLabel = `${grantedQualityKbps || 320} KBPS LIVING AUDIO`;
  if (syncActive) {
    const pct = Math.min(100, Math.max(0, Math.round(Number(localSyncStatus?.downloadPct) || 0)));
    if (localSyncStatus?.readyState === 'DOWNLOADING') {
      syncBannerLabel = `BUFFERING ${pct}% (STARTS AT 30%)`;
    } else if (pct < 100) {
      syncBannerLabel = `SYNC PLAY • BG CACHE ${pct}%`;
    } else if (readySummary?.totalCount > 1) {
      syncBannerLabel = `SYNCED • ${readySummary.readyCount}/${readySummary.totalCount} READY`;
    } else {
      syncBannerLabel = 'WIFI SYNC LOCKED';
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
      <SafeAreaView style={styles.root} edges={['top', 'bottom', 'left', 'right']}>
        <LivingAmbientBackdrop variant={syncActive ? 'sync' : 'blue'} />

        <View style={styles.header}>
          <FluidPressable style={styles.headerBtn} onPress={() => setNowPlayingOpen(false)}>
            <Ionicons name="chevron-down" size={22} color={COLORS.text} />
          </FluidPressable>

          <FluidPressable
            style={[styles.statusChip, syncActive && { borderColor: COLORS.syncBorder }]}
            onPress={() => setSyncModalOpen(true)}
          >
            {syncActive && <View style={styles.syncDot} />}
            <Text style={[styles.headerLabel, syncActive && { color: COLORS.syncAccent }]}>
              {syncBannerLabel}
            </Text>
          </FluidPressable>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <FluidPressable style={styles.headerBtn} onPress={() => setSyncModalOpen(true)}>
              <Ionicons
                name="radio"
                size={19}
                color={syncActive ? COLORS.syncAccent : COLORS.textMuted}
              />
            </FluidPressable>
            <FluidPressable
              style={styles.headerBtn}
              onPress={() => {
                setNowPlayingOpen(false);
                openAddToPlaylist(currentTrack);
              }}
            >
              <Ionicons name="add" size={21} color={COLORS.text} />
            </FluidPressable>
          </View>
        </View>
        <HotspotSyncModal visible={syncModalOpen} onClose={() => setSyncModalOpen(false)} />

        <View style={styles.artworkStage}>
          <AcrylicCard elevated style={styles.artworkCard}>
            {currentTrack.albumArtUrl ? (
              <Image source={{ uri: currentTrack.albumArtUrl }} style={styles.artwork} />
            ) : (
              <View style={styles.artworkFallback}>
                <Ionicons name="musical-notes" size={76} color={COLORS.primaryGlow} />
              </View>
            )}
          </AcrylicCard>
        </View>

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
          <FluidPressable
            style={[styles.heartBtn, liked && styles.heartBtnActive]}
            onPress={() => toggleFavorite(currentTrack)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons
              name={liked ? 'heart' : 'heart-outline'}
              size={22}
              color={liked ? COLORS.favorite : COLORS.textMuted}
            />
          </FluidPressable>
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
          <FluidPressable
            style={styles.seekBtn}
            onPress={() => seekTo(Math.max(0, positionSec - 15))}
          >
            <Ionicons name="play-back-outline" size={18} color={COLORS.textMuted} />
            <Text style={styles.seekLabel}>15s</Text>
          </FluidPressable>

          <FluidPressable style={styles.skipBtn} onPress={skipPrevious}>
            <Ionicons name="play-skip-back" size={26} color={COLORS.text} />
          </FluidPressable>

          <FluidPressable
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
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={32} color={COLORS.ctaText} />
            )}
          </FluidPressable>

          <FluidPressable style={styles.skipBtn} onPress={skipNext}>
            <Ionicons name="play-skip-forward" size={26} color={COLORS.text} />
          </FluidPressable>

          <FluidPressable
            style={styles.seekBtn}
            onPress={() => seekTo(Math.min(durationSec, positionSec + 15))}
          >
            <Text style={styles.seekLabel}>15s</Text>
            <Ionicons name="play-forward-outline" size={18} color={COLORS.textMuted} />
          </FluidPressable>
        </View>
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
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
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
    padding: 6,
    borderRadius: 28,
    ...LIVING_SHADOWS.luminous,
  },
  artwork: {
    width: 294,
    height: 294,
    borderRadius: 22,
    backgroundColor: COLORS.surfaceElevated,
  },
  artworkFallback: {
    width: 294,
    height: 294,
    borderRadius: 22,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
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
    paddingHorizontal: 4,
  },
  seekBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: RADII.pill,
  },
  seekLabel: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    fontWeight: '700',
  },
  skipBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
    ...LIVING_SHADOWS.luminous,
  },
});
