import React, { useCallback } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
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
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.heroCard}>
        <View style={styles.heroIcon}>
          <Ionicons name="heart" size={26} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.overline}>SAVED FAVORITES</Text>
          <Text style={styles.title}>Favorite Songs</Text>
          <Text style={styles.subtitle}>
            {favorites.length} {favorites.length === 1 ? 'loved track' : 'loved tracks'}
          </Text>
        </View>
      </View>

      {favorites.length > 0 && (
        <View style={styles.actionBar}>
          <TouchableOpacity style={styles.playAllBtn} onPress={handlePlayAll}>
            <Ionicons name="play" size={16} color="#FFFFFF" />
            <Text style={styles.playAllText}>Play All</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.shuffleBtn} onPress={handleShufflePlay}>
            <Ionicons name="shuffle" size={17} color={COLORS.text} />
            <Text style={styles.shuffleText}>Shuffle</Text>
          </TouchableOpacity>
        </View>
      )}

      <FlatList
        data={favorites}
        keyExtractor={(item, idx) => `${item.id}-${idx}`}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <View style={styles.emptyCircle}>
              <Ionicons name="heart-outline" size={30} color={COLORS.favorite} />
            </View>
            <Text style={styles.emptyTitle}>Your liked vault is empty</Text>
            <Text style={styles.emptySub}>
              Tap the heart on any song to save it for instant replay and Hotspot sessions.
            </Text>
            <TouchableOpacity
              style={styles.exploreBtn}
              onPress={() => navigation.navigate('Home')}
            >
              <Text style={styles.exploreBtnText}>Discover Charts</Text>
            </TouchableOpacity>
          </View>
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 14,
    padding: 15,
    borderRadius: RADII.sheet,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: 'rgba(255, 59, 107, 0.34)',
  },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: RADII.card,
    backgroundColor: COLORS.favorite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overline: {
    color: COLORS.favorite,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  title: { color: COLORS.text, fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  subtitle: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 1 },
  actionBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  playAllBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingVertical: 11.5,
    borderRadius: RADII.pill,
  },
  playAllText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  shuffleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 11.5,
    borderRadius: RADII.pill,
  },
  shuffleText: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  list: { paddingHorizontal: 14, paddingBottom: 24 },
  emptyBox: {
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingTop: 58,
    gap: 10,
  },
  emptyCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.favoriteMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { color: COLORS.text, fontSize: 17, fontWeight: '800', marginTop: 4 },
  emptySub: { color: COLORS.textMuted, fontSize: 13.5, textAlign: 'center', lineHeight: 20 },
  exploreBtn: {
    marginTop: 8,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: RADII.pill,
  },
  exploreBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 },
});
