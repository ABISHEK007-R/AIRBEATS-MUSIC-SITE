import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme/colors';
import { formatDurationMs } from '../utils/formatDuration';

export function TrackRow({ track, isActive, onPlay, onAddToPlaylist }) {
  const locked = track.premiumOnly && !track.streamable;

  return (
    <TouchableOpacity
      style={[styles.row, isActive && styles.rowActive]}
      onPress={() => onPlay(track)}
      activeOpacity={0.75}
    >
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
        <View style={styles.titleRow}>
          <Text
            style={[styles.title, isActive && { color: COLORS.primary }]}
            numberOfLines={1}
          >
            {track.title}
          </Text>
          {track.premiumOnly && (
            <View style={[styles.badge, locked ? styles.badgeLocked : styles.badgePremium]}>
              <Text style={styles.badgeText}>{locked ? 'PREMIUM' : 'HI-FI'}</Text>
            </View>
          )}
        </View>
        <Text style={styles.subtitle} numberOfLines={1}>
          {track.artistName} • {formatDurationMs(track.durationMs)}
        </Text>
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

      <Ionicons
        name={locked ? 'lock-closed' : isActive ? 'volume-high' : 'play-circle'}
        size={24}
        color={locked ? COLORS.premiumGold : isActive ? COLORS.primary : COLORS.text}
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surfaceElevated,
  },
  artWrap: {
    marginRight: 12,
  },
  art: {
    width: 48,
    height: 48,
    borderRadius: 8,
  },
  artPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    marginRight: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: 3,
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeLocked: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
  },
  badgePremium: {
    backgroundColor: 'rgba(29, 185, 84, 0.2)',
  },
  badgeText: {
    color: COLORS.premiumGold,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  actionBtn: {
    marginRight: 10,
  },
});
