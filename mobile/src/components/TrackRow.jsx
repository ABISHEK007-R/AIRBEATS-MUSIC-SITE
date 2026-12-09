import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADII } from '../theme/colors';
import { formatDurationMs } from '../utils/formatDuration';

export function TrackRow({ track, isActive, rank, onPlay, onAddToPlaylist }) {
  const isFullTrack = track.externalSource === 'AUDIUS' || track.externalSource === 'INTERNAL';

  return (
    <TouchableOpacity
      style={[styles.row, isActive && styles.rowActive]}
      onPress={() => onPlay(track)}
      activeOpacity={0.78}
    >
      {rank !== undefined && (
        <Text style={[styles.rank, isActive && { color: COLORS.primary }]}>
          {rank}
        </Text>
      )}

      <View style={styles.artWrap}>
        {track.albumArtUrl ? (
          <Image source={{ uri: track.albumArtUrl }} style={styles.art} />
        ) : (
          <View style={styles.artPlaceholder}>
            <Ionicons name="musical-notes" size={20} color={COLORS.primary} />
          </View>
        )}
      </View>

      <View style={styles.info}>
        <Text
          style={[styles.title, isActive && { color: COLORS.primary }]}
          numberOfLines={1}
        >
          {track.title}
        </Text>
        <View style={styles.subRow}>
          <Text style={styles.subtitle} numberOfLines={1}>
            {track.artistName} • {formatDurationMs(track.durationMs)}
          </Text>
          <View style={[styles.badge, isFullTrack ? styles.fullBadge : styles.clipBadge]}>
            <Text style={[styles.badgeText, isFullTrack ? styles.fullText : styles.clipText]}>
              {isFullTrack ? 'FULL' : 'CLIP'}
            </Text>
          </View>
        </View>
      </View>

      {onAddToPlaylist && (
        <TouchableOpacity
          onPress={() => onAddToPlaylist(track)}
          style={styles.actionBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="add-circle-outline" size={22} color={COLORS.textMuted} />
        </TouchableOpacity>
      )}

      <View style={[styles.playPill, isActive && styles.playPillActive]}>
        <Ionicons
          name={isActive ? 'volume-high' : 'play'}
          size={15}
          color={isActive ? COLORS.bg : COLORS.text}
        />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowActive: {
    borderColor: COLORS.borderActive,
    backgroundColor: COLORS.surfaceElevated,
  },
  rank: {
    width: 22,
    color: COLORS.textSubtle,
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
    marginRight: 6,
  },
  artWrap: {
    marginRight: 12,
  },
  art: {
    width: 50,
    height: 50,
    borderRadius: RADII.tile,
  },
  artPlaceholder: {
    width: 50,
    height: 50,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    marginRight: 8,
  },
  title: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 12,
    flexShrink: 1,
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  fullBadge: {
    backgroundColor: COLORS.primaryGlow,
  },
  clipBadge: {
    backgroundColor: 'rgba(34, 211, 238, 0.14)',
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  fullText: {
    color: COLORS.primary,
  },
  clipText: {
    color: COLORS.cyanAccent,
  },
  actionBtn: {
    marginRight: 8,
  },
  playPill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
});
