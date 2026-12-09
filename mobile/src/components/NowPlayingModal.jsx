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
import { BluetoothSyncModal } from './BluetoothSyncModal';
import { useBluetoothSync } from '../context/BluetoothSyncContext';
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
  const { isHosting, isClientConnected, localSyncStatus, readySummary } = useBluetoothSync();

  const [barWidth, setBarWidth] = useState(0);
  const [btModalOpen, setBtModalOpen] = useState(false);

  if (!currentTrack) return null;

  const progressRatio = durationSec > 0 ? Math.min(1, Math.max(0, positionSec / durationSec)) : 0;
  const liked = isFavorite(currentTrack.id);
  const syncActive = isHosting || isClientConnected;

  let syncBannerLabel = `NOW PLAYING • ${grantedQualityKbps || 320} KBPS`;
  if (syncActive) {
    if (localSyncStatus?.readyState === 'DOWNLOADING') {
      syncBannerLabel = `CACHING TRACK ${localSyncStatus.downloadPct || 0}%`;
    } else if (readySummary?.totalCount > 1) {
      syncBannerLabel = `BT SYNC • ${readySummary.readyCount}/${readySummary.totalCount} READY`;
    } else {
      syncBannerLabel = 'BT SYNC ACTIVE';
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
            <Ionicons name="chevron-down" size={24} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={[styles.headerLabel, syncActive && { color: COLORS.primary }]}>
            {syncBannerLabel}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              style={[styles.headerBtn, syncActive && { backgroundColor: COLORS.primaryMuted }]}
              onPress={() => setBtModalOpen(true)}
            >
              <Ionicons
                name="bluetooth"
                size={20}
                color={syncActive ? COLORS.primary : COLORS.text}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.headerBtn}
              onPress={() => {
                setNowPlayingOpen(false);
                openAddToPlaylist(currentTrack);
              }}
            >
              <Ionicons name="add-circle-outline" size={22} color={COLORS.text} />
            </TouchableOpacity>
          </View>
        </View>
        <BluetoothSyncModal visible={btModalOpen} onClose={() => setBtModalOpen(false)} />

        <View style={styles.artworkBox}>
          {currentTrack.albumArtUrl ? (
            <Image source={{ uri: currentTrack.albumArtUrl }} style={styles.artwork} />
          ) : (
            <View style={styles.artworkFallback}>
              <Ionicons name="musical-notes" size={76} color={COLORS.textSubtle} />
            </View>
          )}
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
            style={styles.heartBtn}
            onPress={() => toggleFavorite(currentTrack)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons
              name={liked ? 'heart' : 'heart-outline'}
              size={26}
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
              <View style={[styles.progressFill, { width: `${progressRatio * 100}%` }]} />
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
            <Ionicons name="play-back-outline" size={20} color={COLORS.textMuted} />
            <Text style={styles.seekLabel}>15s</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.skipBtn} onPress={skipPrevious}>
            <Ionicons name="play-skip-back" size={28} color={COLORS.text} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.playBtn} onPress={togglePlayPause}>
            {isBuffering && !isPlaying ? (
              <ActivityIndicator size="large" color={COLORS.bg} />
            ) : (
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={32} color={COLORS.bg} />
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
            <Ionicons name="play-forward-outline" size={20} color={COLORS.textMuted} />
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
    paddingHorizontal: 24,
    justifyContent: 'space-between',
    paddingBottom: 30,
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  artworkBox: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 10,
  },
  artwork: {
    width: 286,
    height: 286,
    borderRadius: RADII.card,
    backgroundColor: COLORS.surface,
  },
  artworkFallback: {
    width: 286,
    height: 286,
    borderRadius: RADII.card,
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
    letterSpacing: -0.3,
  },
  artist: {
    color: COLORS.textMuted,
    fontSize: 15.5,
    fontWeight: '500',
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressSection: {
    gap: 4,
  },
  scrubberHitArea: {
    paddingVertical: 10,
  },
  progressTrack: {
    height: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.text,
    borderRadius: 999,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  timeText: {
    color: COLORS.textSubtle,
    fontSize: 12,
    fontWeight: '600',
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
    fontWeight: '600',
  },
  skipBtn: {
    padding: 10,
  },
  playBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
