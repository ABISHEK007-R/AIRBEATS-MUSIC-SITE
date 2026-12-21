import React from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { GlassPressable, JewelButton } from './PureGlassUI';
import { useGroupSync } from '../context/GroupSyncContext';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer, usePlayerProgress } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { MONO_FONT, RADII } from '../theme/colors';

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
  const bottomOffset = Math.max(insets.bottom, 6) + 56;

  return (
    <View pointerEvents="box-none" style={[styles.outer, { bottom: bottomOffset }]}>
      <GlassPressable
        style={[
          styles.container,
          {
            backgroundColor: colors.bgDeep,
            borderTopColor: syncActive ? colors.syncBorder : colors.glassBorder,
          },
        ]}
        onPress={() => setNowPlayingOpen(true)}
        scaleTo={0.992}
      >
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${progress}%`,
                backgroundColor: syncActive ? colors.syncAccent : colors.primaryGlow,
              },
            ]}
          />
        </View>

        <View style={styles.row}>
          {currentTrack.albumArtUrl ? (
            <Image source={{ uri: currentTrack.albumArtUrl }} style={styles.art} />
          ) : (
            <View style={[styles.artFallback, { backgroundColor: colors.bgDeep }]}>
              <Ionicons name="musical-notes" size={16} color={colors.primaryGlow} />
            </View>
          )}

          <View style={styles.meta}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              {syncActive && (
                <View style={[styles.syncLed, { backgroundColor: colors.syncAccent }]} />
              )}
              <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
                {currentTrack.title}
              </Text>
            </View>
            <View style={styles.miniWaveRow}>
              <View style={styles.miniWave}>
                {[6, 10, 8, 12, 7, 11, 5, 10, 12, 8, 11, 6, 9, 7].map((barH, idx, arr) => {
                  const activeLimit = (progress / 100) * arr.length;
                  const lit = idx <= activeLimit;
                  return (
                    <View
                      key={`mw-${idx}`}
                      style={[
                        styles.waveBar,
                        {
                          height: isPlaying ? barH : Math.max(4, Math.round(barH * 0.55)),
                          backgroundColor: lit
                            ? syncActive
                              ? colors.syncAccent
                              : colors.primary
                            : colors.glassBorder,
                        },
                      ]}
                    />
                  );
                })}
              </View>
              <Text style={[styles.artist, { color: colors.textMuted }]} numberOfLines={1}>
                {currentTrack.artistName}
              </Text>
            </View>
          </View>

          <View style={styles.controls}>
            <TouchableOpacity
              style={[styles.ctrlSquare, { borderColor: colors.glassBorder }]}
              onPress={(e) => {
                e.stopPropagation();
                toggleFavorite(currentTrack);
              }}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            >
              <Ionicons
                name={liked ? 'heart' : 'heart-outline'}
                size={14}
                color={liked ? colors.favorite : colors.textMuted}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.ctrlSquare, { borderColor: colors.glassBorder }]}
              onPress={(e) => {
                e.stopPropagation();
                skipPrevious();
              }}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            >
              <Ionicons name="play-skip-back" size={14} color={colors.text} />
            </TouchableOpacity>

            <JewelButton
              active={isPlaying}
              glowColor={syncActive ? colors.syncAccent : colors.primaryGlow}
              style={[
                styles.playSquare,
                {
                  backgroundColor: syncActive ? colors.syncAccent : colors.ctaBg,
                  borderColor: syncActive ? colors.syncBorder : colors.borderActive,
                },
              ]}
              onPress={(e) => {
                e?.stopPropagation?.();
                togglePlayPause();
              }}
            >
              {isBuffering && !isPlaying ? (
                <ActivityIndicator size="small" color={colors.ctaText} />
              ) : (
                <Ionicons name={isPlaying ? 'pause' : 'play'} size={15} color={colors.ctaText} />
              )}
            </JewelButton>

            <TouchableOpacity
              style={[styles.ctrlSquare, { borderColor: colors.glassBorder }]}
              onPress={(e) => {
                e.stopPropagation();
                skipNext();
              }}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            >
              <Ionicons name="play-skip-forward" size={14} color={colors.text} />
            </TouchableOpacity>
          </View>
        </View>
      </GlassPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 44,
    elevation: 14,
  },
  container: {
    borderTopWidth: 1,
    overflow: 'hidden',
  },
  progressTrack: {
    height: 2.5,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  progressFill: {
    height: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
  },
  art: { width: 40, height: 40, borderRadius: RADII.xs },
  artFallback: {
    width: 40,
    height: 40,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { flex: 1, gap: 2 },
  syncLed: { width: 6, height: 6, borderRadius: RADII.xs },
  miniWaveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  miniWave: { flexDirection: 'row', alignItems: 'center', gap: 1.5, height: 13 },
  waveBar: { width: 2, borderRadius: 1 },
  title: { fontSize: 13, fontWeight: '700', flexShrink: 1 },
  artist: { fontFamily: MONO_FONT, fontSize: 10, flexShrink: 1 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 5, marginLeft: 2 },
  ctrlSquare: {
    width: 30,
    height: 30,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playSquare: {
    width: 33,
    height: 30,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
