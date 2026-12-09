import React from 'react';
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { COLORS } from '../../theme/colors';

export function ProfileScreen() {
  const { user, isPremium, isAdmin, logout, setAdminPreviewListenerMode } = useAuth();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Text style={styles.title}>Account</Text>

        <View style={styles.card}>
          <Text style={styles.name}>{user?.displayName}</Text>
          <Text style={styles.meta}>@{user?.username} • {user?.email}</Text>
          <View style={styles.badgeRow}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                {isAdmin ? 'ADMIN' : isPremium ? 'PREMIUM_USER' : 'STANDARD USER'}
              </Text>
            </View>
          </View>
        </View>

        {isAdmin && (
          <TouchableOpacity
            style={styles.adminBtn}
            onPress={() => setAdminPreviewListenerMode(false)}
          >
            <Text style={styles.adminBtnText}>Return to Admin Console</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1, padding: 16, gap: 16 },
  title: { color: COLORS.text, fontSize: 24, fontWeight: '800' },
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    gap: 6,
  },
  name: { color: COLORS.text, fontSize: 20, fontWeight: '800' },
  meta: { color: COLORS.textMuted, fontSize: 13 },
  badgeRow: { flexDirection: 'row', marginTop: 6 },
  badge: {
    backgroundColor: 'rgba(29, 185, 84, 0.16)',
    borderColor: COLORS.primary,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: { color: COLORS.primary, fontSize: 11, fontWeight: '800' },
  adminBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderColor: COLORS.adminAccent,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  adminBtnText: { color: COLORS.adminAccent, fontWeight: '700' },
  logoutBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderColor: COLORS.danger,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  logoutText: { color: COLORS.danger, fontWeight: '800', fontSize: 15 },
});
