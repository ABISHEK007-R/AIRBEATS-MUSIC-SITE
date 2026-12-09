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
import { useLocation } from '../../context/LocationContext';
import { usePlayer } from '../../context/PlayerContext';
import { COLORS, RADII } from '../../theme/colors';
import { getCountryDisplayName } from '../../services/locationStore';
import { formatDurationMs } from '../../utils/formatDuration';

export function HomeScreen() {
  const { isAdmin, setAdminPreviewListenerMode } = useAuth();
  const { location, setPickerVisible } = useLocation();
  const { currentTrack, recentTracks, playTrack } = usePlayer();
  const countryDisplay = getCountryDisplayName(location.countryName || location.countryCode);
  const [topTracks, setTopTracks] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedTrackForPlaylist, setSelectedTrackForPlaylist] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [locationTop10, myPlaylists] = await Promise.all([
        musicApi.getFeatured(10, location),
        playlistApi.getMyPlaylists(),
      ]);
      setTopTracks(locationTop10);
      setPlaylists(myPlaylists);
    } catch {
      Alert.alert('Load Error', 'Unable to load tracks right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [location]);

  useEffect(() => {
    setLoading(true);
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

  const renderHomeHeader = () => (
    <View style={styles.sectionsWrap}>
      <View style={styles.glassCard}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="time" size={18} color={COLORS.cyanAccent} />
            <Text style={styles.sectionTitle}>Latest 10 Listened</Text>
          </View>
          <Text style={styles.countBadge}>{recentTracks.length}/10</Text>
        </View>

        {recentTracks.length === 0 ? (
          <Text style={styles.recentEmpty}>
            Tap any song below or search — your latest 10 played tracks flow here automatically.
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
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>
            Top 10 in {location.state}
          </Text>
          <Text style={styles.locationSub}>
            {countryDisplay} • Full-length popular hits
          </Text>
        </View>
        <TouchableOpacity
          style={styles.refreshMiniBtn}
          onPress={() => setPickerVisible(true)}
        >
          <Text style={styles.refreshMiniText}>Change</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.auroraTop} />
      <View style={styles.auroraBottom} />

      <View style={styles.header}>
        <View style={styles.brandLeft}>
          <AirBeatsLogo size={42} />
          <View>
            <Text style={styles.greeting}>AirBeats</Text>
            <Text style={styles.sub}>Life Flow Audio</Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          {isAdmin && (
            <TouchableOpacity
              style={styles.adminReturnBtn}
              onPress={() => setAdminPreviewListenerMode(false)}
            >
              <Text style={styles.adminReturnText}>Admin</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.locationBtn}
            onPress={() => setPickerVisible(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="location" size={14} color={COLORS.primary} />
            <Text style={styles.locationBtnText} numberOfLines={1}>
              {location.state}, {countryDisplay}
            </Text>
            <Ionicons name="chevron-down" size={13} color={COLORS.textMuted} />
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingHint}>
            Loading Top 10 for {location.state}, {countryDisplay}...
          </Text>
        </View>
      ) : (
        <FlatList
          data={topTracks}
          keyExtractor={(item, idx) => `${item.id}-${idx}`}
          contentContainerStyle={styles.list}
          ListHeaderComponent={renderHomeHeader}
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
          renderItem={({ item, index }) => (
            <TrackRow
              track={item}
              rank={index + 1}
              isActive={currentTrack?.id === item.id}
              onPlay={(t) => playTrack(t, topTracks)}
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
  safe: { flex: 1, backgroundColor: COLORS.bg, overflow: 'hidden' },
  auroraTop: {
    position: 'absolute',
    top: -120,
    left: -70,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: COLORS.auroraEmerald,
  },
  auroraBottom: {
    position: 'absolute',
    bottom: 60,
    right: -90,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: COLORS.auroraIndigo,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 8,
  },
  brandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  greeting: { color: COLORS.text, fontSize: 21, fontWeight: '900', letterSpacing: -0.3 },
  sub: { color: COLORS.primary, fontSize: 11, fontWeight: '700' },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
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
  adminReturnBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderColor: COLORS.adminAccent,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  adminReturnText: { color: COLORS.adminAccent, fontSize: 11.5, fontWeight: '700' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, paddingHorizontal: 24 },
  loadingHint: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center' },
  list: { paddingHorizontal: 16, paddingBottom: 28 },
  sectionsWrap: { gap: 16, marginBottom: 12 },
  glassCard: {
    backgroundColor: COLORS.surfaceGlass,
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
  sectionTitle: { color: COLORS.text, fontSize: 16.5, fontWeight: '800' },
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
    borderRadius: RADII.tile,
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
  locationSub: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  refreshMiniBtn: {
    backgroundColor: COLORS.primaryGlow,
    borderColor: COLORS.borderActive,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  refreshMiniText: {
    color: COLORS.primary,
    fontSize: 11.5,
    fontWeight: '800',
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
