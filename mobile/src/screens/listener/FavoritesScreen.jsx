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
  AcrylicCard,
  FluidPressable,
  LivingAmbientBackdrop,
} from '../../components/LivingFlowUI';
import { TrackRow } from '../../components/TrackRow';
import { useDownloads } from '../../context/DownloadContext';
import { useLibrary } from '../../context/LibraryContext';
import { usePlayer } from '../../context/PlayerContext';
import { useTheme } from '../../context/ThemeContext';
import { COLORS, RADII } from '../../theme/colors';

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
      playTrack(downloadedFavs[0], downloadedFavs);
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
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    playTrack(shuffled[0], shuffled);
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
      <LivingAmbientBackdrop variant="rose" />
      <AcrylicCard elevated style={styles.heroCard}>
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
            <FluidPressable style={styles.playAllBtn} onPress={handlePlayAll}>
              <Ionicons name="play" size={16} color={COLORS.ctaText} />
              <Text style={styles.playAllText}>{isOffline ? `Offline (${downloadedFavs.length})` : 'Play All'}</Text>
            </FluidPressable>
            <FluidPressable style={styles.shuffleBtn} onPress={handleShufflePlay}>
              <Ionicons name="shuffle" size={17} color={COLORS.text} />
              <Text style={styles.shuffleText}>Shuffle</Text>
            </FluidPressable>
            <FluidPressable
              style={[styles.dlBtn, missingCount === 0 && styles.dlDoneBtn]}
              disabled={missingCount === 0}
              onPress={handleDownloadMissingFavs}
            >
              <Ionicons
                name={missingCount === 0 ? 'checkmark-done' : 'arrow-down-circle-outline'}
                size={18}
                color={missingCount === 0 ? COLORS.syncAccent : COLORS.text}
              />
            </FluidPressable>
          </View>
        )}
      </AcrylicCard>

      <FlatList
        data={favorites}
        keyExtractor={(item, idx) => `${item.id}-${idx}`}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: currentTrack ? 172 : 104 },
        ]}
        ListEmptyComponent={
          <AcrylicCard style={styles.emptyBox}>
            <Ionicons name="heart-outline" size={32} color={COLORS.favorite} />
            <Text style={styles.emptyTitle}>No favorite songs yet</Text>
            <Text style={styles.emptySub}>
              Tap the heart icon on any track to save it here.
            </Text>
            <FluidPressable
              style={styles.exploreBtn}
              onPress={() => navigation.navigate('Home')}
            >
              <Text style={styles.exploreBtnText}>Browse Charts</Text>
            </FluidPressable>
          </AcrylicCard>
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
    marginHorizontal: 16,
    marginTop: 6,
    marginBottom: 12,
    padding: 16,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heartIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: COLORS.favorite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: COLORS.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 2 },
  actionBar: {
    flexDirection: 'row',
    gap: 10,
  },
  playAllBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.pill,
    height: 44,
  },
  playAllText: { color: COLORS.ctaText, fontSize: 14, fontWeight: '700' },
  shuffleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    height: 44,
  },
  shuffleText: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  dlBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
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
    padding: 26,
    gap: 8,
  },
  emptyTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700', marginTop: 4 },
  emptySub: { color: COLORS.textMuted, fontSize: 13.5, textAlign: 'center', lineHeight: 20 },
  exploreBtn: {
    marginTop: 10,
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.pill,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  exploreBtnText: { color: COLORS.ctaText, fontWeight: '700', fontSize: 13.5 },
});
