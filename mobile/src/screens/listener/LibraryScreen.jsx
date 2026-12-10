import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLibrary } from '../../context/LibraryContext';
import { COLORS, RADII } from '../../theme/colors';

export function LibraryScreen({ navigation }) {
  const { playlists, favorites, refreshAll, createPlaylist } = useLibrary();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    const unsub = navigation.addListener('focus', refreshAll);
    return unsub;
  }, [navigation, refreshAll]);

  const handleCreate = useCallback(async () => {
    if (!name.trim()) return;
    try {
      await createPlaylist({
        name: name.trim(),
        description: description.trim() || null,
      });
      setName('');
      setDescription('');
      setModalOpen(false);
    } catch (err) {
      Alert.alert('Notice', err.message || 'Unable to create playlist.');
    }
  }, [name, description, createPlaylist]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.overline}>COLLECTIONS</Text>
          <Text style={styles.title}>Your Playlists</Text>
          <Text style={styles.subtitle}>
            {playlists.length} {playlists.length === 1 ? 'custom mix' : 'custom mixes'}
          </Text>
        </View>
        <TouchableOpacity style={styles.newBtn} onPress={() => setModalOpen(true)}>
          <Ionicons name="add" size={17} color="#FFFFFF" />
          <Text style={styles.newBtnText}>New</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={playlists}
        keyExtractor={(item) => item.publicId}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <TouchableOpacity
            style={styles.favoritesBanner}
            onPress={() => navigation.navigate('Favorites')}
            activeOpacity={0.82}
          >
            <View style={styles.heartBadge}>
              <Ionicons name="heart" size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.favOverline}>SAVED LIBRARY</Text>
              <Text style={styles.cardTitle}>Favorite Songs</Text>
              <Text style={styles.cardSub}>
                {favorites.length} {favorites.length === 1 ? 'track' : 'tracks'} ready anytime
              </Text>
            </View>
            <View style={styles.chevronCircle}>
              <Ionicons name="chevron-forward" size={17} color={COLORS.text} />
            </View>
          </TouchableOpacity>
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="albums-outline" size={32} color={COLORS.textSubtle} />
            <Text style={styles.emptyTitle}>Build your first mix</Text>
            <Text style={styles.empty}>
              Tap "New" above to create custom playlists with unique names.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const thumb = item.coverImageUrl || item.tracks?.[0]?.track?.albumArtUrl;
          return (
            <TouchableOpacity
              style={styles.card}
              onPress={() => navigation.navigate('PlaylistDetail', { publicId: item.publicId })}
              activeOpacity={0.78}
            >
              {thumb ? (
                <Image source={{ uri: thumb }} style={styles.cover} />
              ) : (
                <View style={styles.iconBox}>
                  <Ionicons name="musical-notes" size={21} color={COLORS.primaryGlow} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.cardSub} numberOfLines={1}>
                  {item.trackCount} {item.trackCount === 1 ? 'song' : 'songs'}
                  {item.description ? ` • ${item.description}` : ''}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.textSubtle} />
            </TouchableOpacity>
          );
        }}
      />

      <Modal visible={modalOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Create New Playlist</Text>
            <TextInput
              style={styles.input}
              placeholder="Playlist name"
              placeholderTextColor={COLORS.textSubtle}
              value={name}
              onChangeText={setName}
            />
            <TextInput
              style={styles.input}
              placeholder="Description (optional)"
              placeholderTextColor={COLORS.textSubtle}
              value={description}
              onChangeText={setDescription}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setModalOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.createBtn} onPress={handleCreate}>
                <Text style={styles.createBtnText}>Create Playlist</Text>
              </TouchableOpacity>
            </View>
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
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 14,
  },
  overline: {
    color: COLORS.primaryGlow,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: { color: COLORS.text, fontSize: 25, fontWeight: '900', letterSpacing: -0.5 },
  subtitle: { color: COLORS.textMuted, fontSize: 12.5, marginTop: 2 },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    gap: 5,
  },
  newBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  list: { paddingHorizontal: 16, paddingBottom: 26, gap: 8 },
  favoritesBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    padding: 14,
    marginBottom: 8,
    gap: 13,
    borderWidth: 1,
    borderColor: 'rgba(255, 59, 107, 0.35)',
  },
  heartBadge: {
    width: 52,
    height: 52,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.favorite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favOverline: {
    color: COLORS.favorite,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  chevronCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: { alignItems: 'center', paddingTop: 48, paddingHorizontal: 28, gap: 8 },
  emptyTitle: { color: COLORS.text, fontSize: 16.5, fontWeight: '800', marginTop: 4 },
  empty: { color: COLORS.textMuted, textAlign: 'center', fontSize: 13.5, lineHeight: 20 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingVertical: 11,
    paddingHorizontal: 12,
    gap: 13,
  },
  cover: {
    width: 54,
    height: 54,
    borderRadius: RADII.tile,
  },
  iconBox: {
    width: 54,
    height: 54,
    borderRadius: RADII.tile,
    backgroundColor: COLORS.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { color: COLORS.text, fontSize: 15.5, fontWeight: '700' },
  cardSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.78)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.sheet,
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  input: {
    backgroundColor: COLORS.bgDeep,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.tile,
    padding: 13,
    color: COLORS.text,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 16,
    marginTop: 6,
  },
  cancelText: { color: COLORS.textMuted, fontWeight: '700' },
  createBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: RADII.pill,
  },
  createBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 },
});
