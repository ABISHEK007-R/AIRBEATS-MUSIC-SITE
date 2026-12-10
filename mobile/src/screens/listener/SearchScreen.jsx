import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { useDownloads } from '../../context/DownloadContext';
import { useLibrary } from '../../context/LibraryContext';
import { useLocation } from '../../context/LocationContext';
import { usePlayer } from '../../context/PlayerContext';
import { extractPrimaryArtist } from '../../services/openCatalogService';
import { getCountryDisplayName } from '../../services/locationStore';
import { searchHistoryStore } from '../../services/searchHistoryStore';
import { COLORS, MONO_FONT, RADII } from '../../theme/colors';

export function SearchScreen({ navigation }) {
  const { location, setPickerVisible } = useLocation();
  const { isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { isOffline, isSlowConnection, downstreamKbps } = useDownloads();
  const { currentTrack, playTrack } = usePlayer();
  const countryDisplay = getCountryDisplayName(location.countryName || location.countryCode);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [recentSearches, setRecentSearches] = useState([]);
  const searchSeqRef = useRef(0);
  const abortRef = useRef(null);

  useEffect(() => {
    searchHistoryStore.load().then(setRecentSearches).catch(() => {});
  }, []);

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

  const runSearch = useCallback(
    async (rawText, { recordHistory = false } = {}) => {
      const trimmed = rawText.trim();
      abortRef.current?.abort?.();
      if (!trimmed) {
        setResults([]);
        setSearching(false);
        return;
      }

      searchSeqRef.current += 1;
      const seq = searchSeqRef.current;
      const controller = new AbortController();
      abortRef.current = controller;

      setSearching(true);
      try {
        const data = await musicApi.search(trimmed, 22, location, { signal: controller.signal });
        if (seq !== searchSeqRef.current) return;
        setResults(data);
        if (recordHistory || (data.length > 0 && trimmed.length >= 2)) {
          searchHistoryStore.recordQuery(trimmed).then(setRecentSearches).catch(() => {});
        }
      } catch {
        if (seq === searchSeqRef.current) setResults([]);
      } finally {
        if (seq === searchSeqRef.current) setSearching(false);
      }
    },
    [location]
  );

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      abortRef.current?.abort?.();
      setResults([]);
      setSearching(false);
      return undefined;
    }

    const delayMs = isSlowConnection ? 520 : 400;
    const handle = setTimeout(() => {
      runSearch(trimmed, { recordHistory: true });
    }, delayMs);

    return () => clearTimeout(handle);
  }, [query, isSlowConnection, runSearch]);

  const handleSelectHistory = useCallback(
    (term) => {
      setQuery(term);
      searchHistoryStore.recordQuery(term).then(setRecentSearches).catch(() => {});
    },
    []
  );

  const handleRemoveHistoryItem = useCallback((term) => {
    searchHistoryStore.removeQuery(term).then(setRecentSearches).catch(() => {});
  }, []);

  const handleClearHistory = useCallback(() => {
    searchHistoryStore.clearAll().then(setRecentSearches).catch(() => {});
  }, []);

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
            <Text style={styles.eyebrow}>MONOLITH // CATALOG SEARCH</Text>
            <Text style={styles.title}>SEARCH</Text>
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
            placeholder={isOffline ? 'Search your downloaded songs' : 'Songs, artists, or albums'}
            placeholderTextColor={COLORS.textSubtle}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => runSearch(query, { recordHistory: true })}
            returnKeyType="search"
            autoCapitalize="none"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </AcrylicCard>

        {(isOffline || isSlowConnection) && (
          <View style={styles.netStrip}>
            <Ionicons
              name={isOffline ? 'cloud-offline-outline' : 'speedometer-outline'}
              size={13}
              color={isOffline ? COLORS.gold : COLORS.primaryGlow}
            />
            <Text style={styles.netStripText}>
              {isOffline
                ? 'Offline Mode • Showing locally downloaded songs'
                : `Adaptive Slow-Network Mode (${downstreamKbps || '<400'} kbps)`}
            </Text>
          </View>
        )}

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
                onPress={() => handleSelectHistory(tag)}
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
          <Text style={styles.searchingHint}>
            {isSlowConnection ? 'Optimizing fetch for slow network...' : 'Searching catalog...'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item, idx) => `${item.id}-${idx}`}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={5}
          removeClippedSubviews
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
            !query.trim() && recentSearches.length > 0 ? (
              <AcrylicCard style={styles.historyCard}>
                <View style={styles.historyHeader}>
                  <Text style={styles.historyTitle}>Recently Searched</Text>
                  <TouchableOpacity onPress={handleClearHistory}>
                    <Text style={styles.clearAllText}>Clear All</Text>
                  </TouchableOpacity>
                </View>

                {recentSearches.map((term) => (
                  <View key={term} style={styles.historyRow}>
                    <TouchableOpacity
                      style={styles.historyTermBtn}
                      onPress={() => handleSelectHistory(term)}
                    >
                      <Ionicons name="time-outline" size={16} color={COLORS.textMuted} />
                      <Text style={styles.historyTermText} numberOfLines={1}>
                        {term}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleRemoveHistoryItem(term)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="close" size={16} color={COLORS.textSubtle} />
                    </TouchableOpacity>
                  </View>
                ))}
              </AcrylicCard>
            ) : (
              <AcrylicCard style={styles.emptyBox}>
                <Ionicons name="search-outline" size={30} color={COLORS.primaryGlow} />
                <Text style={styles.emptyTitle}>
                  {query.trim()
                    ? isOffline
                      ? 'No matching downloaded songs'
                      : 'No matching full tracks'
                    : `Search ${location.state}`}
                </Text>
                <Text style={styles.empty}>
                  {query.trim()
                    ? isOffline
                      ? 'Connect to the internet or try searching one of your offline tracks.'
                      : 'Try another song title or artist name.'
                    : 'Tap any mood capsule above or search your favorite artist.'}
                </Text>
              </AcrylicCard>
            )
          }
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              isActive={currentTrack?.id === item.id}
              isFavorite={isFavorite(item.id)}
              onPlay={(t) => {
                if (query.trim()) {
                  searchHistoryStore.recordQuery(query.trim()).then(setRecentSearches).catch(() => {});
                }
                playTrack(t, [t], { source: 'search' });
              }}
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
    fontFamily: MONO_FONT,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  title: { color: COLORS.text, fontSize: 22, fontWeight: '900', letterSpacing: 0.4 },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.tile,
    maxWidth: 185,
  },
  locationBtnText: { color: COLORS.text, fontFamily: MONO_FONT, fontSize: 11, fontWeight: '700', flexShrink: 1 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADII.tile,
    paddingHorizontal: 12,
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
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
  searchingHint: { color: COLORS.textMuted, fontSize: 12.5 },
  netStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.surface,
  },
  netStripText: { color: COLORS.textMuted, fontSize: 11.5, fontWeight: '600' },
  historyCard: { padding: 14, gap: 6, marginTop: 4 },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  historyTitle: { color: COLORS.text, fontSize: 14.5, fontWeight: '800' },
  clearAllText: { color: COLORS.primaryGlow, fontSize: 12.5, fontWeight: '700' },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    gap: 10,
  },
  historyTermBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  historyTermText: { color: COLORS.text, fontSize: 14, fontWeight: '500', flexShrink: 1 },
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
