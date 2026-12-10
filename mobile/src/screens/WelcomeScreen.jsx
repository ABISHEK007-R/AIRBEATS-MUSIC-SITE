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
import { COLORS, LIVING_SHADOWS, RADII } from '../theme/colors';

export function WelcomeScreen({ onEnter }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const riseAnim = useRef(new Animated.Value(18)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(riseAnim, {
        toValue: 0,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, riseAnim]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <LivingAmbientBackdrop variant="blue" />
      <Animated.View
        style={[
          styles.content,
          { opacity: fadeAnim, transform: [{ translateY: riseAnim }] },
        ]}
      >
        <View style={styles.topMark}>
          <View style={styles.editionPill}>
            <View style={styles.editionDot} />
            <Text style={styles.brandMark}>AIRBEATS</Text>
          </View>
        </View>

        <View style={styles.centerBlock}>
          <AcrylicCard elevated style={styles.logoFrame}>
            <AirBeatsLogo size={108} elevated />
          </AcrylicCard>

          <Text style={styles.title}>Every Beat,{'\n'}Living Flow.</Text>
          <Text style={styles.subtitle}>
            Full-length regional charts, translucent motion craft, and synchronized multi-phone playback over Wi-Fi.
          </Text>

          <View style={styles.metaPillRow}>
            <View style={styles.metaChip}>
              <Ionicons name="musical-notes" size={13} color={COLORS.primaryGlow} />
              <Text style={styles.metaItem}>Full Tracks</Text>
            </View>
            <View style={styles.metaChip}>
              <Ionicons name="radio" size={13} color={COLORS.syncAccent} />
              <Text style={[styles.metaItem, { color: COLORS.syncAccent }]}>30% Instant Sync</Text>
            </View>
            <View style={styles.metaChip}>
              <Ionicons name="globe-outline" size={13} color={COLORS.primaryGlow} />
              <Text style={styles.metaItem}>Regional Charts</Text>
            </View>
          </View>
        </View>

        <View style={styles.footer}>
          <FluidPressable style={styles.enterBtn} onPress={onEnter} scaleTo={0.96}>
            <Text style={styles.enterBtnText}>Enter AirBeats</Text>
            <View style={styles.arrowChip}>
              <Ionicons name="arrow-forward" size={16} color={COLORS.ctaBg} />
            </View>
          </FluidPressable>
        </View>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  content: {
    flex: 1,
    paddingHorizontal: 26,
    paddingVertical: 28,
    justifyContent: 'space-between',
  },
  topMark: {
    alignItems: 'center',
    paddingTop: 10,
  },
  editionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  editionDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.syncAccent,
  },
  brandMark: {
    color: COLORS.text,
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 3,
  },
  centerBlock: {
    alignItems: 'center',
    gap: 18,
  },
  logoFrame: {
    marginBottom: 8,
    padding: 18,
    borderRadius: 42,
    borderColor: COLORS.acrylicSpecularTop,
    ...LIVING_SHADOWS.luminous,
  },
  title: {
    color: COLORS.text,
    fontSize: 36,
    lineHeight: 42,
    fontWeight: '800',
    letterSpacing: -1,
    textAlign: 'center',
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 308,
  },
  metaPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  metaItem: {
    color: COLORS.primaryGlow,
    fontSize: 12,
    fontWeight: '600',
  },
  footer: {
    paddingBottom: 10,
  },
  enterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: COLORS.ctaBg,
    height: 58,
    borderRadius: RADII.pill,
    ...LIVING_SHADOWS.luminous,
  },
  enterBtnText: {
    color: COLORS.ctaText,
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  arrowChip: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.ctaText,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
