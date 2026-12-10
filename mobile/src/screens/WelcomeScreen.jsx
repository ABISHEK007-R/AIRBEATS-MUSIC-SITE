import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AirBeatsLogo } from '../components/AirBeatsLogo';
import { COLORS, RADII } from '../theme/colors';

const HIGHLIGHTS = [
  { icon: 'disc-outline', label: 'Full-Length Audio' },
  { icon: 'wifi', label: 'Zero-Lag Hotspot Sync' },
  { icon: 'location-outline', label: 'Local Charts & Artists' },
];

export function WelcomeScreen({ onEnter }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(22)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 520,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 520,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.07,
          duration: 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [fadeAnim, slideAnim, pulseAnim]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <Animated.View
        style={[
          styles.content,
          { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
        ]}
      >
        <View style={styles.topTagRow}>
          <View style={styles.brandBadge}>
            <View style={styles.liveDot} />
            <Text style={styles.brandBadgeText}>AIRBEATS STUDIO</Text>
          </View>
        </View>

        <View style={styles.centerBlock}>
          <View style={styles.haloStage}>
            <Animated.View
              style={[
                styles.outerHalo,
                { transform: [{ scale: pulseAnim }] },
              ]}
            />
            <View style={styles.innerHalo} />
            <AirBeatsLogo size={116} elevated />
          </View>

          <Text style={styles.title}>
            Sound,{'\n'}
            <Text style={styles.titleAccent}>In Perfect Sync.</Text>
          </Text>

          <Text style={styles.tagline}>
            Stream full tracks instantly, discover regional icons, and lock playback across nearby phones over Hotspot Wi-Fi.
          </Text>

          <View style={styles.pillsWrap}>
            {HIGHLIGHTS.map((item) => (
              <View key={item.label} style={styles.featurePill}>
                <Ionicons name={item.icon} size={14} color={COLORS.primary} />
                <Text style={styles.featurePillText}>{item.label}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.enterBtn}
            onPress={onEnter}
            activeOpacity={0.86}
          >
            <Text style={styles.enterBtnText}>Start Listening</Text>
            <View style={styles.enterArrowCircle}>
              <Ionicons name="arrow-forward" size={17} color={COLORS.primary} />
            </View>
          </TouchableOpacity>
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
    paddingVertical: 26,
    justifyContent: 'space-between',
  },
  topTagRow: {
    alignItems: 'center',
    paddingTop: 6,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
  },
  brandBadgeText: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  centerBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  haloStage: {
    width: 196,
    height: 196,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  outerHalo: {
    position: 'absolute',
    width: 186,
    height: 186,
    borderRadius: 93,
    borderWidth: 1,
    borderColor: 'rgba(255, 90, 54, 0.24)',
    backgroundColor: 'rgba(255, 90, 54, 0.05)',
  },
  innerHalo: {
    position: 'absolute',
    width: 148,
    height: 148,
    borderRadius: 74,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(255, 90, 54, 0.09)',
  },
  title: {
    color: COLORS.text,
    fontSize: 36,
    lineHeight: 41,
    fontWeight: '900',
    letterSpacing: -0.9,
    textAlign: 'center',
  },
  titleAccent: {
    color: COLORS.primaryGlow,
  },
  tagline: {
    color: COLORS.textMuted,
    fontSize: 14.5,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 300,
  },
  pillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  featurePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  featurePillText: {
    color: COLORS.text,
    fontSize: 11.5,
    fontWeight: '600',
  },
  footer: {
    paddingBottom: 6,
  },
  enterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.primary,
    height: 58,
    borderRadius: RADII.pill,
    paddingLeft: 24,
    paddingRight: 10,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8,
  },
  enterBtnText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  enterArrowCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
