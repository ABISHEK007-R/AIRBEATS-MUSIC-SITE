import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { adminApi } from '../../api/adminApi';
import { COLORS } from '../../theme/colors';

export function AdminUsersScreen() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadUsers = useCallback(async () => {
    try {
      const page = await adminApi.listUsers(0, 30);
      setUsers(page.content || []);
    } catch {
      Alert.alert('Error', 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const togglePremium = async (item) => {
    try {
      const updated = await adminApi.updateUserTier(item.publicId, !item.premium);
      setUsers((prev) => prev.map((u) => (u.publicId === item.publicId ? updated : u)));
    } catch {
      Alert.alert('Error', 'Unable to update user tier.');
    }
  };

  const toggleActive = async (item) => {
    try {
      const updated = await adminApi.updateUserStatus(item.publicId, !item.active, true);
      setUsers((prev) => prev.map((u) => (u.publicId === item.publicId ? updated : u)));
    } catch {
      Alert.alert('Error', 'Unable to update account status.');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <Text style={styles.title}>User & Tier Management</Text>
      {loading ? (
        <ActivityIndicator color={COLORS.adminAccent} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={users}
          keyExtractor={(item) => item.publicId}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.name}>{item.displayName} (@{item.username})</Text>
              <Text style={styles.email}>{item.email}</Text>
              <Text style={styles.roles}>{item.roles.join(', ')}</Text>

              <View style={styles.actions}>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => togglePremium(item)}
                >
                  <Text style={styles.actionText}>
                    {item.premium ? 'Revoke Premium' : 'Grant Premium'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, !item.active && styles.dangerBtn]}
                  onPress={() => toggleActive(item)}
                >
                  <Text style={styles.actionText}>
                    {item.active ? 'Suspend' : 'Reactivate'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  title: { color: COLORS.text, fontSize: 22, fontWeight: '800', padding: 16 },
  list: { paddingHorizontal: 16, gap: 10, paddingBottom: 24 },
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 4,
  },
  name: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  email: { color: COLORS.textMuted, fontSize: 12 },
  roles: { color: COLORS.adminAccent, fontSize: 11, fontWeight: '700', marginTop: 2 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  actionBtn: {
    flex: 1,
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  dangerBtn: { borderColor: COLORS.danger },
  actionText: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
});
