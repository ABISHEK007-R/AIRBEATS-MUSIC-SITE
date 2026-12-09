import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { COLORS } from '../../theme/colors';

export function LoginScreen({ navigation }) {
  const { login, continueAsGuest } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [enteringGuest, setEnteringGuest] = useState(false);

  const handleLogin = async () => {
    if (!identifier.trim() || !password) {
      Alert.alert('Missing Details', 'Enter your email/username and password.');
      return;
    }
    setSubmitting(true);
    try {
      await login(identifier.trim(), password);
    } catch (err) {
      const msg = err.response?.data?.message || 'Unable to sign in. Check your credentials.';
      Alert.alert('Sign In Failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestEntry = async () => {
    setEnteringGuest(true);
    try {
      await continueAsGuest();
    } catch (err) {
      const msg = err.response?.data?.message || 'Unable to start guest session right now.';
      Alert.alert('Guest Access', msg);
    } finally {
      setEnteringGuest(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.container}
      >
        <View style={styles.brand}>
          <Ionicons name="musical-notes" size={44} color={COLORS.primary} />
          <Text style={styles.logo}>AirBeats</Text>
          <Text style={styles.tagline}>Lossless background streaming, anywhere.</Text>
        </View>

        <View style={styles.form}>
          <TouchableOpacity
            style={styles.guestBtn}
            onPress={handleGuestEntry}
            disabled={enteringGuest || submitting}
            activeOpacity={0.85}
          >
            {enteringGuest ? (
              <ActivityIndicator color={COLORS.primary} />
            ) : (
              <>
                <Ionicons name="flash" size={18} color={COLORS.primary} />
                <Text style={styles.guestBtnText}>Continue as Guest</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerLabel}>OR SIGN IN</Text>
            <View style={styles.dividerLine} />
          </View>

          <TextInput
            style={styles.input}
            placeholder="Email or username"
            placeholderTextColor={COLORS.textSubtle}
            autoCapitalize="none"
            autoCorrect={false}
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

          <TouchableOpacity
            style={styles.forgotLink}
            onPress={() => navigation.navigate('ForgotPassword')}
          >
            <Text style={styles.linkText}>Forgot password?</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleLogin}
            disabled={submitting || enteringGuest}
          >
            {submitting ? (
              <ActivityIndicator color={COLORS.bg} />
            ) : (
              <Text style={styles.primaryBtnText}>Sign In</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => navigation.navigate('Register')}
          >
            <Text style={styles.secondaryBtnText}>Create a free AirBeats account</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  brand: { alignItems: 'center', marginBottom: 28 },
  logo: { color: COLORS.text, fontSize: 32, fontWeight: '800', marginTop: 10 },
  tagline: { color: COLORS.textMuted, fontSize: 14, marginTop: 4 },
  form: { gap: 13 },
  guestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(29, 185, 84, 0.14)',
    borderColor: COLORS.primary,
    borderWidth: 1.5,
    borderRadius: 999,
    paddingVertical: 14,
  },
  guestBtnText: { color: COLORS.primary, fontSize: 15, fontWeight: '800' },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 4,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: COLORS.border },
  dividerLabel: { color: COLORS.textSubtle, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  input: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: COLORS.text,
    fontSize: 15,
  },
  forgotLink: { alignSelf: 'flex-end' },
  linkText: { color: COLORS.primary, fontSize: 13, fontWeight: '600' },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 999,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: COLORS.bg, fontSize: 16, fontWeight: '800' },
  secondaryBtn: { alignItems: 'center', paddingVertical: 10 },
  secondaryBtnText: { color: COLORS.textMuted, fontSize: 14, fontWeight: '600' },
});
