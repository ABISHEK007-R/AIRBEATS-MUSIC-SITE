import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { adminApi } from '../../api/adminApi';
import { COLORS } from '../../theme/colors';

export function AdminTracksScreen() {
  const [title, setTitle] = useState('');
  const [artistName, setArtistName] = useState('');
  const [albumName, setAlbumName] = useState('');
  const [genre, setGenre] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [durationMs, setDurationMs] = useState('180000');
  const [premiumOnly, setPremiumOnly] = useState(true);
  const [saving, setSaving] = useState(false);

  const handlePublish = async () => {
    if (!title.trim() || !artistName.trim() || !streamUrl.trim()) {
      Alert.alert('Missing Fields', 'Title, artist, and stream URL are required.');
      return;
    }
    setSaving(true);
    try {
      await adminApi.createTrack({
        title: title.trim(),
        artistName: artistName.trim(),
        albumName: albumName.trim() || null,
        genre: genre.trim() || null,
        streamUrl: streamUrl.trim(),
        durationMs: Number(durationMs) || 180000,
        explicitContent: false,
        premiumOnly,
      });
      Alert.alert('Published', `"${title.trim()}" added to the Oracle catalog.`);
      setTitle('');
      setArtistName('');
      setAlbumName('');
      setGenre('');
      setStreamUrl('');
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Unable to publish track.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Publish Catalog Track</Text>

        <TextInput
          style={styles.input}
          placeholder="Track Title"
          placeholderTextColor={COLORS.textSubtle}
          value={title}
          onChangeText={setTitle}
        />
        <TextInput
          style={styles.input}
          placeholder="Artist Name"
          placeholderTextColor={COLORS.textSubtle}
          value={artistName}
          onChangeText={setArtistName}
        />
        <TextInput
          style={styles.input}
          placeholder="Album Name (optional)"
          placeholderTextColor={COLORS.textSubtle}
          value={albumName}
          onChangeText={setAlbumName}
        />
        <TextInput
          style={styles.input}
          placeholder="Genre (optional)"
          placeholderTextColor={COLORS.textSubtle}
          value={genre}
          onChangeText={setGenre}
        />
        <TextInput
          style={styles.input}
          placeholder="HTTPS Stream Audio URL"
          placeholderTextColor={COLORS.textSubtle}
          autoCapitalize="none"
          value={streamUrl}
          onChangeText={setStreamUrl}
        />
        <TextInput
          style={styles.input}
          placeholder="Duration (ms)"
          placeholderTextColor={COLORS.textSubtle}
          keyboardType="numeric"
          value={durationMs}
          onChangeText={setDurationMs}
        />

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Exclusive to Premium Users</Text>
          <Switch
            value={premiumOnly}
            onValueChange={setPremiumOnly}
            trackColor={{ true: COLORS.primary, false: COLORS.border }}
          />
        </View>

        <TouchableOpacity style={styles.publishBtn} onPress={handlePublish} disabled={saving}>
          {saving ? (
            <ActivityIndicator color={COLORS.bg} />
          ) : (
            <Text style={styles.publishText}>Publish Track</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { padding: 16, gap: 12 },
  title: { color: COLORS.text, fontSize: 22, fontWeight: '800', marginBottom: 4 },
  input: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 13,
    color: COLORS.text,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  switchLabel: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  publishBtn: {
    backgroundColor: COLORS.adminAccent,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  publishText: { color: COLORS.bg, fontSize: 15, fontWeight: '800' },
});
