import React, { useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { MONO_FONT, RADII } from '../theme/colors';

function readTrackArt(item) {
  const url = item?.albumArtUrl || item?.track?.albumArtUrl || null;
  if (typeof url === 'string' && url.startsWith('https://')) {
    return url;
  }
  return null;
}

/**
 * Architectural Playlist Thumbnail (OCP):
 * - Renders a 2x2 mosaic collage when 4+ unique cover URLs are available.
 * - Renders crisp lead artwork when 1-3 covers exist.
 * - Falls back gracefully to custom layered geometric artwork with accent stripe & icon.
 */
export const PlaylistThumbnail = React.memo(function PlaylistThumbnail({
  tracks = [],
  coverUrls = [],
  coverUrl = null,
  size = 56,
  accentColor = null,
  iconName = 'albums',
  badgeText = null,
}) {
  const { colors } = useTheme();
  const [failedMap, setFailedMap] = useState({});

  const tint = accentColor || colors.primaryGlow;

  const uniqueCovers = useMemo(() => {
    const out = [];
    const seen = new Set();
    const pushIfValid = (u) => {
      if (typeof u !== 'string' || !u.startsWith('https://')) return;
      if (failedMap[u] || seen.has(u)) return;
      seen.add(u);
      out.push(u);
    };

    if (coverUrl) pushIfValid(coverUrl);
    if (Array.isArray(coverUrls)) {
      for (const u of coverUrls) {
        if (out.length >= 4) break;
        pushIfValid(u);
      }
    }
    if (Array.isArray(tracks)) {
      for (const t of tracks) {
        if (out.length >= 4) break;
        pushIfValid(readTrackArt(t));
      }
    }
    return out;
  }, [coverUrl, coverUrls, tracks, failedMap]);

  const handleImageError = (url) => {
    setFailedMap((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  };

  const frameStyle = {
    width: size,
    height: size,
    borderRadius: RADII.tile,
    borderColor: colors.glassBorder,
    backgroundColor: colors.bgDeep,
  };

  if (uniqueCovers.length >= 4) {
    const half = (size - 2) / 2;
    return (
      <View style={[styles.frame, frameStyle]}>
        <View style={styles.collageGrid}>
          {uniqueCovers.slice(0, 4).map((uri, idx) => (
            <Image
              key={`${uri}-${idx}`}
              source={{ uri }}
              style={{ width: half, height: half }}
              onError={() => handleImageError(uri)}
            />
          ))}
        </View>
        <View
          pointerEvents="none"
          style={[styles.crossHairV, { backgroundColor: 'rgba(255,255,255,0.18)' }]}
        />
        <View
          pointerEvents="none"
          style={[styles.crossHairH, { backgroundColor: 'rgba(255,255,255,0.18)' }]}
        />
        {accentColor ? (
          <View style={[styles.cornerStripe, { backgroundColor: tint }]} />
        ) : null}
      </View>
    );
  }

  if (uniqueCovers.length >= 1) {
    const lead = uniqueCovers[0];
    return (
      <View style={[styles.frame, frameStyle]}>
        <Image
          source={{ uri: lead }}
          style={{ width: size - 2, height: size - 2 }}
          onError={() => handleImageError(lead)}
        />
        {accentColor ? (
          <View style={[styles.cornerStripe, { backgroundColor: tint }]} />
        ) : null}
      </View>
    );
  }

  const iconSize = Math.max(18, Math.round(size * 0.36));
  return (
    <View style={[styles.frame, frameStyle, styles.fallbackRoot]}>
      <View
        style={[
          styles.fallbackDiag,
          { backgroundColor: tint, opacity: 0.16 },
        ]}
      />
      <View
        style={[
          styles.fallbackAccentBar,
          { backgroundColor: tint },
        ]}
      />
      <View
        style={[
          styles.fallbackRing,
          {
            width: Math.round(size * 0.62),
            height: Math.round(size * 0.62),
            borderColor: tint,
            backgroundColor: 'rgba(6, 10, 20, 0.55)',
          },
        ]}
      >
        <Ionicons name={iconName || 'albums'} size={iconSize} color={tint} />
      </View>
      {badgeText ? (
        <View style={[styles.badgeBox, { backgroundColor: 'rgba(6, 10, 20, 0.85)', borderColor: colors.glassBorderSubtle }]}>
          <Text style={[styles.badgeText, { color: tint }]} numberOfLines={1}>
            {badgeText}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  frame: {
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  collageGrid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  crossHairV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '50%',
    width: 1,
  },
  crossHairH: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    height: 1,
  },
  cornerStripe: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2.5,
  },
  fallbackRoot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackDiag: {
    position: 'absolute',
    top: -18,
    right: -18,
    width: '90%',
    height: '90%',
    transform: [{ rotate: '28deg' }],
  },
  fallbackAccentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
  },
  fallbackRing: {
    borderWidth: 1,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeBox: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    borderWidth: 1,
    borderRadius: RADII.xs,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  badgeText: {
    fontFamily: MONO_FONT,
    fontSize: 8,
    fontWeight: '800',
  },
});
