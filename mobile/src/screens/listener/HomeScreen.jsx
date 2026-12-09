import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { musicApi } from '../../api/musicApi';
import { playlistApi } from '../../api/playlistApi';
import { TrackRow } from '../../components/TrackRow';
import { useAuth } from '../../context/AuthContext';
import { usePlayer } from '../../context/PlayerContext';
import { COLORS } from '../../theme/colors';

export function HomeScreen() {
  const { user, isPremium, isAdmin, setAdminPreviewListenerMode } = useAuth();
  const { currentTrack, playTrack } = usePlayer();
  const [tracks, setTracks] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedTrackForPlaylist, setSelectedTrackForPlaylist] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [featured, myPlaylists] = await Promise.all([
        musicApi.getFeatured(20),
        playlistApi.getMyPlaylists(),
      ]);
      setTracks(featured);
      setPlaylists(myPlaylists);
    } catch (err) {
      Alert.alert('Load Error', 'Unable to load tracks right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddToPlaylist = async (playlistPublicId) => {
    if (!selectedTrackForPlaylist) return;
    try {
      await playlistApi.addTrack(playlistPublicId, selectedTrackForPlaylist.id);
      Alert.alert('Added', `"${selectedTrackForPlaylist.title}" added to playlist.`);
      setSelectedTrackForPlaylist(null);
    } catch (err) {
      Alert.alert('Notice', err.response?.data?.message || 'Could not add track.');
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.greeting}>Welcome back, {user?.displayName || user?.username}</Text>
          <Text style={styles.sub}>
            {isPremium ? 'AirBeats Premium • 320 kbps Ad-Free' : 'AirBeats Free • 128 kbps'}
          </Text>
        </View>
        {isAdmin && (
          <TouchableOpacity
            style={styles.adminReturnBtn}
            onPress={() => setAdminPreviewListenerMode(false)}
          >
            <Text style={styles.adminReturnText}>Admin View</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={tracks}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadData();
              }}
              tintColor={COLORS.primary}
            />
          }
          ListHeaderComponent={<Text style={styles.sectionTitle}>Featured Tracks</Text>}
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              isActive={currentTrack?.id === item.id}
              onPlay={(t) => playTrack(t, tracks)}
              onAddToPlaylist={(t) => setSelectedTrackForPlaylist(t)}
            />
          )}
        />
      )}

      <Modal visible={Boolean(selectedTrackForPlaylist)} transparent animationType="fade">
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
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() => setSelectedTrackForPlaylist(null)}
            >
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  greeting: { color: COLORS.text, fontSize: 20, fontWeight: '800' },
  sub: { color: COLORS.primary, fontSize: 12, fontWeight: '600', marginTop: 2 },
  adminReturnBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderColor: COLORS.adminAccent,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  adminReturnText: { color: COLORS.adminAccent, fontSize: 12, fontWeight: '700' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  sectionTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700', marginBottom: 10 },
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
