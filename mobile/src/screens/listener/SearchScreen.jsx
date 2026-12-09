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

  // Surface a matching author shortcut when query aligns closely with a result's artist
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
            <Ionicons name="location-sharp" size={14} color={COLORS.primary} />
            <Text style={styles.locationBtnText} numberOfLines={1}>
              {location.state}, {countryDisplay}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={COLORS.textMuted} />
          <TextInput
            style={styles.input}
            placeholder="Search songs, artists, or albums..."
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
                  <Ionicons name="person" size={16} color={COLORS.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.authorBannerTitle}>{matchedAuthorName}</Text>
                  <Text style={styles.authorBannerSub}>View artist songs & search profile</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
              </TouchableOpacity>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="musical-notes-outline" size={30} color={COLORS.textSubtle} />
              <Text style={styles.empty}>
                {query.trim()
                  ? 'No matching full-length songs found. Try another title or artist.'
                  : `Search songs or authors in ${location.state}, ${countryDisplay}.`}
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
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, gap: 10 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: { color: COLORS.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.4 },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.borderSubtle,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    maxWidth: 200,
  },
  locationBtnText: {
    color: COLORS.text,
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderSubtle,
    borderWidth: 1,
    borderRadius: RADII.tile,
    paddingHorizontal: 14,
    gap: 10,
  },
  input: { flex: 1, color: COLORS.text, paddingVertical: 12, fontSize: 15 },
  tagsRow: { gap: 8, paddingVertical: 2 },
  tagPill: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  tagPillActive: {
    backgroundColor: COLORS.primaryMuted,
  },
  tagText: { color: COLORS.textMuted, fontSize: 12.5, fontWeight: '600' },
  tagTextActive: { color: COLORS.primary },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { paddingHorizontal: 12, paddingBottom: 24 },
  authorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderSubtle,
    borderWidth: 1,
    borderRadius: RADII.tile,
    padding: 11,
    marginBottom: 8,
    gap: 10,
  },
  authorBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorBannerTitle: { color: COLORS.text, fontSize: 14.5, fontWeight: '700' },
  authorBannerSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 1 },
  emptyBox: {
    marginTop: 52,
    paddingHorizontal: 28,
    alignItems: 'center',
    gap: 10,
  },
  empty: { color: COLORS.textMuted, textAlign: 'center', fontSize: 13.5, lineHeight: 20 },
});
