import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { playlistApi } from '../../api/playlistApi';
import { TrackRow } from '../../components/TrackRow';
import { usePlayer } from '../../context/PlayerContext';
import { COLORS } from '../../theme/colors';

export function PlaylistDetailScreen({ route, navigation }) {
  const { publicId } = route.params;
  const { currentTrack, playTrack } = usePlayer();
  const [playlist, setPlaylist] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadPlaylist = useCallback(async () => {
    try {
      const data = await playlistApi.getPlaylist(publicId);
      setPlaylist(data);
    } catch {
      Alert.alert('Error', 'Unable to load playlist.');
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  }, [publicId, navigation]);

  useEffect(() => {
    loadPlaylist();
  }, [loadPlaylist]);

  const handleRemoveTrack = async (trackId) => {
    try {
      const updated = await playlistApi.removeTrack(publicId, trackId);
      setPlaylist(updated);
    } catch {
      Alert.alert('Error', 'Unable to remove track.');
    }
  };

  const handleDeletePlaylist = () => {
    Alert.alert('Delete Playlist', `Delete "${playlist?.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await playlistApi.deletePlaylist(publicId);
          navigation.goBack();
        },
      },
    ]);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  const tracks = (playlist?.tracks || []).map((item) => item.track);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{playlist?.name}</Text>
          {playlist?.description ? (
            <Text style={styles.desc}>{playlist.description}</Text>
          ) : null}
        </View>
        <TouchableOpacity onPress={handleDeletePlaylist}>
          <Ionicons name="trash-outline" size={22} color={COLORS.danger} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={tracks}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={styles.empty}>No tracks in this playlist yet.</Text>}
        renderItem={({ item }) => (
          <View>
            <TrackRow
              track={item}
              isActive={currentTrack?.id === item.id}
              onPlay={(t) => playTrack(t, tracks)}
            />
            <TouchableOpacity
              style={styles.removeBtn}
              onPress={() => handleRemoveTrack(item.id)}
            >
              <Text style={styles.removeText}>Remove from playlist</Text>
            </TouchableOpacity>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, backgroundColor: COLORS.bg, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 12,
  },
  title: { color: COLORS.text, fontSize: 22, fontWeight: '800' },
  desc: { color: COLORS.textMuted, fontSize: 13, marginTop: 4 },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: 40 },
  removeBtn: { alignSelf: 'flex-end', marginBottom: 10, marginTop: -4 },
  removeText: { color: COLORS.textSubtle, fontSize: 12 },
});
