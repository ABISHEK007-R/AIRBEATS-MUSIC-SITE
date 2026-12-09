import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  SafeAreaView,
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
import { usePlayer } from '../../context/PlayerContext';
import { COLORS } from '../../theme/colors';

export function SearchScreen() {
  const { currentTrack, playTrack } = usePlayer();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedTrack, setSelectedTrack] = useState(null);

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
        const data = await musicApi.search(trimmed, 20);
        setResults(data);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => clearTimeout(handle);
  }, [query]);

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
      <View style={styles.header}>
        <Text style={styles.title}>Search</Text>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={COLORS.textMuted} />
          <TextInput
            style={styles.input}
            placeholder="Search any song, artist, or album..."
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
      </View>

      {searching ? (
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {query.trim()
                ? 'No verified matching tracks found.'
                : 'Search millions of songs from trusted open music sources.'}
            </Text>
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
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: { padding: 16, gap: 12 },
  title: { color: COLORS.text, fontSize: 24, fontWeight: '800' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  input: { flex: 1, color: COLORS.text, paddingVertical: 12, fontSize: 15 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 40, fontSize: 14 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700', marginBottom: 12 },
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
