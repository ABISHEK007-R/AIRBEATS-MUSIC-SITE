import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { musicApi } from '../../api/musicApi';
import { playlistApi } from '../../api/playlistApi';
import { AirBeatsLogo } from '../../components/AirBeatsLogo';
import { TrackRow } from '../../components/TrackRow';
import { useAuth } from '../../context/AuthContext';
import { usePlayer } from '../../context/PlayerContext';
import { COLORS, RADII } from '../../theme/colors';
import { formatDurationMs } from '../../utils/formatDuration';

export function HomeScreen() {
  const { isAdmin, setAdminPreviewListenerMode } = useAuth();
  const { currentTrack, recentTracks, playTrack } = usePlayer();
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
    } catch {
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
      await playlistApi.addTrack(playlistPublicId, selectedTrackForPlaylist);
      Alert.alert('Added', `"${selectedTrackForPlaylist.title}" added to playlist.`);
      setSelectedTrackForPlaylist(null);
      await loadData();
    } catch (err) {
      Alert.alert('Notice', err.response?.data?.message || err.message || 'Could not add track.');
    }
  };

  const renderRecentHistoryHeader = () => (
    <View style={styles.sectionsWrap}>
      <View style={styles.recentCard}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="time" size={18} color={COLORS.cyanAccent} />
            <Text style={styles.sectionTitle}>Latest 10 Listened</Text>
          </View>
          <Text style={styles.countBadge}>{recentTracks.length}/10</Text>
        </View>

        {recentTracks.length === 0 ? (
          <Text style={styles.recentEmpty}>
            Tap any track below or search a song — your latest 10 played tracks will appear here.
          </Text>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.recentCarousel}
          >
            {recentTracks.map((item, idx) => {
              const active = currentTrack?.id === item.id;
              return (
                <TouchableOpacity
                  key={`${item.id}-${idx}`}
                  style={[styles.recentTile, active && styles.recentTileActive]}
                  onPress={() => playTrack(item, recentTracks)}
                  activeOpacity={0.82}
                >
                  <View style={styles.recentTileArtWrap}>
                    {item.albumArtUrl ? (
                      <Image source={{ uri: item.albumArtUrl }} style={styles.recentTileArt} />
                    ) : (
                      <View style={styles.recentTileArtFallback}>
                        <Ionicons name="musical-notes" size={22} color={COLORS.primary} />
                      </View>
                    )}
                    <View style={styles.recentIndexPill}>
                      <Text style={styles.recentIndexText}>#{idx + 1}</Text>
                    </View>
                  </View>
                  <Text style={styles.recentTileTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.recentTileSub} numberOfLines={1}>
                    {item.artistName} • {formatDurationMs(item.durationMs)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>

      <View style={styles.featuredHeader}>
        <Text style={styles.sectionTitle}>Full-Length Featured Tracks</Text>
        <Text style={styles.featuredHint}>No 30s Cutoff</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <View style={styles.brandLeft}>
          <AirBeatsLogo size={42} />
          <View>
            <Text style={styles.greeting}>AirBeats</Text>
            <Text style={styles.sub}>Aquamorphic Hi-Fi • 320 kbps</Text>
          </View>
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
          ListHeaderComponent={renderRecentHistoryHeader}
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
    paddingTop: 12,
    paddingBottom: 10,
  },
  brandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  greeting: { color: COLORS.text, fontSize: 22, fontWeight: '900', letterSpacing: -0.3 },
  sub: { color: COLORS.primary, fontSize: 11.5, fontWeight: '700', marginTop: 1 },
  adminReturnBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderColor: COLORS.adminAccent,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  adminReturnText: { color: COLORS.adminAccent, fontSize: 12, fontWeight: '700' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { paddingHorizontal: 16, paddingBottom: 28 },
  sectionsWrap: { gap: 16, marginBottom: 12 },
  recentCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.card,
    padding: 14,
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  countBadge: {
    color: COLORS.cyanAccent,
    backgroundColor: 'rgba(34, 211, 238, 0.14)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    fontSize: 11,
    fontWeight: '800',
  },
  recentEmpty: {
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  recentCarousel: {
    gap: 10,
    paddingRight: 4,
  },
  recentTile: {
    width: 136,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
  },
  recentTileActive: {
    borderColor: COLORS.borderActive,
  },
  recentTileArtWrap: {
    position: 'relative',
    marginBottom: 8,
  },
  recentTileArt: {
    width: '100%',
    height: 92,
    borderRadius: 12,
  },
  recentTileArtFallback: {
    width: '100%',
    height: 92,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentIndexPill: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: 'rgba(8, 12, 20, 0.78)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  recentIndexText: {
    color: COLORS.text,
    fontSize: 10,
    fontWeight: '800',
  },
  recentTileTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  recentTileSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  featuredHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  featuredHint: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '700',
  },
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
