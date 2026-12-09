import React from 'react';
import { Image, Modal, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { COLORS, RADII } from '../theme/colors';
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
        <View style={styles.glowBg} />

        <View style={styles.header}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => setNowPlayingOpen(false)}>
            <Ionicons name="chevron-down" size={24} color={COLORS.text} />
          </TouchableOpacity>
          <View style={styles.qualityPill}>
            <Text style={styles.qualityText}>
              FULL TRACK • {grantedQualityKbps} KBPS
            </Text>
          </View>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.artworkBox}>
          <View style={styles.artworkFrame}>
            {currentTrack.albumArtUrl ? (
              <Image source={{ uri: currentTrack.albumArtUrl }} style={styles.artwork} />
            ) : (
              <View style={styles.artworkFallback}>
                <Ionicons name="disc" size={104} color={COLORS.primary} />
              </View>
            )}
          </View>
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

        <View style={styles.progressCard}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressRatio * 100}%` }]} />
          </View>
          <View style={styles.timeRow}>
            <Text style={styles.timeText}>{formatDurationSeconds(positionSec)}</Text>
            <Text style={styles.timeText}>{formatDurationSeconds(durationSec)}</Text>
          </View>
          <View style={styles.seekButtons}>
            <TouchableOpacity
              style={styles.seekPill}
              onPress={() => seekTo(Math.max(0, positionSec - 15))}
            >
              <Text style={styles.seekLabel}>-15s</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.seekPill}
              onPress={() => seekTo(Math.min(durationSec, positionSec + 15))}
            >
              <Text style={styles.seekLabel}>+15s</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.controls}>
          <TouchableOpacity style={styles.skipBtn} onPress={skipPrevious}>
            <Ionicons name="play-skip-back" size={28} color={COLORS.text} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.playBtn} onPress={togglePlayPause}>
            <Ionicons name={isPlaying ? 'pause' : 'play'} size={34} color={COLORS.bg} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.skipBtn} onPress={skipNext}>
            <Ionicons name="play-skip-forward" size={28} color={COLORS.text} />
          </TouchableOpacity>
        </View>

        <Text style={styles.backgroundHint}>
          ColorOS Aquamorphic Player • Background playback active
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
  glowBg: {
    position: 'absolute',
    top: 80,
    alignSelf: 'center',
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: 'rgba(16, 217, 138, 0.10)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qualityPill: {
    backgroundColor: COLORS.primaryGlow,
    borderColor: COLORS.borderActive,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  qualityText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  artworkBox: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 12,
  },
  artworkFrame: {
    padding: 8,
    borderRadius: 34,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 10,
  },
  artwork: {
    width: 268,
    height: 268,
    borderRadius: 28,
  },
  artworkFallback: {
    width: 268,
    height: 268,
    borderRadius: 28,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaBox: {
    gap: 4,
  },
  title: {
    color: COLORS.text,
    fontSize: 23,
    fontWeight: '900',
    letterSpacing: -0.3,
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
  progressCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.card,
    padding: 16,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 999,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  timeText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  seekButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 10,
  },
  seekPill: {
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  seekLabel: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
  },
  skipBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtn: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 18,
    elevation: 10,
  },
  backgroundHint: {
    textAlign: 'center',
    color: COLORS.textSubtle,
    fontSize: 12,
    fontWeight: '600',
  },
});
