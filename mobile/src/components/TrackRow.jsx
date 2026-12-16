import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassPressable } from './PureGlassUI';
import { useDownloads } from '../context/DownloadContext';
import { useTheme } from '../context/ThemeContext';
import { RADII } from '../theme/colors';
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
  showDownloadControl = true,
  onRemoveDownload,
}) {
  const { colors } = useTheme();
  const { getTrackDownloadState, downloadTrack, isOffline } = useDownloads();
  const dlState = getTrackDownloadState(track);
  const isDownloaded = dlState.status === 'DOWNLOADED';
  const isBusy = dlState.status === 'DOWNLOADING' || dlState.status === 'QUEUED';
  const offlineUnavailable = isOffline && !isDownloaded;

  const handleDownloadPress = () => {
    if (isDownloaded || isBusy) return;
    downloadTrack(track).catch(() => {});
  };

  return (
    <GlassPressable
      style={[
        styles.row,
        isActive && {
          backgroundColor: colors.glassFillElevated,
          borderColor: colors.borderActive,
        },
        offlineUnavailable && styles.rowOfflineDim,
      ]}
      onPress={() => onPlay(track)}
      scaleTo={0.985}
    >
      {rank !== undefined && (
        <Text
          style={[
            styles.rank,
            { color: isActive ? colors.primaryGlow : colors.textSubtle },
          ]}
        >
          {String(rank).padStart(2, '0')}
        </Text>
      )}

      {track.albumArtUrl ? (
        <Image source={{ uri: track.albumArtUrl }} style={styles.art} fadeDuration={120} />
      ) : (
        <View style={[styles.artPlaceholder, { backgroundColor: colors.surface }]}>
          <Ionicons name="musical-notes" size={17} color={colors.primaryGlow} />
        </View>
      )}

      <View style={styles.info}>
        <Text
          style={[styles.title, { color: isActive ? colors.primaryGlow : colors.text }]}
          numberOfLines={1}
        >
          {track.title}
        </Text>
        <View style={styles.subLine}>
          <Text style={[styles.subtitle, { color: colors.textMuted }]} numberOfLines={1}>
            {track.artistName} • {formatDurationMs(track.durationMs)}
          </Text>
          {isDownloaded && (
            <View style={[styles.downloadedTag, { backgroundColor: colors.syncMuted }]}>
              <Ionicons name="checkmark-circle" size={11} color={colors.syncAccent} />
              <Text style={[styles.downloadedTagText, { color: colors.syncAccent }]}>
                Downloaded
              </Text>
            </View>
          )}
          {!isDownloaded && offlineUnavailable && (
            <Text style={[styles.offlineTagText, { color: colors.textSubtle }]}>Offline N/A</Text>
          )}
        </View>
      </View>

      {showDownloadControl && (
        isDownloaded ? (
          onRemoveDownload ? (
            <TouchableOpacity
              onPress={() => onRemoveDownload(track)}
              style={styles.iconAction}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              accessibilityLabel="Delete offline download"
            >
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
            </TouchableOpacity>
          ) : (
            <View
              style={[
                styles.lockedDlBtn,
                { backgroundColor: colors.syncMuted, borderColor: colors.syncBorder },
              ]}
              accessibilityLabel="Downloaded"
            >
              <Ionicons name="checkmark-done" size={14} color={colors.syncAccent} />
            </View>
          )
        ) : isBusy ? (
          <View style={[styles.busyDlPill, { backgroundColor: colors.primaryMuted }]}>
            <Text style={[styles.busyDlText, { color: colors.primaryGlow }]}>
              {dlState.status === 'QUEUED' ? 'Queue' : `${dlState.progressPct}%`}
            </Text>
          </View>
        ) : (
          <TouchableOpacity
            onPress={handleDownloadPress}
            style={styles.iconAction}
            hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            accessibilityLabel="Download song for offline playback"
          >
            <Ionicons
              name={dlState.status === 'FAILED' ? 'refresh-circle-outline' : 'arrow-down-circle-outline'}
              size={20}
              color={dlState.status === 'FAILED' ? colors.gold : colors.primaryGlow}
            />
          </TouchableOpacity>
        )
      )}

      {onToggleFavorite && (
        <TouchableOpacity
          onPress={() => onToggleFavorite(track)}
          style={styles.iconAction}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
        >
          <Ionicons
            name={isFavorite ? 'heart' : 'heart-outline'}
            size={19}
            color={isFavorite ? colors.favorite : colors.textSubtle}
          />
        </TouchableOpacity>
      )}

      {onAddToPlaylist && (
        <TouchableOpacity
          onPress={() => onAddToPlaylist(track)}
          style={styles.iconAction}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
        >
          <Ionicons name="ellipsis-horizontal" size={19} color={colors.textMuted} />
        </TouchableOpacity>
      )}

      {onRemove && (
        <TouchableOpacity
          onPress={() => onRemove(track)}
          style={styles.iconAction}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
        >
          <Ionicons name="remove-circle-outline" size={19} color={colors.textSubtle} />
        </TouchableOpacity>
      )}
    </GlassPressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 10,
    marginBottom: 4,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 10,
  },
  rowOfflineDim: {
    opacity: 0.6,
  },
  rank: {
    minWidth: 22,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  art: {
    width: 46,
    height: 46,
    borderRadius: 10,
  },
  artPlaceholder: {
    width: 46,
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1, gap: 3 },
  title: { fontSize: 14.5, fontWeight: '600' },
  subLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  subtitle: { fontSize: 12, flexShrink: 1 },
  downloadedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: RADII.pill,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  downloadedTagText: { fontSize: 10, fontWeight: '700' },
  offlineTagText: { fontSize: 10, fontWeight: '700' },
  lockedDlBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  busyDlPill: {
    minWidth: 40,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    alignItems: 'center',
  },
  busyDlText: {
    fontSize: 10.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  iconAction: { padding: 4 },
});
