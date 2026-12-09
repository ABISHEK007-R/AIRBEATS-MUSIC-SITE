import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { adminApi } from '../../api/adminApi';
import { useAuth } from '../../context/AuthContext';
import { COLORS } from '../../theme/colors';

export function AdminDashboardScreen() {
  const { user, logout, setAdminPreviewListenerMode } = useAuth();
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadMetrics = useCallback(async () => {
    try {
      const data = await adminApi.getMetrics();
      setMetrics(data);
    } catch {
      Alert.alert('Error', 'Unable to load admin metrics.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadMetrics();
            }}
            tintColor={COLORS.adminAccent}
          />
        }
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.roleTag}>ADMIN CONSOLE</Text>
            <Text style={styles.title}>{user?.displayName || 'Administrator'}</Text>
          </View>
          <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
            <Text style={styles.logoutText}>Sign Out</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <ActivityIndicator color={COLORS.adminAccent} style={{ marginTop: 40 }} />
        ) : (
          <View style={styles.grid}>
            <MetricCard label="Total Users" value={String(metrics?.totalUsers ?? 0)} />
            <MetricCard
              label="Active Subscriptions"
              value={String(metrics?.activeSubscriptions ?? 0)}
            />
            <MetricCard
              label="Revenue"
              value={`$${((metrics?.totalRevenueCents ?? 0) / 100).toFixed(2)}`}
            />
            <MetricCard label="Catalog Tracks" value={String(metrics?.totalTracks ?? 0)} />
            <MetricCard label="Playlists" value={String(metrics?.totalPlaylists ?? 0)} />
          </View>
        )}

        <TouchableOpacity
          style={styles.switchBtn}
          onPress={() => setAdminPreviewListenerMode(true)}
        >
          <Text style={styles.switchBtnText}>Open Listener Player View</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

function MetricCard({ label, value }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>{label}</Text>
      <Text style={styles.cardValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { padding: 16, gap: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  roleTag: { color: COLORS.adminAccent, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  title: { color: COLORS.text, fontSize: 22, fontWeight: '800', marginTop: 2 },
  logoutBtn: {
    borderColor: COLORS.danger,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  logoutText: { color: COLORS.danger, fontWeight: '700', fontSize: 12 },
  grid: { gap: 12 },
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  cardLabel: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  cardValue: { color: COLORS.text, fontSize: 26, fontWeight: '800', marginTop: 4 },
  switchBtn: {
    backgroundColor: 'rgba(29, 185, 84, 0.16)',
    borderColor: COLORS.primary,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  switchBtnText: { color: COLORS.primary, fontWeight: '700' },
});
