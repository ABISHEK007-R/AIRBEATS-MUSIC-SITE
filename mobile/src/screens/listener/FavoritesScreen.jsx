import React, { useCallback } from 'react';
import {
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
import { useLibrary } from '../../context/LibraryContext';
import { usePlayer } from '../../context/PlayerContext';
import { COLORS, RADII } from '../../theme/colors';

export function FavoritesScreen({ navigation }) {
  const { favorites, isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { currentTrack, playTrack } = usePlayer();

  const handlePlayAll = useCallback(() => {
    if (favorites.length > 0) {
      playTrack(favorites[0], favorites);
    }
  }, [favorites, playTrack]);

  const handleShufflePlay = useCallback(() => {
    if (favorites.length === 0) return;
    const shuffled = [...favorites].sort(() => Math.random() - 0.5);
    playTrack(shuffled[0], shuffled);
  }, [favorites, playTrack]);

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right']}>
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
              <Text style={styles.playAllText}>Play All</Text>
            </FluidPressable>
            <FluidPressable style={styles.shuffleBtn} onPress={handleShufflePlay}>
              <Ionicons name="shuffle" size={17} color={COLORS.text} />
              <Text style={styles.shuffleText}>Shuffle</Text>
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
