import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { COLORS, RADII } from '../theme/colors';

export function MiniPlayer() {
  const {
    currentTrack,
    isPlaying,
    positionSec,
    durationSec,
    grantedQualityKbps,
    togglePlayPause,
    skipNext,
    setNowPlayingOpen,
  } = usePlayer();

  if (!currentTrack) return null;

  const progress = durationSec > 0 ? Math.min(100, (positionSec / durationSec) * 100) : 0;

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
              <Ionicons name="musical-note" size={18} color={COLORS.primary} />
            </View>
          )}

          <View style={styles.meta}>
            <Text style={styles.title} numberOfLines={1}>
              {currentTrack.title}
            </Text>
            <Text style={styles.artist} numberOfLines={1}>
              {currentTrack.artistName} • {grantedQualityKbps} kbps
            </Text>
          </View>

          <View style={styles.controls}>
            <TouchableOpacity
              style={styles.playCircle}
              onPress={(e) => {
                e.stopPropagation();
                togglePlayPause();
              }}
            >
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={18} color={COLORS.bg} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                skipNext();
              }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="play-skip-forward" size={20} color={COLORS.text} />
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
    paddingHorizontal: 12,
    paddingBottom: 6,
    backgroundColor: COLORS.bg,
  },
  container: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.floatingBar,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  art: {
    width: 40,
    height: 40,
    borderRadius: 12,
  },
  artFallback: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
  },
  title: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  artist: {
    color: COLORS.primary,
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  playCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 2.5,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
  },
});
