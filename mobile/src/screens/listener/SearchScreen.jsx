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
          <Text style={styles.title}>Search</Text>
          <TouchableOpacity
            style={styles.locationBtn}
            onPress={() => setPickerVisible(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="location-sharp" size={13} color={COLORS.primaryGlow} />
            <Text style={styles.locationBtnText} numberOfLines={1}>
              {location.state}, {countryDisplay}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={COLORS.textMuted} />
          <TextInput
            style={styles.input}
            placeholder="Songs, artists, or albums"
            placeholderTextColor={COLORS.textSubtle}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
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
                      role: 'Artist',
                      imageUrl: results.find((r) => r.albumArtUrl)?.albumArtUrl || null,
                      location,
                    },
                  })
                }
                activeOpacity={0.8}
              >
                <View style={styles.authorBadge}>
                  <Ionicons name="person" size={17} color={COLORS.ctaText} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.authorBannerTitle}>{matchedAuthorName}</Text>
                  <Text style={styles.authorBannerSub}>View artist catalog & search songs</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
              </TouchableOpacity>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="search-outline" size={30} color={COLORS.textSubtle} />
              <Text style={styles.emptyTitle}>
                {query.trim() ? 'No matching full tracks' : `Search ${location.state}`}
              </Text>
              <Text style={styles.empty}>
                {query.trim()
                  ? 'Try another song title or artist name.'
                  : 'Tap any mood chip above or search your favorite artist.'}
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
  header: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 10, gap: 12 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: { color: COLORS.text, fontSize: 27, fontWeight: '800', letterSpacing: -0.6 },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    maxWidth: 190,
  },
  locationBtnText: { color: COLORS.text, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.tile,
    paddingHorizontal: 14,
    gap: 10,
  },
  input: { flex: 1, color: COLORS.text, paddingVertical: 12, fontSize: 15 },
  tagsRow: { gap: 8, paddingVertical: 2 },
  tagPill: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
  },
  tagPillActive: { backgroundColor: COLORS.ctaBg },
  tagText: { color: COLORS.textMuted, fontSize: 12.5, fontWeight: '600' },
  tagTextActive: { color: COLORS.ctaText },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { paddingHorizontal: 14, paddingBottom: 24 },
  authorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: 13,
    marginBottom: 12,
    gap: 12,
  },
  authorBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.ctaBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorBannerTitle: { color: COLORS.text, fontSize: 15.5, fontWeight: '700' },
  authorBannerSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 1 },
  emptyBox: { alignItems: 'center', paddingTop: 64, paddingHorizontal: 28, gap: 8 },
  emptyTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700', marginTop: 4 },
  empty: { color: COLORS.textMuted, textAlign: 'center', fontSize: 13.5, lineHeight: 20 },
});
