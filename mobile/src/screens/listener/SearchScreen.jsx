import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { musicApi } from '../../api/musicApi';
import { playlistApi } from '../../api/playlistApi';
import { TrackRow } from '../../components/TrackRow';
import { useLocation } from '../../context/LocationContext';
import { usePlayer } from '../../context/PlayerContext';
import { COLORS, RADII } from '../../theme/colors';
import { getCountryDisplayName } from '../../services/locationStore';

export function SearchScreen() {
  const { location, setPickerVisible } = useLocation();
  const { currentTrack, playTrack } = usePlayer();
  const countryDisplay = getCountryDisplayName(location.countryName || location.countryCode);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedTrack, setSelectedTrack] = useState(null);

  const quickTags = [
    location.musicTag,
    'Electronic',
    'Ambient',
    'Indie',
    'Chill',
    'Acoustic',
  ];

  useEffect(() => {
    playlistApi.getMyPlaylists().then(setPlaylists).catch(() => {});
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return undefined;
    }

    const handle = setTimeout(async () => {
      setSearching(true);
      try {
        const data = await musicApi.search(trimmed, 20, location);
        setResults(data);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => clearTimeout(handle);
  }, [query, location]);

  const handleOpenPlaylistModal = async (track) => {
    const latest = await playlistApi.getMyPlaylists().catch(() => []);
    setPlaylists(latest);
    setSelectedTrack(track);
  };

  const handleAddToPlaylist = async (playlistPublicId) => {
    if (!selectedTrack) return;
    try {
      await playlistApi.addTrack(playlistPublicId, selectedTrack);
      Alert.alert('Added', `"${selectedTrack.title}" added to playlist.`);
      setSelectedTrack(null);
    } catch (err) {
      Alert.alert('Notice', err.response?.data?.message || err.message || 'Could not add track.');
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.auroraTop} />

      <View style={styles.header}>
        <View style={styles.topRow}>
          <Text style={styles.title}>Search</Text>
          <TouchableOpacity
            style={styles.locationBtn}
            onPress={() => setPickerVisible(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="location" size={14} color={COLORS.primary} />
            <Text style={styles.locationBtnText} numberOfLines={1}>
              {location.state}, {countryDisplay}
            </Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.sub}>
          YouTube-verified official search • Full songs only
        </Text>

        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={COLORS.primary} />
          <TextInput
            style={styles.input}
            placeholder="Search official songs or artists..."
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
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Ionicons name="sparkles" size={24} color={COLORS.cyanAccent} />
              <Text style={styles.empty}>
                {query.trim()
                  ? 'No full matching songs found. Try an artist or song title.'
                  : `Search full songs tailored for ${location.state}, ${countryDisplay}.`}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              isActive={currentTrack?.id === item.id}
              onPlay={(t) => playTrack(t, results)}
              onAddToPlaylist={handleOpenPlaylistModal}
            />
          )}
        />
      )}

      <Modal visible={Boolean(selectedTrack)} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add to Playlist</Text>
            {playlists.length === 0 ? (
              <Text style={styles.emptyText}>Create a playlist in the Library tab first.</Text>
            ) : (
              playlists.map((pl) => (
                <TouchableOpacity
                  key={pl.publicId}
                  style={styles.playlistOption}
                  onPress={() => handleAddToPlaylist(pl.publicId)}
                >
                  <Text style={styles.playlistName}>{pl.name}</Text>
                  <Text style={styles.playlistCount}>{pl.trackCount} tracks</Text>
                </TouchableOpacity>
              ))
            )}
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setSelectedTrack(null)}>
              <Text style={styles.cancelText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg, overflow: 'hidden' },
  auroraTop: {
    position: 'absolute',
    top: -110,
    right: -70,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: COLORS.auroraCyan,
  },
  header: { padding: 16, gap: 10 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: { color: COLORS.text, fontSize: 26, fontWeight: '900', letterSpacing: -0.3 },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surfaceGlass,
    borderColor: COLORS.border,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    maxWidth: 196,
  },
  locationBtnText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  sub: { color: COLORS.textMuted, fontSize: 12 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceGlass,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 16,
    gap: 10,
    marginTop: 4,
  },
  input: { flex: 1, color: COLORS.text, paddingVertical: 13, fontSize: 15 },
  tagsRow: { gap: 8, paddingTop: 4 },
  tagPill: {
    backgroundColor: COLORS.surfaceGlass,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  tagPillActive: {
    backgroundColor: COLORS.primaryGlow,
    borderColor: COLORS.borderActive,
  },
  tagText: { color: COLORS.textMuted, fontSize: 12.5, fontWeight: '700' },
  tagTextActive: { color: COLORS.primary },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { paddingHorizontal: 16, paddingBottom: 28 },
  emptyCard: {
    backgroundColor: COLORS.surfaceGlass,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.card,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    marginTop: 20,
  },
  empty: { color: COLORS.textMuted, textAlign: 'center', fontSize: 14, lineHeight: 20 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADII.card,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800', marginBottom: 12 },
  emptyText: { color: COLORS.textMuted, fontSize: 14, marginBottom: 12 },
  playlistOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  playlistName: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  playlistCount: { color: COLORS.textMuted, fontSize: 13 },
  cancelBtn: { alignItems: 'center', paddingTop: 14 },
  cancelText: { color: COLORS.primary, fontSize: 15, fontWeight: '700' },
});
