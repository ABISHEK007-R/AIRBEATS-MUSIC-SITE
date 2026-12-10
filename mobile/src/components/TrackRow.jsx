import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FluidPressable } from './LivingFlowUI';
import { useDownloads } from '../context/DownloadContext';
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
  showDownloadControl = true,
  onRemoveDownload,
}) {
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
    <FluidPressable
      style={[
        styles.row,
        isActive && styles.rowActive,
        offlineUnavailable && styles.rowOfflineDim,
      ]}
      onPress={() => onPlay(track)}
      scaleTo={0.98}
    >
      {isActive && <View pointerEvents="none" style={styles.activeSheen} />}
      {rank !== undefined && (
        <Text style={[styles.rank, isActive && styles.rankActive]}>
          {String(rank).padStart(2, '0')}
        </Text>
      )}

      {track.albumArtUrl ? (
        <Image source={{ uri: track.albumArtUrl }} style={styles.art} fadeDuration={140} />
      ) : (
        <View style={styles.artPlaceholder}>
          <Ionicons name="musical-notes" size={18} color={COLORS.primaryGlow} />
        </View>
      )}

      <View style={styles.info}>
        <Text
          style={[styles.title, isActive && styles.titleActive]}
          numberOfLines={1}
        >
          {track.title}
        </Text>
        <View style={styles.subLine}>
          <Text style={styles.subtitle} numberOfLines={1}>
            {track.artistName} • {formatDurationMs(track.durationMs)}
          </Text>
          {isDownloaded && (
            <View style={styles.downloadedTag}>
              <Ionicons name="checkmark-circle" size={11} color={COLORS.syncAccent} />
              <Text style={styles.downloadedTagText}>Downloaded</Text>
            </View>
          )}
          {!isDownloaded && offlineUnavailable && (
            <Text style={styles.offlineTagText}>Offline N/A</Text>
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
              <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
            </TouchableOpacity>
          ) : (
            <View style={styles.lockedDlBtn} accessibilityLabel="Downloaded">
              <Ionicons name="checkmark-done" size={15} color={COLORS.syncAccent} />
            </View>
          )
        ) : isBusy ? (
          <View style={styles.busyDlPill}>
            <Text style={styles.busyDlText}>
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
              color={dlState.status === 'FAILED' ? COLORS.gold : COLORS.primaryGlow}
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
            color={isFavorite ? COLORS.favorite : COLORS.textSubtle}
          />
        </TouchableOpacity>
      )}

      {onAddToPlaylist && (
        <TouchableOpacity
          onPress={() => onAddToPlaylist(track)}
          style={styles.iconAction}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
        >
          <Ionicons name="ellipsis-horizontal" size={19} color={COLORS.textMuted} />
        </TouchableOpacity>
      )}

      {onRemove && (
        <TouchableOpacity
          onPress={() => onRemove(track)}
          style={styles.iconAction}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
        >
          <Ionicons name="remove-circle-outline" size={20} color={COLORS.textSubtle} />
        </TouchableOpacity>
      )}
    </FluidPressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 4,
    borderRadius: RADII.tile,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 10,
    overflow: 'hidden',
  },
  rowActive: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: 'rgba(158, 184, 255, 0.28)',
  },
  rowOfflineDim: {
    opacity: 0.62,
  },
  activeSheen: {
    position: 'absolute',
    top: 0,
    left: 14,
    right: 14,
    height: 1,
    backgroundColor: COLORS.acrylicSpecularTop,
  },
  rank: {
    minWidth: 24,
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
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
  },
  artPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 12,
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
    fontSize: 14.5,
    fontWeight: '600',
    letterSpacing: -0.15,
  },
  titleActive: {
    color: COLORS.primaryGlow,
  },
  subLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 12,
    flexShrink: 1,
  },
  downloadedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.syncMuted,
    borderRadius: RADII.pill,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  downloadedTagText: {
    color: COLORS.syncAccent,
    fontSize: 10,
    fontWeight: '700',
  },
  offlineTagText: {
    color: COLORS.textSubtle,
    fontSize: 10,
    fontWeight: '700',
  },
  lockedDlBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.syncMuted,
    borderWidth: 1,
    borderColor: COLORS.syncBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  busyDlPill: {
    minWidth: 42,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
  },
  busyDlText: {
    color: COLORS.primaryGlow,
    fontSize: 10.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  iconAction: {
    padding: 4,
  },
});
