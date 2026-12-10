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
import { useTheme } from '../../context/ThemeContext';
import { extractPrimaryArtist } from '../../services/openCatalogService';
import { getCountryDisplayName, getStateLanguageProfile } from '../../services/locationStore';
import { searchHistoryStore } from '../../services/searchHistoryStore';
import { RADII } from '../../theme/colors';

export function SearchScreen({ navigation, route }) {
  const { colors } = useTheme();
  const { location, setPickerVisible } = useLocation();
  const { isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { isOffline, isSlowConnection, downstreamKbps } = useDownloads();
  const { currentTrack, playTrack } = usePlayer();
  const countryDisplay = getCountryDisplayName(location.countryName || location.countryCode);
  const langProfile = getStateLanguageProfile(location);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [recentSearches, setRecentSearches] = useState([]);
  const searchSeqRef = useRef(0);
  const abortRef = useRef(null);
  const leftSearchTabRef = useRef(false);

  const tabFocusNonce = route?.params?.tabFocusNonce;

  // Reset stale transient query/results cleanly when user switches away to Home/Vault and comes back
  useEffect(() => {
    const parentTab = navigation.getParent();
    const unsubTabBlur = parentTab?.addListener('blur', () => {
      leftSearchTabRef.current = true;
      abortRef.current?.abort?.();
      searchSeqRef.current += 1;
      setSearching(false);
      setQuery('');
      setResults([]);
    });
    const unsubScreenFocus = navigation.addListener('focus', () => {
      searchHistoryStore.load().then(setRecentSearches).catch(() => {});
      if (leftSearchTabRef.current) {
        leftSearchTabRef.current = false;
        setQuery('');
        setResults([]);
        setSearching(false);
      }
    });
    return () => {
      unsubTabBlur?.();
      unsubScreenFocus();
    };
  }, [navigation]);

  useEffect(() => {
    if (tabFocusNonce) {
      abortRef.current?.abort?.();
      searchSeqRef.current += 1;
      setQuery('');
      setResults([]);
      setSearching(false);
      searchHistoryStore.load().then(setRecentSearches).catch(() => {});
    }
  }, [tabFocusNonce]);

  useEffect(() => {
    searchHistoryStore.load().then(setRecentSearches).catch(() => {});
  }, []);

  const quickTags = useMemo(
    () => [
      langProfile.displayLanguage,
      location.musicTag,
      'Love Songs',
      'Chill',
      'Workout',
      'Acoustic',
    ],
    [langProfile.displayLanguage, location.musicTag]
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

    const delayMs = isSlowConnection ? 520 : 380;
    const handle = setTimeout(() => {
      runSearch(trimmed, { recordHistory: true });
    }, delayMs);

    return () => clearTimeout(handle);
  }, [query, isSlowConnection, runSearch]);

  const handleSelectHistory = useCallback((term) => {
    setQuery(term);
    searchHistoryStore.recordQuery(term).then(setRecentSearches).catch(() => {});
  }, []);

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
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top', 'left', 'right']}>
      <LivingAmbientBackdrop variant="blue" />
      <View style={styles.header}>
        <View style={styles.topRow}>
          <View>
            <Text style={[styles.title, { color: colors.text }]}>Search</Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>
              {location.state} ({langProfile.displayLanguage})
            </Text>
          </View>
          <FluidPressable
            style={[styles.locationBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => setPickerVisible(true)}
          >
            <Ionicons name="location-sharp" size={13} color={colors.primaryGlow} />
            <Text style={[styles.locationBtnText, { color: colors.text }]} numberOfLines={1}>
              {location.state}, {countryDisplay}
            </Text>
          </FluidPressable>
        </View>

        <AcrylicCard style={styles.searchBar}>
          <Ionicons name="search" size={18} color={colors.primaryGlow} />
          <TextInput
            style={[styles.input, { color: colors.text }]}
            placeholder={isOffline ? 'Search offline downloads...' : 'Songs, artists, or albums'}
            placeholderTextColor={colors.textSubtle}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => runSearch(query, { recordHistory: true })}
            returnKeyType="search"
            autoCapitalize="none"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </AcrylicCard>

        {(isOffline || isSlowConnection) && (
          <View style={[styles.netStrip, { backgroundColor: colors.surface }]}>
            <Ionicons
              name={isOffline ? 'cloud-offline-outline' : 'speedometer-outline'}
              size={13}
              color={isOffline ? colors.gold : colors.primaryGlow}
            />
            <Text style={[styles.netStripText, { color: colors.textMuted }]}>
              {isOffline
                ? 'Offline Mode • Searching downloaded songs'
                : `Slow network (${downstreamKbps || '<400'} kbps) • Adaptive search active`}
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
                style={[
                  styles.tagPill,
                  {
                    backgroundColor: active ? colors.ctaBg : colors.surface,
                    borderColor: active ? colors.ctaBg : colors.border,
                  },
                ]}
                onPress={() => handleSelectHistory(tag)}
              >
                <Text
                  style={[
                    styles.tagText,
                    { color: active ? colors.ctaText : colors.textMuted },
                    active && { fontWeight: '700' },
                  ]}
                >
                  {tag}
                </Text>
              </FluidPressable>
            );
          })}
        </ScrollView>
      </View>

      {searching ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.searchingHint, { color: colors.textMuted }]}>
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
            { paddingBottom: currentTrack ? 154 : 88 },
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
                  <View style={[styles.authorBadge, { backgroundColor: colors.primaryMuted }]}>
                    <Ionicons name="person" size={17} color={colors.primaryGlow} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.authorBannerTitle, { color: colors.text }]}>
                      {matchedAuthorName}
                    </Text>
                    <Text style={[styles.authorBannerSub, { color: colors.textMuted }]}>
                      View artist catalog & filter songs
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </AcrylicCard>
              </FluidPressable>
            ) : null
          }
          ListEmptyComponent={
            !query.trim() && recentSearches.length > 0 ? (
              <AcrylicCard style={styles.historyCard}>
                <View style={styles.historyHeader}>
                  <Text style={[styles.historyTitle, { color: colors.text }]}>Recently Searched</Text>
                  <TouchableOpacity onPress={handleClearHistory}>
                    <Text style={[styles.clearAllText, { color: colors.primaryGlow }]}>Clear All</Text>
                  </TouchableOpacity>
                </View>

                {recentSearches.map((term) => (
                  <View
                    key={term}
                    style={[styles.historyRow, { borderTopColor: colors.borderSubtle }]}
                  >
                    <TouchableOpacity
                      style={styles.historyTermBtn}
                      onPress={() => handleSelectHistory(term)}
                    >
                      <Ionicons name="time-outline" size={16} color={colors.textMuted} />
                      <Text style={[styles.historyTermText, { color: colors.text }]} numberOfLines={1}>
                        {term}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleRemoveHistoryItem(term)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="close" size={16} color={colors.textSubtle} />
                    </TouchableOpacity>
                  </View>
                ))}
              </AcrylicCard>
            ) : (
              <AcrylicCard style={styles.emptyBox}>
                <Ionicons name="search-outline" size={30} color={colors.primaryGlow} />
                <Text style={[styles.emptyTitle, { color: colors.text }]}>
                  {query.trim()
                    ? isOffline
                      ? 'No matching downloaded songs'
                      : 'No matching full tracks'
                    : `Search ${langProfile.displayLanguage} & Global Music`}
                </Text>
                <Text style={[styles.empty, { color: colors.textMuted }]}>
                  {query.trim()
                    ? isOffline
                      ? 'Connect online or search one of your offline downloads.'
                      : 'Try another song title or artist name.'
                    : 'Tap any quick tag above or search your favorite track.'}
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
  safe: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, gap: 11 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: { fontSize: 25, fontWeight: '800', letterSpacing: -0.5 },
  sub: { fontSize: 12, marginTop: 1 },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    maxWidth: 185,
  },
  locationBtnText: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADII.tile,
    paddingHorizontal: 13,
    gap: 10,
  },
  input: { flex: 1, fontSize: 15, paddingVertical: 12 },
  netStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.xs,
  },
  netStripText: { fontSize: 11.5, fontWeight: '600' },
  tagsRow: { gap: 8, paddingVertical: 2 },
  tagPill: {
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  tagText: { fontSize: 12.5, fontWeight: '600' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
  searchingHint: { fontSize: 12.5 },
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorBannerTitle: { fontSize: 15, fontWeight: '700' },
  authorBannerSub: { fontSize: 12 },
  historyCard: { padding: 14, gap: 6, marginTop: 4 },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  historyTitle: { fontSize: 14.5, fontWeight: '800' },
  clearAllText: { fontSize: 12.5, fontWeight: '700' },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderTopWidth: 1,
    gap: 10,
  },
  historyTermBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  historyTermText: { fontSize: 14, fontWeight: '500', flexShrink: 1 },
  emptyBox: {
    alignItems: 'center',
    paddingHorizontal: 26,
    paddingVertical: 30,
    marginTop: 22,
    gap: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  empty: { fontSize: 13.5, textAlign: 'center', lineHeight: 20 },
});
