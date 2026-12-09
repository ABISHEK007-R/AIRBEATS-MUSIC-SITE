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
      activeOpacity={0.72}
    >
      {rank !== undefined && (
        <Text style={[styles.rank, isActive && { color: COLORS.primary }]}>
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
          style={[styles.title, isActive && { color: COLORS.primary }]}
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
            size={20}
            color={isFavorite ? COLORS.favorite : COLORS.textMuted}
          />
        </TouchableOpacity>
      )}

      {onAddToPlaylist && (
        <TouchableOpacity
          onPress={() => onAddToPlaylist(track)}
          style={styles.iconAction}
          hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
        >
          <Ionicons name="add-circle-outline" size={21} color={COLORS.textMuted} />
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
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderRadius: RADII.tile,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    gap: 11,
  },
  rowActive: {
    backgroundColor: COLORS.surfaceElevated,
    borderBottomColor: 'transparent',
  },
  rank: {
    minWidth: 30,
    color: COLORS.textSubtle,
    fontSize: 12.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  art: {
    width: 48,
    height: 48,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.surface,
  },
  artPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
  },
  title: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '600',
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 12.5,
    marginTop: 3,
  },
  iconAction: {
    padding: 4,
  },
});
