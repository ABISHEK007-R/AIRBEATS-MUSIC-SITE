import React from 'react';
import { Image, Modal, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { COLORS } from '../theme/colors';
import { formatDurationSeconds } from '../utils/formatDuration';

export function NowPlayingModal() {
  const {
    currentTrack,
    isPlaying,
    positionSec,
    durationSec,
    grantedQualityKbps,
    nowPlayingOpen,
    setNowPlayingOpen,
    togglePlayPause,
    skipNext,
    skipPrevious,
    seekTo,
  } = usePlayer();

  if (!currentTrack) return null;

  const progressRatio = durationSec > 0 ? Math.min(1, positionSec / durationSec) : 0;

  return (
    <Modal visible={nowPlayingOpen} animationType="slide" presentationStyle="fullScreen">
      <SafeAreaView style={styles.root}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setNowPlayingOpen(false)}>
            <Ionicons name="chevron-down" size={28} color={COLORS.text} />
          </TouchableOpacity>
          <View style={styles.qualityPill}>
            <Text style={styles.qualityText}>
              {grantedQualityKbps === 320 ? '320 KBPS HI-FI' : '128 KBPS STANDARD'}
            </Text>
          </View>
          <View style={{ width: 28 }} />
        </View>

        <View style={styles.artworkBox}>
          {currentTrack.albumArtUrl ? (
            <Image source={{ uri: currentTrack.albumArtUrl }} style={styles.artwork} />
          ) : (
            <View style={styles.artworkFallback}>
              <Ionicons name="disc" size={96} color={COLORS.primary} />
            </View>
          )}
        </View>

        <View style={styles.metaBox}>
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

        <View style={styles.progressSection}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressRatio * 100}%` }]} />
          </View>
          <View style={styles.timeRow}>
            <Text style={styles.timeText}>{formatDurationSeconds(positionSec)}</Text>
            <Text style={styles.timeText}>{formatDurationSeconds(durationSec)}</Text>
          </View>
          <View style={styles.seekButtons}>
            <TouchableOpacity onPress={() => seekTo(Math.max(0, positionSec - 15))}>
              <Text style={styles.seekLabel}>-15s</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => seekTo(Math.min(durationSec, positionSec + 15))}>
              <Text style={styles.seekLabel}>+15s</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.controls}>
          <TouchableOpacity onPress={skipPrevious}>
            <Ionicons name="play-skip-back" size={34} color={COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.playBtn} onPress={togglePlayPause}>
            <Ionicons name={isPlaying ? 'pause' : 'play'} size={34} color={COLORS.bg} />
          </TouchableOpacity>
          <TouchableOpacity onPress={skipNext}>
            <Ionicons name="play-skip-forward" size={34} color={COLORS.text} />
          </TouchableOpacity>
        </View>

        <Text style={styles.backgroundHint}>
          Background playback & lock-screen controls enabled
        </Text>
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
    paddingTop: 12,
  },
  qualityPill: {
    backgroundColor: 'rgba(29, 185, 84, 0.16)',
    borderColor: COLORS.primary,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  qualityText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  artworkBox: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 16,
  },
  artwork: {
    width: 280,
    height: 280,
    borderRadius: 16,
  },
  artworkFallback: {
    width: 280,
    height: 280,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  metaBox: {
    gap: 4,
  },
  title: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '800',
  },
  artist: {
    color: COLORS.textMuted,
    fontSize: 16,
    fontWeight: '600',
  },
  album: {
    color: COLORS.textSubtle,
    fontSize: 13,
  },
  progressSection: {
    marginTop: 12,
  },
  progressTrack: {
    height: 5,
    borderRadius: 999,
    backgroundColor: COLORS.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  timeText: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
  seekButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 28,
    marginTop: 8,
  },
  seekLabel: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 36,
    marginTop: 8,
  },
  playBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backgroundHint: {
    textAlign: 'center',
    color: COLORS.textSubtle,
    fontSize: 12,
  },
});
