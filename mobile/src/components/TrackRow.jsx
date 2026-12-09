import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme/colors';
import { formatDurationMs } from '../utils/formatDuration';

export function TrackRow({ track, isActive, onPlay, onAddToPlaylist }) {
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
        name={isActive ? 'volume-high' : 'play-circle'}
        size={24}
        color={isActive ? COLORS.primary : COLORS.text}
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
  title: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '600',
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: 3,
  },
  actionBtn: {
    marginRight: 10,
  },
});
