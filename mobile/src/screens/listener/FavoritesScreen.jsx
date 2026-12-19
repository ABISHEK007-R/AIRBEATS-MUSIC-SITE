import React, { useCallback } from 'react';
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  GlassSurface,
  GlassPressable,
  GlassBackdrop,
} from '../../components/PureGlassUI';
import { TrackRow } from '../../components/TrackRow';
import { useDownloads } from '../../context/DownloadContext';
import { useLibrary } from '../../context/LibraryContext';
import { usePlayer } from '../../context/PlayerContext';
import { useTheme } from '../../context/ThemeContext';
import { COLORS, MONO_FONT, RADII } from '../../theme/colors';

export function FavoritesScreen({ navigation }) {
  const { colors } = useTheme();
  const { favorites, isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { isOffline, isDownloaded, getMissingPlaylistInfo, downloadMissingPlaylist } = useDownloads();
  const { currentTrack, playTrack } = usePlayer();

  const downloadedFavs = favorites.filter((t) => isDownloaded(t));
  const missingInfo = getMissingPlaylistInfo({ tracks: favorites });
  const missingCount = missingInfo.missingTracks.length;

  const handlePlayAll = useCallback(() => {
    if (favorites.length === 0) return;
    if (isOffline) {
      if (downloadedFavs.length === 0) {
        Alert.alert('Offline', 'No favorite songs are downloaded yet.');
        return;
      }
      playTrack(downloadedFavs[0], downloadedFavs, {
        source: 'offline-downloads',
        offlineOnly: true,
      });
      return;
    }
    playTrack(favorites[0], favorites);
  }, [favorites, downloadedFavs, isOffline, playTrack]);

  const handleShufflePlay = useCallback(() => {
    const pool = isOffline ? downloadedFavs : favorites;
    if (pool.length === 0) {
      Alert.alert('Offline', 'No downloaded favorites available right now.');
      return;
    }
    playTrack(pool[0], pool, {
      shuffle: true,
      ...(isOffline ? { source: 'offline-downloads', offlineOnly: true } : {}),
    });
  }, [favorites, downloadedFavs, isOffline, playTrack]);

  const handleDownloadMissingFavs = useCallback(async () => {
    if (missingCount === 0) return;
    if (isOffline) {
      Alert.alert('Offline', 'Connect to internet to download favorite tracks.');
      return;
    }
    const stats = await downloadMissingPlaylist({ tracks: favorites });
    Alert.alert(
      'Downloads Queued',
      `Queued ${stats.queuedCount} favorite tracks (${stats.skippedDownloadedCount} already downloaded).`
    );
  }, [missingCount, isOffline, downloadMissingPlaylist, favorites]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['left', 'right']}>
      <GlassBackdrop variant="rose" />
      <GlassSurface elevated leftAccentColor={COLORS.favorite} style={styles.heroCard}>
        <View style={styles.headerRow}>
          <View style={styles.heartIcon}>
            <Ionicons name="heart" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Favorite Songs</Text>
            <Text style={styles.subtitle}>
              {favorites.length} {favorites.length === 1 ? 'saved track' : 'saved tracks'}
            </Text>
          </View>
        </View>

        {favorites.length > 0 && (
          <View style={styles.actionBar}>
            <GlassPressable style={[styles.playAllBtn, { backgroundColor: colors.ctaBg }]} onPress={handlePlayAll}>
              <Ionicons name="play" size={16} color={colors.ctaText} />
              <Text style={[styles.playAllText, { color: colors.ctaText }]}>{isOffline ? `Offline (${downloadedFavs.length})` : 'Play All'}</Text>
            </GlassPressable>
            <GlassPressable style={[styles.shuffleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={handleShufflePlay}>
              <Ionicons name="shuffle" size={17} color={colors.text} />
              <Text style={[styles.shuffleText, { color: colors.text }]}>Shuffle</Text>
            </GlassPressable>
            <GlassPressable
              style={[styles.dlBtn, missingCount === 0 && styles.dlDoneBtn]}
              disabled={missingCount === 0}
              onPress={handleDownloadMissingFavs}
            >
              <Ionicons
                name={missingCount === 0 ? 'checkmark-done' : 'arrow-down-circle-outline'}
                size={18}
                color={missingCount === 0 ? COLORS.syncAccent : COLORS.text}
              />
            </GlassPressable>
          </View>
        )}
      </GlassSurface>

      <FlatList
        data={favorites}
        keyExtractor={(item, idx) => `${item.id}-${idx}`}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: currentTrack ? 172 : 104 },
        ]}
        ListEmptyComponent={
          <GlassSurface style={styles.emptyBox}>
            <Ionicons name="heart-outline" size={32} color={COLORS.favorite} />
            <Text style={styles.emptyTitle}>No favorite songs yet</Text>
            <Text style={styles.emptySub}>
              Tap the heart icon on any track to save it here.
            </Text>
            <GlassPressable
              style={styles.exploreBtn}
              onPress={() => navigation.navigate('Home')}
            >
              <Text style={styles.exploreBtnText}>Browse Charts</Text>
            </GlassPressable>
          </GlassSurface>
        }
        renderItem={({ item }) => (
          <TrackRow
            track={item}
            isActive={currentTrack?.id === item.id}
            isFavorite={isFavorite(item.id)}
            onPlay={(t) => playTrack(t, favorites)}
            onToggleFavorite={toggleFavorite}
            onAddToPlaylist={openAddToPlaylist}
          />
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  heroCard: {
    marginHorizontal: 14,
    marginTop: 8,
    marginBottom: 12,
    paddingVertical: 14,
    paddingRight: 14,
    paddingLeft: 17,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heartIcon: {
    width: 44,
    height: 44,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.favorite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: COLORS.text, fontSize: 19, fontWeight: '800', letterSpacing: -0.3 },
  subtitle: { fontFamily: MONO_FONT, color: COLORS.textMuted, fontSize: 10.5, marginTop: 2 },
  actionBar: {
    flexDirection: 'row',
    gap: 7,
  },
  playAllBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.control,
    height: 39,
  },
  playAllText: { fontFamily: MONO_FONT, color: COLORS.ctaText, fontSize: 11.5, fontWeight: '800' },
  shuffleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.control,
    height: 39,
  },
  shuffleText: { fontFamily: MONO_FONT, color: COLORS.text, fontSize: 11.5, fontWeight: '700' },
  dlBtn: {
    width: 39,
    height: 39,
    borderRadius: RADII.control,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dlDoneBtn: {
    backgroundColor: COLORS.syncMuted,
    borderColor: COLORS.syncBorder,
  },
  list: { paddingHorizontal: 14 },
  emptyBox: {
    alignItems: 'center',
    marginTop: 32,
    padding: 24,
    gap: 8,
  },
  emptyTitle: { color: COLORS.text, fontSize: 16.5, fontWeight: '700', marginTop: 4 },
  emptySub: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  exploreBtn: {
    marginTop: 10,
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.control,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  exploreBtnText: { fontFamily: MONO_FONT, color: COLORS.ctaText, fontWeight: '800', fontSize: 12 },
});
