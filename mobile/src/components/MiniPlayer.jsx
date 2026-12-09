import React from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer, usePlayerProgress } from '../context/PlayerContext';
import { COLORS, RADII } from '../theme/colors';

export function MiniPlayer() {
  const {
    currentTrack,
    isPlaying,
    togglePlayPause,
    skipPrevious,
    skipNext,
    setNowPlayingOpen,
  } = usePlayer();
  const { positionSec, durationSec, isBuffering } = usePlayerProgress();
  const { isFavorite, toggleFavorite } = useLibrary();

  if (!currentTrack) return null;

  const progress = durationSec > 0 ? Math.min(100, (positionSec / durationSec) * 100) : 0;
  const liked = isFavorite(currentTrack.id);

  return (
    <View style={styles.outer}>
      <TouchableOpacity
        style={styles.container}
        onPress={() => setNowPlayingOpen(true)}
        activeOpacity={0.92}
      >
        <View style={styles.row}>
          {currentTrack.albumArtUrl ? (
            <Image source={{ uri: currentTrack.albumArtUrl }} style={styles.art} />
          ) : (
            <View style={styles.artFallback}>
              <Ionicons name="musical-note" size={18} color={COLORS.textMuted} />
            </View>
          )}

          <View style={styles.meta}>
            <Text style={styles.title} numberOfLines={1}>
              {currentTrack.title}
            </Text>
            <Text style={styles.artist} numberOfLines={1}>
              {currentTrack.artistName}
            </Text>
          </View>

          <View style={styles.controls}>
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                toggleFavorite(currentTrack);
              }}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            >
              <Ionicons
                name={liked ? 'heart' : 'heart-outline'}
                size={19}
                color={liked ? COLORS.favorite : COLORS.textMuted}
              />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                skipPrevious();
              }}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            >
              <Ionicons name="play-skip-back" size={19} color={COLORS.text} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.playBtn}
              onPress={(e) => {
                e.stopPropagation();
                togglePlayPause();
              }}
            >
              {isBuffering && !isPlaying ? (
                <ActivityIndicator size="small" color={COLORS.bg} />
              ) : (
                <Ionicons name={isPlaying ? 'pause' : 'play'} size={17} color={COLORS.bg} />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                skipNext();
              }}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            >
              <Ionicons name="play-skip-forward" size={19} color={COLORS.text} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progress}%` }]} />
        </View>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    paddingHorizontal: 10,
    paddingBottom: 6,
    backgroundColor: COLORS.bg,
  },
  container: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 10,
  },
  art: {
    width: 40,
    height: 40,
    borderRadius: RADII.xs,
  },
  artFallback: {
    width: 40,
    height: 40,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
  },
  title: {
    color: COLORS.text,
    fontSize: 13.5,
    fontWeight: '600',
  },
  artist: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    marginTop: 2,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  playBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
  },
});
