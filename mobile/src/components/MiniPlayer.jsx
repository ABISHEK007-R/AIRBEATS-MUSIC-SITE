import React from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { GlassPressable } from './PureGlassUI';
import { useGroupSync } from '../context/GroupSyncContext';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer, usePlayerProgress } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { GLASS_SHADOWS, RADII } from '../theme/colors';

export function MiniPlayer() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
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
  const bottomOffset = Math.max(insets.bottom, 8) + 72;

  return (
    <View pointerEvents="box-none" style={[styles.outer, { bottom: bottomOffset }]}>
      <GlassPressable
        style={[
          styles.container,
          {
            backgroundColor: colors.glassFillDock,
            borderColor: syncActive ? colors.syncBorder : colors.glassBorder,
          },
        ]}
        onPress={() => setNowPlayingOpen(true)}
        scaleTo={0.985}
      >
        <View style={styles.row}>
          {currentTrack.albumArtUrl ? (
            <Image source={{ uri: currentTrack.albumArtUrl }} style={styles.art} />
          ) : (
            <View style={[styles.artFallback, { backgroundColor: colors.primaryMuted }]}>
              <Ionicons name="musical-note" size={18} color={colors.primaryGlow} />
            </View>
          )}

          <View style={styles.meta}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {syncActive && <View style={[styles.syncDot, { backgroundColor: colors.syncAccent }]} />}
              <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
                {currentTrack.title}
              </Text>
            </View>
            <Text style={[styles.artist, { color: colors.textMuted }]} numberOfLines={1}>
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
                color={liked ? colors.favorite : colors.textMuted}
              />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                skipPrevious();
              }}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            >
              <Ionicons name="play-skip-back" size={18} color={colors.text} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.playBtn,
                { backgroundColor: syncActive ? colors.syncAccent : colors.ctaBg },
              ]}
              onPress={(e) => {
                e.stopPropagation();
                togglePlayPause();
              }}
            >
              {isBuffering && !isPlaying ? (
                <ActivityIndicator size="small" color={colors.ctaText} />
              ) : (
                <Ionicons name={isPlaying ? 'pause' : 'play'} size={16} color={colors.ctaText} />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                skipNext();
              }}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            >
              <Ionicons name="play-skip-forward" size={18} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${progress}%`,
                backgroundColor: syncActive ? colors.syncAccent : colors.primary,
              },
            ]}
          />
        </View>
      </GlassPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 35,
  },
  container: {
    borderRadius: RADII.card,
    borderWidth: 1,
    overflow: 'hidden',
    ...GLASS_SHADOWS.floating,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 10,
  },
  art: { width: 42, height: 42, borderRadius: 10 },
  artFallback: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { flex: 1, gap: 2 },
  syncDot: { width: 7, height: 7, borderRadius: 4 },
  title: { fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  artist: { fontSize: 11.5 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  playBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 2.5,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  progressFill: { height: '100%' },
});
