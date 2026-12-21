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
import { AirBeatsLogo } from '../../components/AirBeatsLogo';
import {
  GlassSurface,
  GlassPressable,
  GlassBackdrop,
  SectionRule,
} from '../../components/PureGlassUI';
import { PlaylistThumbnail } from '../../components/PlaylistThumbnail';
import { TrackRow } from '../../components/TrackRow';
import { useDownloads } from '../../context/DownloadContext';
import { useLibrary } from '../../context/LibraryContext';
import { useLocation } from '../../context/LocationContext';
import { usePlayer } from '../../context/PlayerContext';
import { useTheme } from '../../context/ThemeContext';
import { genrePlaylistsService } from '../../services/genrePlaylistsService';
import { extractPrimaryArtist } from '../../services/openCatalogService';
import { getCountryDisplayName, getStateLanguageProfile } from '../../services/locationStore';
import { searchHistoryStore } from '../../services/searchHistoryStore';
import { MONO_FONT, RADII, SPACING } from '../../theme/colors';

export function SearchScreen({ navigation, route }) {
  const { colors } = useTheme();
  const { location, setPickerVisible } = useLocation();
  const { playlists, isFavorite, toggleFavorite, openAddToPlaylist } = useLibrary();
  const { isOffline, isSlowConnection, downstreamKbps } = useDownloads();
  const { currentTrack, playTrack } = usePlayer();
  const countryDisplay = getCountryDisplayName(location.countryName || location.countryCode);
  const langProfile = getStateLanguageProfile(location);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [recentSearches, setRecentSearches] = useState([]);
  const [genrePlaylists, setGenrePlaylists] = useState(() =>
    genrePlaylistsService.getGenreDefinitions(location)
  );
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

  useEffect(() => {
    genrePlaylistsService
      .loadCachedGenresForLocation(location)
      .then(setGenrePlaylists)
      .catch(() => {});
  }, [location]);

  const matchedPlaylists = useMemo(() => {
    const q = query.trim().toLowerCase();
    const customItems = (playlists || []).map((pl) => ({
      kind: 'CUSTOM',
      key: `custom-${pl.publicId}`,
      title: pl.name,
      sub: `${pl.trackCount} ${pl.trackCount === 1 ? 'song' : 'songs'}`,
      tracks: pl.tracks || [],
      coverUrl: pl.coverImageUrl || null,
      accent: colors.primaryGlow,
      icon: 'albums',
      onPress: () => navigation.navigate('PlaylistDetail', { publicId: pl.publicId }),
    }));
    const genreItems = (genrePlaylists || []).map((g) => ({
      kind: 'GENRE',
      key: `genre-${g.id}`,
      title: g.title,
      sub: `${langProfile.displayLanguage} • ${g.trackCount} songs`,
      tracks: g.tracks || [],
      coverUrls: g.coverUrls || [],
      accent: g.accent,
      icon: g.icon || 'musical-notes',
      onPress: () => navigation.navigate('GenrePlaylist', { genre: { ...g, location } }),
    }));
    const combined = [...customItems, ...genreItems];
    if (!q) return genreItems.slice(0, 4);
    return combined.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.sub.toLowerCase().includes(q)
    );
  }, [query, playlists, genrePlaylists, colors.primaryGlow, langProfile.displayLanguage, location, navigation]);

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
      <GlassBackdrop />
      <View style={[styles.header, { borderBottomColor: colors.glassBorderSubtle }]}>
        <View style={styles.topRow}>
          <View style={styles.searchBrandRow}>
            <GlassPressable
              style={[styles.backBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
              onPress={() => navigation.navigate('Home')}
              accessibilityLabel="Back to Home"
            >
              <Ionicons name="chevron-back" size={17} color={colors.text} />
            </GlassPressable>
            <AirBeatsLogo size={28} />
            <View>
              <Text style={[styles.title, { color: colors.text }]}>AirBeats</Text>
              <Text style={[styles.sub, { color: colors.textMuted }]}>
                {location.state.toUpperCase()} // {langProfile.displayLanguage.toUpperCase()}
              </Text>
            </View>
          </View>
          <GlassPressable
            style={[styles.locationBtn, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
            onPress={() => setPickerVisible(true)}
          >
            <Ionicons name="location-sharp" size={12} color={colors.primaryGlow} />
            <Text style={[styles.locationBtnText, { color: colors.text }]} numberOfLines={1}>
              {location.state}, {countryDisplay}
            </Text>
          </GlassPressable>
        </View>

        <GlassSurface style={styles.searchBar}>
          <Text style={[styles.promptPrefix, { color: colors.primaryGlow }]}>//</Text>
          <TextInput
            style={[styles.input, { color: colors.text }]}
            placeholder={isOffline ? 'Search offline downloads...' : 'Query songs, artists, albums'}
            placeholderTextColor={colors.textSubtle}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => runSearch(query, { recordHistory: true })}
            returnKeyType="search"
            autoCapitalize="none"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </GlassSurface>

        {(isOffline || isSlowConnection) && (
          <View style={[styles.netStrip, { backgroundColor: colors.glassFill, borderColor: colors.glassBorderSubtle }]}>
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

        <View style={styles.tagsWrapGrid}>
          {quickTags.map((tag) => {
            const active = query.trim().toLowerCase() === tag.toLowerCase();
            return (
              <GlassPressable
                key={tag}
                style={[
                  styles.tagCell,
                  {
                    backgroundColor: active ? colors.ctaBg : colors.glassFill,
                    borderColor: active ? colors.ctaBg : colors.glassBorder,
                  },
                ]}
                onPress={() => handleSelectHistory(tag)}
              >
                <Text
                  style={[
                    styles.tagText,
                    { color: active ? colors.ctaText : colors.textMuted },
                    active && { fontWeight: '800' },
                  ]}
                >
                  {tag}
                </Text>
              </GlassPressable>
            );
          })}
        </View>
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
            { paddingBottom: currentTrack ? 176 : 104 },
          ]}
          ListHeaderComponent={
            <View style={{ gap: 12 }}>
              {matchedAuthorName ? (
                <GlassPressable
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
                  <GlassSurface elevated leftAccentColor={colors.primaryGlow} style={styles.authorBanner}>
                    <View style={[styles.authorBadge, { backgroundColor: colors.primaryMuted }]}>
                      <Ionicons name="person" size={17} color={colors.primaryGlow} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.authorBannerTitle, { color: colors.text }]}>
                        {matchedAuthorName}
                      </Text>
                      <Text style={[styles.authorBannerSub, { color: colors.textMuted }]}>
                        OPEN ARTIST CATALOG
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                  </GlassSurface>
                </GlassPressable>
              ) : null}

              {query.trim() && matchedPlaylists.length > 0 ? (
                <View style={styles.playlistShelfSection}>
                  <SectionRule
                    code="MIX"
                    title="Matching Playlists"
                    rightText={`${matchedPlaylists.length}`}
                  />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.playlistShelfRow}
                  >
                    {matchedPlaylists.map((pl) => (
                      <GlassPressable
                        key={pl.key}
                        style={[
                          styles.playlistSearchCard,
                          { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
                        ]}
                        onPress={pl.onPress}
                      >
                        <PlaylistThumbnail
                          tracks={pl.tracks}
                          coverUrls={pl.coverUrls}
                          coverUrl={pl.coverUrl}
                          size={46}
                          accentColor={pl.accent}
                          iconName={pl.icon}
                        />
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={[styles.playlistSearchTitle, { color: colors.text }]} numberOfLines={1}>
                            {pl.title}
                          </Text>
                          <Text style={[styles.playlistSearchSub, { color: colors.textMuted }]} numberOfLines={1}>
                            {pl.sub}
                          </Text>
                        </View>
                      </GlassPressable>
                    ))}
                  </ScrollView>
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            !query.trim() ? (
              <View style={{ gap: 18 }}>
                {recentSearches.length > 0 && (
                  <GlassSurface style={styles.historyCard}>
                    <View style={styles.historyHeader}>
                      <Text style={[styles.historyTitle, { color: colors.text }]}>Recently Searched</Text>
                      <TouchableOpacity
                        style={[styles.clearBox, { borderColor: colors.glassBorder }]}
                        onPress={handleClearHistory}
                      >
                        <Text style={[styles.clearAllText, { color: colors.primaryGlow }]}>Clear All</Text>
                      </TouchableOpacity>
                    </View>

                    <View style={styles.recentChipWrap}>
                      {recentSearches.map((term) => (
                        <View
                          key={term}
                          style={[
                            styles.recentChip,
                            { backgroundColor: colors.bgDeep, borderColor: colors.glassBorder },
                          ]}
                        >
                          <TouchableOpacity
                            style={styles.recentChipTextBtn}
                            onPress={() => handleSelectHistory(term)}
                          >
                            <Text style={[styles.recentChipText, { color: colors.text }]} numberOfLines={1}>
                              {term}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.recentChipRemoveBtn}
                            onPress={() => handleRemoveHistoryItem(term)}
                            hitSlop={{ top: 6, bottom: 6, left: 4, right: 6 }}
                          >
                            <Ionicons name="close" size={13} color={colors.textSubtle} />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  </GlassSurface>
                )}

                {matchedPlaylists.length > 0 ? (
                  <View style={styles.playlistShelfSection}>
                    <SectionRule
                      code="MIX"
                      title={`${langProfile.displayLanguage} Playlists`}
                      rightText={location.state}
                    />
                    <View style={{ gap: 10 }}>
                      {matchedPlaylists.map((pl) => (
                        <GlassPressable
                          key={pl.key}
                          style={[
                            styles.playlistSearchRow,
                            { backgroundColor: colors.glassFill, borderColor: colors.glassBorder },
                          ]}
                          onPress={pl.onPress}
                        >
                          <PlaylistThumbnail
                            tracks={pl.tracks}
                            coverUrls={pl.coverUrls}
                            coverUrl={pl.coverUrl}
                            size={48}
                            accentColor={pl.accent}
                            iconName={pl.icon}
                          />
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={[styles.playlistSearchTitle, { color: colors.text }]} numberOfLines={1}>
                              {pl.title}
                            </Text>
                            <Text style={[styles.playlistSearchSub, { color: colors.textMuted }]} numberOfLines={1}>
                              {pl.sub}
                            </Text>
                          </View>
                          <Ionicons name="chevron-forward" size={16} color={colors.textSubtle} />
                        </GlassPressable>
                      ))}
                    </View>
                  </View>
                ) : (
                  <GlassSurface style={styles.emptyBox}>
                    <Ionicons name="search-outline" size={30} color={colors.primaryGlow} />
                    <Text style={[styles.emptyTitle, { color: colors.text }]}>
                      Search {langProfile.displayLanguage} & Global Music
                    </Text>
                    <Text style={[styles.empty, { color: colors.textMuted }]}>
                      Tap any quick tag above or search your favorite track.
                    </Text>
                  </GlassSurface>
                )}
              </View>
            ) : (
              <GlassSurface style={styles.emptyBox}>
                <Ionicons name="search-outline" size={30} color={colors.primaryGlow} />
                <Text style={[styles.emptyTitle, { color: colors.text }]}>
                  {isOffline ? 'No matching downloaded songs' : 'No matching full tracks'}
                </Text>
                <Text style={[styles.empty, { color: colors.textMuted }]}>
                  {isOffline
                    ? 'Connect online or search one of your offline downloads.'
                    : 'Try another song title or artist name.'}
                </Text>
              </GlassSurface>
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
  header: {
    paddingHorizontal: SPACING.screenX,
    paddingTop: 10,
    paddingBottom: 11,
    borderBottomWidth: 1,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  searchBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  backBtn: {
    width: 30,
    height: 30,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentChipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    paddingTop: 4,
  },
  recentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingLeft: 9,
    paddingRight: 5,
    paddingVertical: 5,
    gap: 5,
    maxWidth: '100%',
  },
  recentChipTextBtn: {
    maxWidth: 180,
  },
  recentChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  recentChipRemoveBtn: {
    padding: 2,
  },
  title: { fontSize: 19, fontWeight: '900', letterSpacing: -0.4 },
  sub: { fontFamily: MONO_FONT, fontSize: 10, marginTop: 1 },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 32,
    borderRadius: RADII.control,
    maxWidth: 184,
  },
  locationBtnText: { fontSize: 11.5, fontWeight: '700', flexShrink: 1 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADII.control,
    paddingHorizontal: 12,
    gap: 8,
  },
  promptPrefix: { fontFamily: MONO_FONT, fontSize: 13, fontWeight: '900' },
  input: { flex: 1, fontSize: 14, paddingVertical: 10 },
  netStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.xs,
  },
  netStripText: { fontSize: 11, fontWeight: '600' },
  tagsWrapGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagCell: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.control,
  },
  tagText: { fontSize: 11.5, fontWeight: '700' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
  searchingHint: { fontSize: 12.5 },
  list: { paddingHorizontal: SPACING.screenX, paddingTop: 10 },
  authorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingRight: 12,
    paddingLeft: 15,
    marginBottom: 4,
  },
  authorBadge: {
    width: 38,
    height: 38,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorBannerTitle: { fontSize: 14.5, fontWeight: '800' },
  authorBannerSub: { fontFamily: MONO_FONT, fontSize: 10, marginTop: 2 },
  playlistShelfSection: { gap: 8, marginBottom: 4 },
  playlistShelfRow: { gap: 8, paddingVertical: 2 },
  playlistSearchCard: {
    width: 186,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.tile,
    padding: 8,
    gap: 9,
  },
  playlistSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.tile,
    padding: 8,
    gap: 10,
  },
  playlistSearchTitle: { fontSize: 13, fontWeight: '800' },
  playlistSearchSub: { fontSize: 10.5 },
  historyCard: { padding: 13, gap: 6, marginTop: 2 },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  historyTitle: { fontFamily: MONO_FONT, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  clearBox: {
    borderWidth: 1,
    borderRadius: RADII.xs,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  clearAllText: { fontFamily: MONO_FONT, fontSize: 10, fontWeight: '800' },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderTopWidth: 1,
    gap: 8,
  },
  historyTermBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 },
  historyDelBtn: { paddingLeft: 6 },
  historyCode: { fontFamily: MONO_FONT, fontSize: 11, fontWeight: '700' },
  historyTermText: { fontSize: 13.5, fontWeight: '600', flexShrink: 1 },
  emptyBox: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 28,
    marginTop: 18,
    gap: 10,
  },
  emptyTitle: { fontSize: 15.5, fontWeight: '700', textAlign: 'center' },
  empty: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
});
