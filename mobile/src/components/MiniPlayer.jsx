import React from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { FluidPressable } from './LivingFlowUI';
import { useGroupSync } from '../context/GroupSyncContext';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer, usePlayerProgress } from '../context/PlayerContext';
import { COLORS, MONO_FONT, RADII } from '../theme/colors';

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
  const bottomOffset = Math.max(insets.bottom, 8) + 60;

  return (
    <View pointerEvents="box-none" style={[styles.outer, { bottom: bottomOffset }]}>
      <FluidPressable
        style={[
          styles.deckStrip,
          syncActive && { borderColor: COLORS.syncBorder },
        ]}
        onPress={() => setNowPlayingOpen(true)}
        scaleTo={0.99}
      >
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${progress}%`,
                backgroundColor: syncActive ? COLORS.syncAccent : COLORS.primary,
              },
            ]}
          />
        </View>

        <View style={styles.row}>
          {currentTrack.albumArtUrl ? (
            <Image source={{ uri: currentTrack.albumArtUrl }} style={styles.art} />
          ) : (
            <View style={styles.artFallback}>
              <Ionicons name="musical-note" size={16} color={COLORS.primaryGlow} />
            </View>
          )}

          <View style={styles.meta}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View
                style={[
                  styles.statusLed,
                  { backgroundColor: syncActive ? COLORS.syncAccent : COLORS.primary },
                ]}
              />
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
                size={18}
                color={liked ? COLORS.favorite : COLORS.textMuted}
              />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                skipPrevious();
              }}
              style={styles.keyBtn}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            >
              <Ionicons name="play-skip-back" size={15} color={COLORS.text} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.playKey,
                syncActive && { backgroundColor: COLORS.syncAccent },
              ]}
              onPress={(e) => {
                e.stopPropagation();
                togglePlayPause();
              }}
            >
              {isBuffering && !isPlaying ? (
                <ActivityIndicator size="small" color={COLORS.ctaText} />
              ) : (
                <Ionicons name={isPlaying ? 'pause' : 'play'} size={15} color={COLORS.ctaText} />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                skipNext();
              }}
              style={styles.keyBtn}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            >
              <Ionicons name="play-skip-forward" size={15} color={COLORS.text} />
            </TouchableOpacity>
          </View>
        </View>
      </FluidPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 8,
    right: 8,
    zIndex: 35,
  },
  deckStrip: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: '#313746',
    overflow: 'hidden',
  },
  progressTrack: {
    height: 2.5,
    backgroundColor: COLORS.bg,
  },
  progressFill: {
    height: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 10,
  },
  art: {
    width: 40,
    height: 40,
    borderRadius: RADII.xs,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  artFallback: {
    width: 40,
    height: 40,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.bgDeep,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { flex: 1, gap: 2 },
  statusLed: { width: 6, height: 6 },
  title: { color: COLORS.text, fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  artist: { color: COLORS.textMuted, fontFamily: MONO_FONT, fontSize: 11 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  keyBtn: {
    width: 30,
    height: 30,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.bgDeep,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playKey: {
    width: 34,
    height: 32,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
