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
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Favorite Songs</Text>
          <Text style={styles.subtitle}>
            {favorites.length} {favorites.length === 1 ? 'saved track' : 'saved tracks'}
          </Text>
        </View>
      </View>

      {favorites.length > 0 && (
        <View style={styles.actionBar}>
          <TouchableOpacity style={styles.playAllBtn} onPress={handlePlayAll}>
            <Ionicons name="play" size={17} color={COLORS.bg} />
            <Text style={styles.playAllText}>Play All</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.shuffleBtn} onPress={handleShufflePlay}>
            <Ionicons name="shuffle" size={18} color={COLORS.text} />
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
            <Ionicons name="heart-outline" size={34} color={COLORS.textSubtle} />
            <Text style={styles.emptyTitle}>No favorite songs yet</Text>
            <Text style={styles.emptySub}>
              Tap the heart icon on any song while browsing or listening to save it here.
            </Text>
            <TouchableOpacity
              style={styles.exploreBtn}
              onPress={() => navigation.navigate('Home')}
            >
              <Text style={styles.exploreBtnText}>Browse Songs</Text>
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
  header: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 10,
  },
  title: { color: COLORS.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { color: COLORS.textMuted, fontSize: 13, marginTop: 2 },
  actionBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  playAllBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingVertical: 11,
    borderRadius: RADII.tile,
  },
  playAllText: { color: COLORS.bg, fontSize: 14, fontWeight: '700' },
  shuffleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceElevated,
    paddingVertical: 11,
    borderRadius: RADII.tile,
  },
  shuffleText: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
  list: { paddingHorizontal: 12, paddingBottom: 24 },
  emptyBox: {
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingTop: 64,
    gap: 10,
  },
  emptyTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700', marginTop: 4 },
  emptySub: { color: COLORS.textMuted, fontSize: 13.5, textAlign: 'center', lineHeight: 20 },
  exploreBtn: {
    marginTop: 8,
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADII.tile,
  },
  exploreBtnText: { color: COLORS.text, fontWeight: '600', fontSize: 13.5 },
});
