import React from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { FluidPressable } from './LivingFlowUI';
import { useGroupSync } from '../context/GroupSyncContext';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer, usePlayerProgress } from '../context/PlayerContext';
import { COLORS, LIVING_SHADOWS, RADII } from '../theme/colors';

export function MiniPlayer() {
  const insets = useSafeAreaInsets();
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
  const bottomOffset = Math.max(insets.bottom, 10) + 76;

  return (
    <View pointerEvents="box-none" style={[styles.outer, { bottom: bottomOffset }]}>
      <FluidPressable
        style={[styles.container, syncActive && { borderColor: COLORS.syncBorder }]}
        onPress={() => setNowPlayingOpen(true)}
        scaleTo={0.985}
      >
        <View pointerEvents="none" style={styles.specularTop} />
        <View style={styles.row}>
          {currentTrack.albumArtUrl ? (
            <Image source={{ uri: currentTrack.albumArtUrl }} style={styles.art} />
          ) : (
            <View style={styles.artFallback}>
              <Ionicons name="musical-note" size={18} color={COLORS.primaryGlow} />
            </View>
          )}

          <View style={styles.meta}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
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
                <Ionicons name={isPlaying ? 'pause' : 'play'} size={16} color={COLORS.ctaText} />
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
                backgroundColor: syncActive ? COLORS.syncAccent : COLORS.primaryGlow,
              },
            ]}
          />
        </View>
      </FluidPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 35,
  },
  container: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...LIVING_SHADOWS.island,
  },
  specularTop: {
    position: 'absolute',
    top: 0,
    left: 18,
    right: 18,
    height: 1,
    backgroundColor: COLORS.acrylicSpecularTop,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 10,
  },
  art: { width: 42, height: 42, borderRadius: 12 },
  artFallback: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { flex: 1, gap: 2 },
  syncDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.syncAccent },
  title: { color: COLORS.text, fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  artist: { color: COLORS.textMuted, fontSize: 11.5 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  playBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 2.5,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  progressFill: {
    height: '100%',
  },
});
