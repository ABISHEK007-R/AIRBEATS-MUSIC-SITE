import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AirBeatsLogo } from '../../components/AirBeatsLogo';
import { useAuth } from '../../context/AuthContext';
import { COLORS, RADII } from '../../theme/colors';

export function ProfileScreen() {
  const { user, isAdmin, login, logout, setAdminPreviewListenerMode } = useAuth();
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleAdminSignIn = async () => {
    if (!identifier.trim() || !password) {
      Alert.alert('Missing Details', 'Enter administrator credentials.');
      return;
    }
    setSubmitting(true);
    try {
      await login(identifier.trim(), password);
      setAdminModalOpen(false);
      setIdentifier('');
      setPassword('');
    } catch (err) {
      Alert.alert('Sign In Failed', err.response?.data?.message || 'Unable to authenticate.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Settings</Text>

        <View style={styles.card}>
          <View style={styles.profileTop}>
            <AirBeatsLogo size={54} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{user?.displayName || 'AirBeats Listener'}</Text>
              <Text style={styles.meta}>Full-Length Open Audio • Zero Paywalls</Text>
            </View>
          </View>
          <View style={styles.badgeRow}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>320 KBPS UNLOCKED</Text>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.shieldHeader}>
            <Ionicons name="shield-checkmark" size={20} color={COLORS.primary} />
            <Text style={styles.cardHeading}>External Media Security</Text>
          </View>
          <Text style={styles.shieldItem}>• HTTPS-only trusted audio & artwork CDNs</Text>
          <Text style={styles.shieldItem}>• Single-hop stream & audio Content-Type check</Text>
          <Text style={styles.shieldItem}>• Executable & script extensions blocked</Text>
          <Text style={styles.shieldItem}>• Metadata sanitized against XSS & injection</Text>
        </View>

        {isAdmin ? (
          <>
            <TouchableOpacity
              style={styles.adminBtn}
              onPress={() => setAdminPreviewListenerMode(false)}
            >
              <Text style={styles.adminBtnText}>Return to Admin Console</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
              <Text style={styles.logoutText}>Sign Out of Admin</Text>
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            style={styles.operatorBtn}
            onPress={() => setAdminModalOpen(true)}
          >
            <Text style={styles.operatorBtnText}>Operator / Admin Sign-In (Optional)</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <Modal visible={adminModalOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Admin Sign-In</Text>
            <TextInput
              style={styles.input}
              placeholder="Admin email or username"
              placeholderTextColor={COLORS.textSubtle}
              autoCapitalize="none"
              value={identifier}
              onChangeText={setIdentifier}
            />
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor={COLORS.textSubtle}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setAdminModalOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={handleAdminSignIn} disabled={submitting}>
                {submitting ? (
                  <ActivityIndicator color={COLORS.bg} />
                ) : (
                  <Text style={styles.confirmBtnText}>Sign In</Text>
                )}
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
  container: { padding: 16, gap: 16 },
  title: { color: COLORS.text, fontSize: 26, fontWeight: '900', letterSpacing: -0.3 },
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.card,
    padding: 18,
    gap: 8,
  },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  name: { color: COLORS.text, fontSize: 20, fontWeight: '800' },
  meta: { color: COLORS.textMuted, fontSize: 13, marginTop: 2 },
  badgeRow: { flexDirection: 'row', marginTop: 6 },
  badge: {
    backgroundColor: COLORS.primaryGlow,
    borderColor: COLORS.borderActive,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  badgeText: { color: COLORS.primary, fontSize: 11, fontWeight: '800' },
  shieldHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  cardHeading: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  shieldItem: { color: COLORS.textMuted, fontSize: 13 },
  operatorBtn: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.card,
    paddingVertical: 15,
    alignItems: 'center',
  },
  operatorBtnText: { color: COLORS.textMuted, fontWeight: '600', fontSize: 14 },
  adminBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderColor: COLORS.adminAccent,
    borderWidth: 1,
    borderRadius: RADII.card,
    paddingVertical: 14,
    alignItems: 'center',
  },
  adminBtnText: { color: COLORS.adminAccent, fontWeight: '700' },
  logoutBtn: {
    backgroundColor: 'rgba(244, 63, 94, 0.16)',
    borderColor: COLORS.danger,
    borderWidth: 1,
    borderRadius: RADII.card,
    paddingVertical: 14,
    alignItems: 'center',
  },
  logoutText: { color: COLORS.danger, fontWeight: '800', fontSize: 15 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.card,
    padding: 20,
    gap: 12,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  input: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: COLORS.text,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 18,
    marginTop: 6,
  },
  cancelText: { color: COLORS.textMuted, fontWeight: '600' },
  confirmBtn: {
    backgroundColor: COLORS.adminAccent,
    borderRadius: RADII.pill,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  confirmBtnText: { color: COLORS.bg, fontWeight: '800' },
});
