import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { musicApi } from '../../api/musicApi';
import { TrackRow } from '../../components/TrackRow';
import { useLibrary } from '../../context/LibraryContext';
import { useLocation } from '../../context/LocationContext';
import { usePlayer } from '../../context/PlayerContext';
import { extractPrimaryArtist } from '../../services/openCatalogService';
import { getCountryDisplayName } from '../../services/locationStore';
import { COLORS, RADII } from '../../theme/colors';

export function SearchScreen({ navigation }) {
  const { location, setPickerVisible } = useLocation();
  const { isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { currentTrack, playTrack } = usePlayer();
  const countryDisplay = getCountryDisplayName(location.countryName || location.countryCode);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const quickTags = useMemo(
    () => [
      location.musicTag,
      'Electronic',
      'Ambient',
      'Indie',
      'Chill',
      'Acoustic',
    ],
    [location.musicTag]
  );

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return undefined;
    }

    const handle = setTimeout(async () => {
      setSearching(true);
      try {
        const data = await musicApi.search(trimmed, 22, location);
        setResults(data);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(handle);
  }, [query, location]);

  const matchedAuthorName = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed || results.length === 0) return null;
    const hit = results.find((t) => (t.artistName || '').toLowerCase().includes(trimmed));
    return hit ? extractPrimaryArtist(hit.artistName) : null;
  }, [query, results]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.topRow}>
          <View>
            <Text style={styles.overline}>CATALOG SEARCH</Text>
            <Text style={styles.title}>Find Your Sound</Text>
          </View>
          <TouchableOpacity
            style={styles.locationBtn}
            onPress={() => setPickerVisible(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="location-sharp" size={14} color={COLORS.primary} />
            <Text style={styles.locationBtnText} numberOfLines={1}>
              {location.state}, {countryDisplay}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={COLORS.primaryGlow} />
          <TextInput
            style={styles.input}
            placeholder="Songs, artists, moods, albums..."
            placeholderTextColor={COLORS.textSubtle}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={19} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tagsRow}
        >
          {quickTags.map((tag) => {
            const active = query.trim().toLowerCase() === tag.toLowerCase();
            return (
              <TouchableOpacity
                key={tag}
                style={[styles.tagPill, active && styles.tagPillActive]}
                onPress={() => setQuery(tag)}
              >
                <Text style={[styles.tagText, active && styles.tagTextActive]}>{tag}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {searching ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item, idx) => `${item.id}-${idx}`}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            matchedAuthorName ? (
              <TouchableOpacity
                style={styles.authorBanner}
                onPress={() =>
                  navigation.navigate('AuthorProfile', {
                    author: {
                      name: matchedAuthorName,
                      role: 'Artist Spotlight',
                      imageUrl: results.find((r) => r.albumArtUrl)?.albumArtUrl || null,
                      location,
                    },
                  })
                }
                activeOpacity={0.82}
              >
                <View style={styles.authorBadge}>
                  <Ionicons name="person" size={17} color={COLORS.primaryGlow} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.authorBannerOverline}>ARTIST MATCH</Text>
                  <Text style={styles.authorBannerTitle}>{matchedAuthorName}</Text>
                  <Text style={styles.authorBannerSub}>Browse up to 200+ songs & filter discography</Text>
                </View>
                <View style={styles.chevronCircle}>
                  <Ionicons name="arrow-forward" size={15} color={COLORS.text} />
                </View>
              </TouchableOpacity>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="musical-notes-outline" size={28} color={COLORS.primaryGlow} />
              </View>
              <Text style={styles.emptyTitle}>
                {query.trim() ? 'No matching full tracks' : `Explore ${location.state}`}
              </Text>
              <Text style={styles.empty}>
                {query.trim()
                  ? 'Try searching another official song title or artist name.'
                  : 'Tap any vibe chip above or type a song title or artist to start listening.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              isActive={currentTrack?.id === item.id}
              isFavorite={isFavorite(item.id)}
              onPlay={(t) => playTrack(t, [t], { source: 'search' })}
              onToggleFavorite={toggleFavorite}
              onAddToPlaylist={openAddToPlaylist}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 10, gap: 12 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  overline: {
    color: COLORS.primaryGlow,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: { color: COLORS.text, fontSize: 24, fontWeight: '900', letterSpacing: -0.5 },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    maxWidth: 195,
  },
  locationBtnText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 16,
    gap: 10,
  },
  input: { flex: 1, color: COLORS.text, paddingVertical: 12, fontSize: 15, fontWeight: '500' },
  tagsRow: { gap: 8, paddingVertical: 2 },
  tagPill: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 14,
    paddingVertical: 7.5,
    borderRadius: RADII.pill,
  },
  tagPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  tagText: { color: COLORS.textMuted, fontSize: 12.5, fontWeight: '700' },
  tagTextActive: { color: '#FFFFFF' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { paddingHorizontal: 14, paddingBottom: 26 },
  authorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.borderActive,
    borderWidth: 1,
    borderRadius: RADII.card,
    padding: 13,
    marginBottom: 12,
    gap: 12,
  },
  authorBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorBannerOverline: {
    color: COLORS.primaryGlow,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  authorBannerTitle: { color: COLORS.text, fontSize: 15.5, fontWeight: '800' },
  authorBannerSub: { color: COLORS.textMuted, fontSize: 11.5, marginTop: 1 },
  chevronCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: { alignItems: 'center', paddingTop: 58, paddingHorizontal: 28, gap: 10 },
  emptyIconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  empty: { color: COLORS.textMuted, textAlign: 'center', fontSize: 13.5, lineHeight: 20 },
});
