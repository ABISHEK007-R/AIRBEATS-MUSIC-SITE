import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { COLORS } from '../../theme/colors';

export function ProfileScreen() {
  const {
    user,
    isPremium,
    isAdmin,
    isGuest,
    logout,
    upgradeGuestAccount,
    setAdminPreviewListenerMode,
  } = useAuth();

  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSaveAccount = async () => {
    if (!username.trim() || !displayName.trim() || !email.trim() || !password) {
      Alert.alert('Missing Details', 'Please complete all fields to save your account.');
      return;
    }
    setSaving(true);
    try {
      await upgradeGuestAccount({
        username: username.trim(),
        displayName: displayName.trim(),
        email: email.trim(),
        password,
      });
      setUpgradeOpen(false);
      Alert.alert('Account Saved', 'Your guest session has been converted to a permanent account.');
    } catch (err) {
      const fieldErrors = err.response?.data?.fieldErrors;
      const firstFieldError = fieldErrors ? Object.values(fieldErrors)[0] : null;
      Alert.alert('Error', firstFieldError || err.response?.data?.message || 'Unable to save account.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Text style={styles.title}>Account</Text>

        <View style={styles.card}>
          <Text style={styles.name}>{user?.displayName}</Text>
          <Text style={styles.meta}>
            @{user?.username} • {isGuest ? 'Temporary Guest Session' : user?.email}
          </Text>
          <View style={styles.badgeRow}>
            <View style={[styles.badge, isGuest && styles.guestBadge]}>
              <Text style={[styles.badgeText, isGuest && styles.guestBadgeText]}>
                {isAdmin
                  ? 'ADMIN'
                  : isGuest
                  ? 'GUEST LISTENER'
                  : isPremium
                  ? 'PREMIUM_USER'
                  : 'STANDARD USER'}
              </Text>
            </View>
          </View>
        </View>

        {isGuest && (
          <View style={styles.guestNoticeCard}>
            <Text style={styles.noticeTitle}>Keep your playlists everywhere</Text>
            <Text style={styles.noticeBody}>
              Create a permanent account to preserve your playlists across devices or upgrade to
              320 kbps Premium.
            </Text>
            <TouchableOpacity style={styles.saveBtn} onPress={() => setUpgradeOpen(true)}>
              <Text style={styles.saveBtnText}>Save Progress & Create Account</Text>
            </TouchableOpacity>
          </View>
        )}

        {isAdmin && (
          <TouchableOpacity
            style={styles.adminBtn}
            onPress={() => setAdminPreviewListenerMode(false)}
          >
            <Text style={styles.adminBtnText}>Return to Admin Console</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
          <Text style={styles.logoutText}>
            {isGuest ? 'Sign In to Existing Account' : 'Sign Out'}
          </Text>
        </TouchableOpacity>
      </View>

      <Modal visible={upgradeOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Create Permanent Account</Text>
            <TextInput
              style={styles.input}
              placeholder="Username (letters, numbers, _)"
              placeholderTextColor={COLORS.textSubtle}
              autoCapitalize="none"
              value={username}
              onChangeText={setUsername}
            />
            <TextInput
              style={styles.input}
              placeholder="Display Name"
              placeholderTextColor={COLORS.textSubtle}
              value={displayName}
              onChangeText={setDisplayName}
            />
            <TextInput
              style={styles.input}
              placeholder="Email Address"
              placeholderTextColor={COLORS.textSubtle}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <TextInput
              style={styles.input}
              placeholder="Password (10+ chars, upper, lower, digit, symbol)"
              placeholderTextColor={COLORS.textSubtle}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setUpgradeOpen(false)} disabled={saving}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={handleSaveAccount} disabled={saving}>
                {saving ? (
                  <ActivityIndicator color={COLORS.bg} />
                ) : (
                  <Text style={styles.confirmBtnText}>Save Account</Text>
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
  guestBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderColor: COLORS.premiumGold,
  },
  badgeText: { color: COLORS.primary, fontSize: 11, fontWeight: '800' },
  guestBadgeText: { color: COLORS.premiumGold },
  guestNoticeCard: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  noticeTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  noticeBody: { color: COLORS.textMuted, fontSize: 13 },
  saveBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  saveBtnText: { color: COLORS.bg, fontWeight: '800', fontSize: 14 },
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
    borderRadius: 16,
    padding: 20,
    gap: 12,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  input: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 10,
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
    backgroundColor: COLORS.primary,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  confirmBtnText: { color: COLORS.bg, fontWeight: '800' },
});
