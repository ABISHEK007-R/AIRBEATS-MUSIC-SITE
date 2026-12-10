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
      activeOpacity={0.76}
    >
      {isActive && <View style={styles.activeRail} />}

      {rank !== undefined && (
        <Text style={[styles.rank, isActive && styles.rankActive]}>
          {String(rank).padStart(2, '0')}
        </Text>
      )}

      <View style={styles.artWrap}>
        {track.albumArtUrl ? (
          <Image source={{ uri: track.albumArtUrl }} style={styles.art} />
        ) : (
          <View style={styles.artPlaceholder}>
            <Ionicons name="musical-notes" size={18} color={COLORS.textMuted} />
          </View>
        )}
        {isActive && (
          <View style={styles.playingBadge}>
            <Ionicons name="volume-high" size={10} color="#FFFFFF" />
          </View>
        )}
      </View>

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
          <Ionicons name="add-circle-outline" size={20} color={COLORS.textMuted} />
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
    paddingVertical: 10,
    marginBottom: 4,
    borderRadius: RADII.tile,
    backgroundColor: 'rgba(17, 21, 33, 0.55)',
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 11,
  },
  rowActive: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.borderActive,
  },
  activeRail: {
    position: 'absolute',
    left: 0,
    top: 12,
    bottom: 12,
    width: 3,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: COLORS.primary,
  },
  rank: {
    minWidth: 28,
    color: COLORS.textSubtle,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  rankActive: {
    color: COLORS.primaryGlow,
  },
  artWrap: {
    position: 'relative',
  },
  art: {
    width: 48,
    height: 48,
    borderRadius: RADII.xs + 2,
    backgroundColor: COLORS.surface,
  },
  artPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: RADII.xs + 2,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playingBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.primary,
    borderWidth: 1.5,
    borderColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
  },
  title: {
    color: COLORS.text,
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  titleActive: {
    color: COLORS.primaryGlow,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: 2.5,
  },
  iconAction: {
    padding: 4,
  },
});
