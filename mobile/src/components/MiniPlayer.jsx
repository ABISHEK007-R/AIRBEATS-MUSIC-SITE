import React from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useGroupSync } from '../context/GroupSyncContext';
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
  const { isHosting, isClientConnected } = useGroupSync();

  if (!currentTrack) return null;

  const progress = durationSec > 0 ? Math.min(100, (positionSec / durationSec) * 100) : 0;
  const liked = isFavorite(currentTrack.id);
  const syncActive = isHosting || isClientConnected;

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
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              {syncActive && <View style={styles.syncDot} />}
              <Text style={styles.title} numberOfLines={1}>
                {currentTrack.title}
              </Text>
            </View>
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
              <Ionicons name="play-skip-back" size={18} color={COLORS.text} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.playBtn, syncActive && { backgroundColor: COLORS.syncAccent }]}
              onPress={(e) => {
                e.stopPropagation();
                togglePlayPause();
              }}
            >
              {isBuffering && !isPlaying ? (
                <ActivityIndicator size="small" color={COLORS.ctaText} />
              ) : (
                <Ionicons name={isPlaying ? 'pause' : 'play'} size={17} color={COLORS.ctaText} />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                skipNext();
              }}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            >
              <Ionicons name="play-skip-forward" size={18} color={COLORS.text} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${progress}%`,
                backgroundColor: syncActive ? COLORS.syncAccent : COLORS.ctaBg,
              },
            ]}
          />
        </View>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    paddingHorizontal: 10,
    paddingBottom: 6,
    backgroundColor: COLORS.bgDeep,
  },
  container: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.tile,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 8,
    gap: 10,
  },
  art: { width: 42, height: 42, borderRadius: RADII.xs },
  artFallback: {
    width: 42,
    height: 42,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { flex: 1, gap: 2 },
  syncDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.syncAccent },
  title: { color: COLORS.text, fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  artist: { color: COLORS.textMuted, fontSize: 11.5 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  playBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 2.5,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  progressFill: { height: '100%' },
});
