import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FluidPressable } from './LivingFlowUI';
import { useDownloads } from '../context/DownloadContext';
import { COLORS, MONO_FONT, RADII } from '../theme/colors';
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
      scaleTo={0.985}
    >
      {isActive && <View pointerEvents="none" style={styles.activeRail} />}
      {rank !== undefined && (
        <Text style={[styles.rank, isActive && styles.rankActive]}>
          {String(rank).padStart(2, '0')}
        </Text>
      )}

      {track.albumArtUrl ? (
        <Image source={{ uri: track.albumArtUrl }} style={styles.art} fadeDuration={120} />
      ) : (
        <View style={styles.artPlaceholder}>
          <Ionicons name="musical-notes" size={16} color={COLORS.primaryGlow} />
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
              <Text style={styles.downloadedTagText}>DOWNLOADED</Text>
            </View>
          )}
          {!isDownloaded && offlineUnavailable && (
            <Text style={styles.offlineTagText}>OFFLINE N/A</Text>
          )}
        </View>
      </View>

      {showDownloadControl && (
        isDownloaded ? (
          onRemoveDownload ? (
            <TouchableOpacity
              onPress={() => onRemoveDownload(track)}
              style={styles.keyAction}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              accessibilityLabel="Delete offline download"
            >
              <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
            </TouchableOpacity>
          ) : (
            <View style={styles.lockedDlBtn} accessibilityLabel="Downloaded">
              <Ionicons name="checkmark-done" size={14} color={COLORS.syncAccent} />
            </View>
          )
        ) : isBusy ? (
          <View style={styles.busyDlPill}>
            <Text style={styles.busyDlText}>
              {dlState.status === 'QUEUED' ? 'QUEUE' : `${dlState.progressPct}%`}
            </Text>
          </View>
        ) : (
          <TouchableOpacity
            onPress={handleDownloadPress}
            style={styles.keyAction}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            accessibilityLabel="Download song for offline playback"
          >
            <Ionicons
              name={dlState.status === 'FAILED' ? 'refresh' : 'arrow-down'}
              size={16}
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
            size={18}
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
          <Ionicons name="ellipsis-vertical" size={17} color={COLORS.textMuted} />
        </TouchableOpacity>
      )}

      {onRemove && (
        <TouchableOpacity
          onPress={() => onRemove(track)}
          style={styles.iconAction}
          hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
        >
          <Ionicons name="close" size={18} color={COLORS.textSubtle} />
        </TouchableOpacity>
      )}
    </FluidPressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    gap: 10,
    overflow: 'hidden',
  },
  rowActive: {
    backgroundColor: COLORS.surfaceElevated,
    borderBottomColor: COLORS.border,
  },
  rowOfflineDim: {
    opacity: 0.56,
  },
  activeRail: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 0,
    width: 3,
    backgroundColor: COLORS.primary,
  },
  rank: {
    minWidth: 22,
    color: COLORS.textSubtle,
    fontFamily: MONO_FONT,
    fontSize: 11.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  rankActive: {
    color: COLORS.primary,
  },
  art: {
    width: 44,
    height: 44,
    borderRadius: RADII.xs,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  artPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: RADII.xs,
    borderWidth: 1,
    borderColor: COLORS.border,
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
    fontWeight: '700',
    letterSpacing: -0.2,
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
    backgroundColor: COLORS.syncMuted,
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 155, 0.35)',
    borderRadius: RADII.xs,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  downloadedTagText: {
    color: COLORS.syncAccent,
    fontFamily: MONO_FONT,
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  offlineTagText: {
    color: COLORS.textSubtle,
    fontFamily: MONO_FONT,
    fontSize: 8.5,
    fontWeight: '700',
  },
  lockedDlBtn: {
    width: 26,
    height: 26,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.syncMuted,
    borderWidth: 1,
    borderColor: COLORS.syncBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  busyDlPill: {
    minWidth: 38,
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.primaryMuted,
    borderWidth: 1,
    borderColor: COLORS.borderActive,
    alignItems: 'center',
  },
  busyDlText: {
    color: COLORS.primaryGlow,
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '800',
  },
  keyAction: {
    width: 26,
    height: 26,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.bgDeep,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconAction: {
    padding: 4,
  },
});
