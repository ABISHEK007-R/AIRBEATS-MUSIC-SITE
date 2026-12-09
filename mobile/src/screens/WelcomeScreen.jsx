import React, { useEffect, useRef } from 'react';
import {
  Animated,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AirBeatsLogo } from '../components/AirBeatsLogo';
import { COLORS, RADII } from '../theme/colors';

export function WelcomeScreen({ onEnter }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(18)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 520,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 8,
        tension: 45,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.glowOrbTop} />
      <View style={styles.glowOrbBottom} />

      <Animated.View
        style={[
          styles.content,
          { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
        ]}
      >
        <View style={styles.heroTop}>
          <View style={styles.pillBadge}>
            <View style={styles.liveDot} />
            <Text style={styles.pillText}>AQUAMORPHIC AUDIO ENGINE</Text>
          </View>

          <View style={styles.logoWrap}>
            <AirBeatsLogo size={124} />
          </View>

          <Text style={styles.title}>AirBeats</Text>
          <Text style={styles.subtitle}>
            Full-length music streaming with background playback and zero sign-in walls.
          </Text>
        </View>

        <View style={styles.featureCard}>
          <FeatureLine icon="infinite" text="Full-length tracks — no 30s cutoffs" />
          <FeatureLine icon="time" text="Instant access to your latest 10 played songs" />
          <FeatureLine icon="shield-checkmark" text="Verified HTTPS streams & sanitized metadata" />
        </View>

        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.enterBtn}
            onPress={onEnter}
            activeOpacity={0.86}
          >
            <Text style={styles.enterBtnText}>Enter AirBeats</Text>
            <Ionicons name="arrow-forward-circle" size={22} color={COLORS.bg} />
          </TouchableOpacity>
          <Text style={styles.versionNote}>320 kbps Hi-Fi • Open Listener Experience</Text>
        </View>
      </Animated.View>
    </SafeAreaView>
  );
}

function FeatureLine({ icon, text }) {
  return (
    <View style={styles.featureRow}>
      <View style={styles.featureIcon}>
        <Ionicons name={icon} size={16} color={COLORS.primary} />
      </View>
      <Text style={styles.featureText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
    overflow: 'hidden',
  },
  glowOrbTop: {
    position: 'absolute',
    top: -120,
    right: -80,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: 'rgba(16, 217, 138, 0.12)',
  },
  glowOrbBottom: {
    position: 'absolute',
    bottom: -140,
    left: -90,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(34, 211, 238, 0.10)',
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingVertical: 28,
    justifyContent: 'space-between',
  },
  heroTop: {
    alignItems: 'center',
    marginTop: 24,
  },
  pillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceGlass,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },
  pillText: {
    color: COLORS.cyanAccent,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  logoWrap: {
    marginTop: 28,
    marginBottom: 22,
  },
  title: {
    color: COLORS.text,
    fontSize: 38,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 10,
    paddingHorizontal: 12,
  },
  featureCard: {
    backgroundColor: COLORS.surfaceGlass,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.card,
    padding: 18,
    gap: 14,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  featureIcon: {
    width: 32,
    height: 32,
    borderRadius: 12,
    backgroundColor: COLORS.primaryGlow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: {
    flex: 1,
    color: COLORS.text,
    fontSize: 13.5,
    fontWeight: '600',
  },
  footer: {
    gap: 12,
    paddingBottom: 8,
  },
  enterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: COLORS.primary,
    borderRadius: RADII.pill,
    paddingVertical: 17,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8,
  },
  enterBtnText: {
    color: COLORS.bg,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  versionNote: {
    textAlign: 'center',
    color: COLORS.textSubtle,
    fontSize: 12,
    fontWeight: '600',
  },
});
