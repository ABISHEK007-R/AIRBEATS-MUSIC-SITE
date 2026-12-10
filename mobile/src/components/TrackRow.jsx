import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADII } from '../theme/colors';
import { formatDurationMs } from '../utils/formatDuration';

export const TrackRow = React.memo(function TrackRow({
  track,
  isActive,
  rank,
  isFavorite,
  onPlay,
  onToggleFavorite,
  onAddToPlaylist,
  onRemove,
}) {
  return (
    <TouchableOpacity
      style={[styles.row, isActive && styles.rowActive]}
      onPress={() => onPlay(track)}
      activeOpacity={0.74}
    >
      {rank !== undefined && (
        <Text style={[styles.rank, isActive && styles.rankActive]}>
          {String(rank).padStart(2, '0')}
        </Text>
      )}

      {track.albumArtUrl ? (
        <Image source={{ uri: track.albumArtUrl }} style={styles.art} />
      ) : (
        <View style={styles.artPlaceholder}>
          <Ionicons name="musical-notes" size={18} color={COLORS.textMuted} />
        </View>
      )}

      <View style={styles.info}>
        <Text
          style={[styles.title, isActive && styles.titleActive]}
          numberOfLines={1}
        >
          {track.title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {track.artistName} • {formatDurationMs(track.durationMs)}
        </Text>
      </View>

      {onToggleFavorite && (
        <TouchableOpacity
          onPress={() => onToggleFavorite(track)}
          style={styles.iconAction}
          hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
        >
          <Ionicons
            name={isFavorite ? 'heart' : 'heart-outline'}
            size={19}
            color={isFavorite ? COLORS.favorite : COLORS.textSubtle}
          />
        </TouchableOpacity>
      )}

      {onAddToPlaylist && (
        <TouchableOpacity
          onPress={() => onAddToPlaylist(track)}
          style={styles.iconAction}
          hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
        >
          <Ionicons name="ellipsis-horizontal" size={19} color={COLORS.textMuted} />
        </TouchableOpacity>
      )}

      {onRemove && (
        <TouchableOpacity
          onPress={() => onRemove(track)}
          style={styles.iconAction}
          hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
        >
          <Ionicons name="remove-circle-outline" size={20} color={COLORS.textSubtle} />
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginBottom: 2,
    borderRadius: RADII.tile,
    gap: 12,
  },
  rowActive: {
    backgroundColor: COLORS.surfaceElevated,
  },
  rank: {
    minWidth: 26,
    color: COLORS.textSubtle,
    fontSize: 12.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  rankActive: {
    color: COLORS.primaryGlow,
  },
  art: {
    width: 50,
    height: 50,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.surface,
  },
  artPlaceholder: {
    width: 50,
    height: 50,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    gap: 3,
  },
  title: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.15,
  },
  titleActive: {
    color: COLORS.primaryGlow,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 12.5,
  },
  iconAction: {
    padding: 5,
  },
});
