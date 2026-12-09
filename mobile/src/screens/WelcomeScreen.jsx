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
  const slideAnim = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 560,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 8,
        tension: 42,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.auroraTop} />
      <View style={styles.auroraMid} />
      <View style={styles.auroraBottom} />

      <Animated.View
        style={[
          styles.content,
          { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
        ]}
      >
        <View style={styles.centerBlock}>
          <View style={styles.logoWrap}>
            <AirBeatsLogo size={144} />
          </View>

          <Text style={styles.title}>AirBeats</Text>
          <Text style={styles.tagline}>
            Fluid high-fidelity music that flows with your day.
          </Text>
        </View>

        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.enterBtn}
            onPress={onEnter}
            activeOpacity={0.86}
          >
            <Text style={styles.enterBtnText}>Enter</Text>
            <Ionicons name="arrow-forward" size={20} color={COLORS.bg} />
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
    overflow: 'hidden',
  },
  auroraTop: {
    position: 'absolute',
    top: -110,
    right: -70,
    width: 310,
    height: 310,
    borderRadius: 155,
    backgroundColor: COLORS.auroraEmerald,
  },
  auroraMid: {
    position: 'absolute',
    top: '32%',
    left: -130,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: COLORS.auroraIndigo,
  },
  auroraBottom: {
    position: 'absolute',
    bottom: -130,
    right: -80,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: COLORS.auroraCyan,
  },
  content: {
    flex: 1,
    paddingHorizontal: 28,
    paddingVertical: 36,
    justifyContent: 'space-between',
  },
  centerBlock: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWrap: {
    marginBottom: 28,
  },
  title: {
    color: COLORS.text,
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  tagline: {
    color: COLORS.textMuted,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    marginTop: 10,
    paddingHorizontal: 14,
  },
  footer: {
    paddingBottom: 12,
  },
  enterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: COLORS.primary,
    borderRadius: RADII.pill,
    paddingVertical: 18,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.36,
    shadowRadius: 20,
    elevation: 10,
  },
  enterBtnText: {
    color: COLORS.bg,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
});
