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
import { COLORS, MONO_FONT, RADII } from '../theme/colors';

export function WelcomeScreen({ onEnter }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const riseAnim = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(riseAnim, {
        toValue: 0,
        duration: 380,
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
        <View style={styles.topRack}>
          <View style={styles.rackLeft}>
            <View style={styles.ledGreen} />
            <Text style={styles.rackCode}>SYS_BOOT // MONOLITH_AUDIO_DECK</Text>
          </View>
          <Text style={styles.rackVer}>REV 1.5.0</Text>
        </View>

        <View style={styles.centerConsole}>
          <AcrylicCard elevated accentColor={COLORS.primary} style={styles.deckPlate}>
            <View style={styles.plateInner}>
              <AirBeatsLogo size={92} />
              <View style={styles.plateTextCol}>
                <Text style={styles.brandWordmark}>AIRBEATS</Text>
                <Text style={styles.brandTag}>PRECISION AUDIO CONSOLE</Text>
              </View>
            </View>
            <View style={styles.plateMeter}>
              <View style={styles.meterBarA} />
              <View style={styles.meterBarB} />
              <View style={styles.meterBarC} />
            </View>
          </AcrylicCard>

          <View style={styles.copyBlock}>
            <Text style={styles.headline}>PURE SOUND.{'\n'}ZERO DRIFT.</Text>
            <Text style={styles.subcopy}>
              Built with regional 50-100 track genre mixes, local offline deck storage, and sub-10ms UDP master-clock sync.
            </Text>
          </View>

          <View style={styles.specGrid}>
            <View style={styles.specCell}>
              <Text style={styles.specLabel}>SYNC TARGET</Text>
              <Text style={[styles.specValue, { color: COLORS.syncAccent }]}>&lt; 10 MS</Text>
            </View>
            <View style={styles.specCell}>
              <Text style={styles.specLabel}>GENRE MIXES</Text>
              <Text style={[styles.specValue, { color: COLORS.primaryGlow }]}>50-100 TRK</Text>
            </View>
            <View style={styles.specCell}>
              <Text style={styles.specLabel}>CACHE ENGINE</Text>
              <Text style={styles.specValue}>P2P + OFFLINE</Text>
            </View>
          </View>
        </View>

        <View style={styles.footer}>
          <FluidPressable style={styles.enterSwitch} onPress={onEnter} scaleTo={0.97}>
            <Text style={styles.enterSwitchText}>ENTER CONSOLE</Text>
            <View style={styles.switchKey}>
              <Ionicons name="power" size={18} color={COLORS.primary} />
            </View>
          </FluidPressable>
        </View>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 18,
    justifyContent: 'space-between',
  },
  topRack: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingBottom: 12,
  },
  rackLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ledGreen: { width: 8, height: 8, backgroundColor: COLORS.syncAccent },
  rackCode: {
    color: COLORS.textMuted,
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  rackVer: {
    color: COLORS.primaryGlow,
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '800',
  },
  centerConsole: { gap: 22 },
  deckPlate: {
    padding: 18,
    gap: 14,
  },
  plateInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  plateTextCol: { flex: 1, gap: 4 },
  brandWordmark: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 2.2,
  },
  brandTag: {
    color: COLORS.primaryGlow,
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  plateMeter: {
    flexDirection: 'row',
    gap: 4,
    height: 4,
  },
  meterBarA: { flex: 3, backgroundColor: COLORS.primary },
  meterBarB: { flex: 2, backgroundColor: COLORS.syncAccent },
  meterBarC: { flex: 1, backgroundColor: COLORS.border },
  copyBlock: { gap: 10 },
  headline: {
    color: COLORS.text,
    fontSize: 34,
    lineHeight: 38,
    fontWeight: '900',
    letterSpacing: -1,
  },
  subcopy: {
    color: COLORS.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  specGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  specCell: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.tile,
    paddingVertical: 11,
    paddingHorizontal: 10,
    gap: 4,
  },
  specLabel: {
    color: COLORS.textSubtle,
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '700',
  },
  specValue: {
    color: COLORS.text,
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '800',
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 16,
  },
  enterSwitch: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.ctaBg,
    borderRadius: RADII.tile,
    paddingHorizontal: 18,
    height: 58,
  },
  enterSwitchText: {
    color: COLORS.ctaText,
    fontFamily: MONO_FONT,
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  switchKey: {
    width: 34,
    height: 34,
    borderRadius: RADII.xs,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
