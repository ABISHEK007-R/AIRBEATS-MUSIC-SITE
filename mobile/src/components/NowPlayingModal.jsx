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
import { useGroupSync } from '../context/GroupSyncContext';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer, usePlayerProgress } from '../context/PlayerContext';
import { COLORS, RADII } from '../theme/colors';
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

  let syncBannerLabel = `STUDIO AUDIO • ${grantedQualityKbps || 320} KBPS`;
  if (syncActive) {
    if (localSyncStatus?.readyState === 'DOWNLOADING') {
      syncBannerLabel = `CACHING TRACK ${localSyncStatus.downloadPct || 0}%`;
    } else if (readySummary?.totalCount > 1) {
      syncBannerLabel = `HOTSPOT SYNC • ${readySummary.readyCount}/${readySummary.totalCount} READY`;
    } else {
      syncBannerLabel = 'HOTSPOT SYNC ACTIVE';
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
        <View style={styles.header}>
          <TouchableOpacity style={styles.headerBtn} onPress={() => setNowPlayingOpen(false)}>
            <Ionicons name="chevron-down" size={23} color={COLORS.text} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.statusPill, syncActive && styles.statusPillSync]}
            onPress={() => setSyncModalOpen(true)}
            activeOpacity={0.8}
          >
            {syncActive && <View style={styles.syncBeacon} />}
            <Text style={[styles.headerLabel, syncActive && { color: COLORS.syncAccent }]}>
              {syncBannerLabel}
            </Text>
          </TouchableOpacity>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              style={[styles.headerBtn, syncActive && styles.headerBtnSync]}
              onPress={() => setSyncModalOpen(true)}
            >
              <Ionicons
                name="wifi"
                size={19}
                color={syncActive ? COLORS.syncAccent : COLORS.text}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.headerBtn}
              onPress={() => {
                setNowPlayingOpen(false);
                openAddToPlaylist(currentTrack);
              }}
            >
              <Ionicons name="add-circle-outline" size={21} color={COLORS.text} />
            </TouchableOpacity>
          </View>
        </View>
        <HotspotSyncModal visible={syncModalOpen} onClose={() => setSyncModalOpen(false)} />

        <View style={styles.artworkStage}>
          <View style={styles.artworkFrame}>
            {currentTrack.albumArtUrl ? (
              <Image source={{ uri: currentTrack.albumArtUrl }} style={styles.artwork} />
            ) : (
              <View style={styles.artworkFallback}>
                <Ionicons name="musical-notes" size={76} color={COLORS.primaryGlow} />
              </View>
            )}
          </View>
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
          <TouchableOpacity
            style={[styles.heartBtn, liked && styles.heartBtnActive]}
            onPress={() => toggleFavorite(currentTrack)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons
              name={liked ? 'heart' : 'heart-outline'}
              size={25}
              color={liked ? COLORS.favorite : COLORS.textMuted}
            />
          </TouchableOpacity>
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
                    backgroundColor: syncActive ? COLORS.syncAccent : COLORS.primary,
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
          <TouchableOpacity
            style={styles.seekBtn}
            onPress={() => seekTo(Math.max(0, positionSec - 15))}
          >
            <Ionicons name="play-back-outline" size={19} color={COLORS.textMuted} />
            <Text style={styles.seekLabel}>15s</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.skipBtn} onPress={skipPrevious}>
            <Ionicons name="play-skip-back" size={28} color={COLORS.text} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.playBtn, syncActive && { backgroundColor: COLORS.syncAccent, shadowColor: COLORS.syncAccent }]}
            onPress={togglePlayPause}
          >
            {isBuffering && !isPlaying ? (
              <ActivityIndicator size="large" color="#FFFFFF" />
            ) : (
              <Ionicons
                name={isPlaying ? 'pause' : 'play'}
                size={32}
                color={syncActive ? COLORS.bg : '#FFFFFF'}
              />
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.skipBtn} onPress={skipNext}>
            <Ionicons name="play-skip-forward" size={28} color={COLORS.text} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.seekBtn}
            onPress={() => seekTo(Math.min(durationSec, positionSec + 15))}
          >
            <Text style={styles.seekLabel}>15s</Text>
            <Ionicons name="play-forward-outline" size={19} color={COLORS.textMuted} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 22,
    justifyContent: 'space-between',
    paddingBottom: 28,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    gap: 8,
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBtnSync: {
    backgroundColor: COLORS.syncMuted,
    borderColor: COLORS.syncBorder,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  statusPillSync: {
    backgroundColor: COLORS.syncMuted,
    borderColor: COLORS.syncBorder,
  },
  syncBeacon: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.syncAccent,
  },
  headerLabel: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1,
  },
  artworkStage: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
  },
  artworkFrame: {
    padding: 6,
    borderRadius: RADII.sheet + 4,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.24,
    shadowRadius: 26,
    elevation: 14,
  },
  artwork: {
    width: 284,
    height: 284,
    borderRadius: RADII.sheet,
    backgroundColor: COLORS.surfaceElevated,
  },
  artworkFallback: {
    width: 284,
    height: 284,
    borderRadius: RADII.sheet,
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
    fontSize: 22.5,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  artist: {
    color: COLORS.primaryGlow,
    fontSize: 15.5,
    fontWeight: '700',
    marginTop: 4,
  },
  album: {
    color: COLORS.textSubtle,
    fontSize: 12.5,
    marginTop: 2,
  },
  heartBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartBtnActive: {
    backgroundColor: COLORS.favoriteMuted,
    borderColor: 'rgba(255, 59, 107, 0.4)',
  },
  progressSection: {
    gap: 4,
  },
  scrubberHitArea: {
    paddingVertical: 10,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceElevated,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  timeText: {
    color: COLORS.textSubtle,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  seekBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  seekLabel: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  skipBtn: {
    padding: 10,
  },
  playBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.38,
    shadowRadius: 16,
    elevation: 10,
  },
});
