import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassPressable } from './PureGlassUI';
import { useDownloads } from '../context/DownloadContext';
import { useTheme } from '../context/ThemeContext';
import { MONO_FONT, RADII } from '../theme/colors';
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
        {
          backgroundColor: isActive ? colors.glassFillElevated : colors.glassFill,
          borderColor: isActive ? colors.borderActive : colors.glassBorderSubtle,
        },
        offlineUnavailable && styles.rowOfflineDim,
      ]}
      onPress={() => onPlay(track)}
      scaleTo={0.99}
    >
      {isActive && (
        <View style={[styles.activeRail, { backgroundColor: colors.primaryGlow }]} />
      )}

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
        <View style={[styles.artPlaceholder, { backgroundColor: colors.bgDeep }]}>
          <Ionicons name="musical-notes" size={16} color={colors.primaryGlow} />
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
            <View
              style={[
                styles.downloadedTag,
                { backgroundColor: colors.syncMuted, borderColor: colors.syncBorder },
              ]}
            >
              <Text style={[styles.downloadedTagText, { color: colors.syncAccent }]}>
                Downloaded ✓
              </Text>
            </View>
          )}
          {!isDownloaded && offlineUnavailable && (
            <Text style={[styles.offlineTagText, { color: colors.textSubtle }]}>UNAVAILABLE</Text>
          )}
        </View>
      </View>

      <View style={styles.actionsCluster}>
        {showDownloadControl && (
          isDownloaded ? (
            onRemoveDownload ? (
              <TouchableOpacity
                onPress={() => onRemoveDownload(track)}
                style={[styles.squareBtn, { borderColor: colors.glassBorder }]}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                accessibilityLabel="Delete offline download"
              >
                <Ionicons name="trash-outline" size={16} color={colors.danger} />
              </TouchableOpacity>
            ) : (
              <View
                style={[
                  styles.squareBtn,
                  { backgroundColor: colors.syncMuted, borderColor: colors.syncBorder },
                ]}
                accessibilityLabel="Downloaded"
              >
                <Ionicons name="checkmark-done" size={14} color={colors.syncAccent} />
              </View>
            )
          ) : isBusy ? (
            <View
              style={[
                styles.busyDlBox,
                { backgroundColor: colors.primaryMuted, borderColor: colors.borderActive },
              ]}
            >
              <Text style={[styles.busyDlText, { color: colors.primaryGlow }]}>
                {dlState.status === 'QUEUED' ? 'Q' : `${dlState.progressPct}%`}
              </Text>
            </View>
          ) : (
            <TouchableOpacity
              onPress={handleDownloadPress}
              style={[styles.squareBtn, { borderColor: colors.glassBorder }]}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              accessibilityLabel="Download song for offline playback"
            >
              <Ionicons
                name={dlState.status === 'FAILED' ? 'refresh' : 'arrow-down'}
                size={15}
                color={dlState.status === 'FAILED' ? colors.gold : colors.primaryGlow}
              />
            </TouchableOpacity>
          )
        )}

        {onToggleFavorite && (
          <TouchableOpacity
            onPress={() => onToggleFavorite(track)}
            style={[
              styles.squareBtn,
              { borderColor: isFavorite ? colors.favorite : colors.glassBorder },
              isFavorite && { backgroundColor: colors.favoriteMuted },
            ]}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          >
            <Ionicons
              name={isFavorite ? 'heart' : 'heart-outline'}
              size={15}
              color={isFavorite ? colors.favorite : colors.textSubtle}
            />
          </TouchableOpacity>
        )}

        {onAddToPlaylist && (
          <TouchableOpacity
            onPress={() => onAddToPlaylist(track)}
            style={[styles.squareBtn, { borderColor: colors.glassBorder }]}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          >
            <Ionicons name="ellipsis-horizontal" size={15} color={colors.textMuted} />
          </TouchableOpacity>
        )}

        {onRemove && (
          <TouchableOpacity
            onPress={() => onRemove(track)}
            style={[styles.squareBtn, { borderColor: colors.glassBorder }]}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          >
            <Ionicons name="close" size={15} color={colors.danger} />
          </TouchableOpacity>
        )}
      </View>
    </GlassPressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginBottom: 6,
    borderRadius: RADII.tile,
    borderWidth: 1,
    gap: 9,
    overflow: 'hidden',
    position: 'relative',
  },
  activeRail: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
  },
  rowOfflineDim: {
    opacity: 0.55,
  },
  rank: {
    minWidth: 22,
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  art: {
    width: 44,
    height: 44,
    borderRadius: RADII.xs,
  },
  artPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  subLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subtitle: {
    fontSize: 11.5,
    flexShrink: 1,
  },
  downloadedTag: {
    borderRadius: RADII.xs,
    borderWidth: 1,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  downloadedTagText: {
    fontFamily: MONO_FONT,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  offlineTagText: {
    fontFamily: MONO_FONT,
    fontSize: 9,
    fontWeight: '700',
  },
  actionsCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginLeft: 2,
  },
  squareBtn: {
    width: 29,
    height: 29,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  busyDlBox: {
    minWidth: 29,
    height: 29,
    borderRadius: RADII.control,
    borderWidth: 1,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  busyDlText: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '800',
  },
});
