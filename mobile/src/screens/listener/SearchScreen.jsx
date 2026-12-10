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
import {
  AcrylicCard,
  FluidPressable,
  LivingAmbientBackdrop,
} from '../../components/LivingFlowUI';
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
      <LivingAmbientBackdrop variant="violet" />
      <View style={styles.header}>
        <View style={styles.topRow}>
          <View>
            <Text style={styles.eyebrow}>OPEN CATALOG</Text>
            <Text style={styles.title}>Search</Text>
          </View>
          <FluidPressable
            style={styles.locationBtn}
            onPress={() => setPickerVisible(true)}
          >
            <Ionicons name="location-sharp" size={13} color={COLORS.primaryGlow} />
            <Text style={styles.locationBtnText} numberOfLines={1}>
              {location.state}, {countryDisplay}
            </Text>
          </FluidPressable>
        </View>

        <AcrylicCard style={styles.searchBar}>
          <Ionicons name="search" size={18} color={COLORS.primaryGlow} />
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
        </AcrylicCard>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tagsRow}
        >
          {quickTags.map((tag) => {
            const active = query.trim().toLowerCase() === tag.toLowerCase();
            return (
              <FluidPressable
                key={tag}
                style={[styles.tagPill, active && styles.tagPillActive]}
                onPress={() => setQuery(tag)}
              >
                <Text style={[styles.tagText, active && styles.tagTextActive]}>{tag}</Text>
              </FluidPressable>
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
          contentContainerStyle={[
            styles.list,
            { paddingBottom: currentTrack ? 172 : 104 },
          ]}
          ListHeaderComponent={
            matchedAuthorName ? (
              <FluidPressable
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
              >
                <AcrylicCard elevated style={styles.authorBanner}>
                  <View style={styles.authorBadge}>
                    <Ionicons name="person" size={17} color={COLORS.ctaText} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.authorBannerTitle}>{matchedAuthorName}</Text>
                    <Text style={styles.authorBannerSub}>View artist catalog & filter songs</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
                </AcrylicCard>
              </FluidPressable>
            ) : null
          }
          ListEmptyComponent={
            <AcrylicCard style={styles.emptyBox}>
              <Ionicons name="search-outline" size={30} color={COLORS.primaryGlow} />
              <Text style={styles.emptyTitle}>
                {query.trim() ? 'No matching full tracks' : `Search ${location.state}`}
              </Text>
              <Text style={styles.empty}>
                {query.trim()
                  ? 'Try another song title or artist name.'
                  : 'Tap any mood capsule above or search your favorite artist.'}
              </Text>
            </AcrylicCard>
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
  eyebrow: {
    color: COLORS.primaryGlow,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: { color: COLORS.text, fontSize: 27, fontWeight: '800', letterSpacing: -0.6 },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    maxWidth: 192,
  },
  locationBtnText: { color: COLORS.text, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    paddingHorizontal: 14,
    gap: 10,
  },
  input: {
    flex: 1,
    color: COLORS.text,
    fontSize: 15,
    paddingVertical: 13,
  },
  tagsRow: { gap: 8, paddingVertical: 2 },
  tagPill: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  tagPillActive: {
    backgroundColor: COLORS.ctaBg,
    borderColor: COLORS.ctaBg,
  },
  tagText: { color: COLORS.textMuted, fontSize: 12.5, fontWeight: '600' },
  tagTextActive: { color: COLORS.ctaText, fontWeight: '700' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { paddingHorizontal: 16 },
  authorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginBottom: 12,
  },
  authorBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.primaryGlow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorBannerTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  authorBannerSub: { color: COLORS.textMuted, fontSize: 12 },
  emptyBox: {
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingVertical: 32,
    marginTop: 28,
    gap: 8,
  },
  emptyTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  empty: { color: COLORS.textMuted, fontSize: 13.5, textAlign: 'center', lineHeight: 20 },
});
