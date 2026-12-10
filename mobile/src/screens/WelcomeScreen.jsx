import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AirBeatsLogo } from '../components/AirBeatsLogo';
import {
  AcrylicCard,
  FluidPressable,
  LivingAmbientBackdrop,
} from '../components/LivingFlowUI';
import { useTheme } from '../context/ThemeContext';
import { RADII } from '../theme/colors';

export function WelcomeScreen({ onEnter }) {
  const { colors, activePreset, setPickerVisible } = useTheme();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const riseAnim = useRef(new Animated.Value(14)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(riseAnim, {
        toValue: 0,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, riseAnim]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top', 'bottom', 'left', 'right']}>
      <LivingAmbientBackdrop variant="blue" />
      <Animated.View
        style={[
          styles.content,
          { opacity: fadeAnim, transform: [{ translateY: riseAnim }] },
        ]}
      >
        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <View style={[styles.dot, { backgroundColor: colors.syncAccent }]} />
            <Text style={[styles.brandName, { color: colors.textMuted }]}>AirBeats</Text>
          </View>
          <FluidPressable
            style={[styles.themePill, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => setPickerVisible(true)}
          >
            <View style={[styles.swatchDot, { backgroundColor: activePreset.swatch }]} />
            <Text style={[styles.themePillText, { color: colors.text }]}>{activePreset.name}</Text>
          </FluidPressable>
        </View>

        <View style={styles.center}>
          <AcrylicCard elevated style={styles.logoCard}>
            <AirBeatsLogo size={96} />
          </AcrylicCard>

          <Text style={[styles.title, { color: colors.text }]}>Music, Your Way.</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            State-tuned genre playlists, seamless offline downloads, and synchronized playback across friends.
          </Text>

          <View style={styles.highlights}>
            <View style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name="musical-notes" size={14} color={colors.primaryGlow} />
              <Text style={[styles.chipText, { color: colors.text }]}>State Languages</Text>
            </View>
            <View style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name="cloud-done-outline" size={14} color={colors.syncAccent} />
              <Text style={[styles.chipText, { color: colors.text }]}>Offline Ready</Text>
            </View>
            <View style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Ionicons name="radio-outline" size={14} color={colors.primaryGlow} />
              <Text style={[styles.chipText, { color: colors.text }]}>Group Sync</Text>
            </View>
          </View>
        </View>

        <FluidPressable
          style={[styles.enterBtn, { backgroundColor: colors.ctaBg }]}
          onPress={onEnter}
          scaleTo={0.97}
        >
          <Text style={[styles.enterText, { color: colors.ctaText }]}>Get Started</Text>
          <Ionicons name="arrow-forward" size={18} color={colors.ctaText} />
        </FluidPressable>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingVertical: 22,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  brandName: { fontSize: 15, fontWeight: '700' },
  themePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  swatchDot: { width: 10, height: 10, borderRadius: 5 },
  themePillText: { fontSize: 12, fontWeight: '600' },
  center: { alignItems: 'center', gap: 16 },
  logoCard: { padding: 20, borderRadius: 28, marginBottom: 6 },
  title: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14.5,
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 300,
  },
  highlights: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: { fontSize: 12.5, fontWeight: '600' },
  enterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 54,
    borderRadius: RADII.tile,
  },
  enterText: { fontSize: 16, fontWeight: '700' },
});
