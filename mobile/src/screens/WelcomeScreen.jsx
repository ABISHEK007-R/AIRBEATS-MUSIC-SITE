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

export function WelcomeScreen({ onEnter }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const riseAnim = useRef(new Animated.Value(18)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(riseAnim, {
        toValue: 0,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, riseAnim]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <Animated.View
        style={[
          styles.content,
          { opacity: fadeAnim, transform: [{ translateY: riseAnim }] },
        ]}
      >
        <View style={styles.topMark}>
          <Text style={styles.brandMark}>AIRBEATS</Text>
        </View>

        <View style={styles.centerBlock}>
          <View style={styles.logoFrame}>
            <AirBeatsLogo size={108} elevated />
          </View>

          <Text style={styles.title}>Every Beat,{'\n'}Perfectly Aligned.</Text>
          <Text style={styles.subtitle}>
            Full-length regional charts, personal mixes, and frame-accurate Hotspot Wi-Fi playback across devices.
          </Text>

          <View style={styles.metaRow}>
            <Text style={styles.metaItem}>Full Tracks</Text>
            <Text style={styles.metaDot}>•</Text>
            <Text style={styles.metaItem}>Master Clock Sync</Text>
            <Text style={styles.metaDot}>•</Text>
            <Text style={styles.metaItem}>Local Charts</Text>
          </View>
        </View>

        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.enterBtn}
            onPress={onEnter}
            activeOpacity={0.88}
          >
            <Text style={styles.enterBtnText}>Continue</Text>
            <Ionicons name="arrow-forward" size={18} color={COLORS.ctaText} />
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
    paddingHorizontal: 28,
    paddingVertical: 28,
    justifyContent: 'space-between',
  },
  topMark: {
    alignItems: 'center',
    paddingTop: 8,
  },
  brandMark: {
    color: COLORS.textSubtle,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 3.2,
  },
  centerBlock: {
    alignItems: 'center',
    gap: 18,
  },
  logoFrame: {
    marginBottom: 8,
    padding: 16,
    borderRadius: 40,
    backgroundColor: COLORS.surface,
  },
  title: {
    color: COLORS.text,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '800',
    letterSpacing: -0.9,
    textAlign: 'center',
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 300,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  metaItem: {
    color: COLORS.primaryGlow,
    fontSize: 12.5,
    fontWeight: '600',
  },
  metaDot: {
    color: COLORS.textSubtle,
    fontSize: 12,
  },
  footer: {
    paddingBottom: 10,
  },
  enterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.ctaBg,
    height: 54,
    borderRadius: RADII.pill,
  },
  enterBtnText: {
    color: COLORS.ctaText,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
});
