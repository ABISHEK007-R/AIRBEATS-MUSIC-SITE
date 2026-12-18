import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AirBeatsLogo } from '../components/AirBeatsLogo';
import {
  GlassBackdrop,
  GlassDivider,
  GlassSurface,
  JewelButton,
} from '../components/PureGlassUI';
import { useTheme } from '../context/ThemeContext';
import { MONO_FONT, RADII } from '../theme/colors';

const JEWEL_SPECS = [
  { code: '01', title: 'GENRE-LOCKED QUEUES', detail: 'State-language mixes with pure Up Next progression' },
  { code: '02', title: 'SYNCED LYRICS & VAULT', detail: 'Time-synced lines saved for offline playback' },
  { code: '03', title: 'MASTER CLOCK SYNC', detail: 'Sub-10ms LAN alignment with P2P chunk sharing' },
];

export function WelcomeScreen({ onEnter }) {
  const { colors, activePreset, setPickerVisible } = useTheme();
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
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top', 'bottom', 'left', 'right']}>
      <GlassBackdrop />
      <Animated.View
        style={[
          styles.container,
          { opacity: fadeAnim, transform: [{ translateY: riseAnim }] },
        ]}
      >
        <View style={[styles.headerStrip, { borderBottomColor: colors.glassBorderSubtle }]}>
          <View style={styles.brandBlock}>
            <View style={[styles.statusLed, { backgroundColor: colors.syncAccent }]} />
            <Text style={[styles.brandCode, { color: colors.textMuted }]}>AIRBEATS // JEWEL CONSOLE</Text>
          </View>
          <JewelButton
            style={[styles.themeBox, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
            onPress={() => setPickerVisible(true)}
          >
            <View style={[styles.swatchBlock, { backgroundColor: activePreset.swatch || colors.primary }]} />
            <Text style={[styles.themeBoxText, { color: colors.text }]}>{activePreset.name}</Text>
          </JewelButton>
        </View>

        <View style={styles.heroZone}>
          <View style={styles.emblemRow}>
            <GlassSurface elevated chamferAccent accentColor={colors.borderActive} style={styles.logoFrame}>
              <AirBeatsLogo size={74} />
            </GlassSurface>
            <View style={styles.eyebrowStack}>
              <Text style={[styles.eyebrowMono, { color: colors.primary }]}>AIRBEATS // AUDIO DECK</Text>
              <Text style={[styles.title, { color: colors.text }]}>Pure Sound,{'\n'}Precision Cut.</Text>
            </View>
          </View>

          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            Deep obsidian audio deck built for pure genre discovery, offline lyric sync, and calibrated multi-device timing.
          </Text>

          <GlassSurface leftAccentColor={colors.primaryGlow} chamferAccent style={styles.specLedger}>
            {JEWEL_SPECS.map((spec, idx) => (
              <View key={spec.code}>
                {idx > 0 && <GlassDivider />}
                <View style={styles.specRow}>
                  <Text style={[styles.specCode, { color: colors.primaryGlow }]}>{spec.code}</Text>
                  <View style={styles.specBody}>
                    <Text style={[styles.specTitle, { color: colors.text }]}>{spec.title}</Text>
                    <Text style={[styles.specDetail, { color: colors.textMuted }]}>{spec.detail}</Text>
                  </View>
                </View>
              </View>
            ))}
          </GlassSurface>
        </View>

        <JewelButton
          active
          glowColor={colors.primaryGlow}
          style={[styles.enterBtn, { backgroundColor: colors.ctaBg, borderColor: colors.borderActive }]}
          onPress={onEnter}
          scaleTo={0.98}
        >
          <Text style={[styles.enterText, { color: colors.ctaText }]}>ENTER AIRBEATS</Text>
          <Ionicons name="arrow-forward" size={18} color={colors.ctaText} />
        </JewelButton>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    flex: 1,
    paddingHorizontal: 18,
    paddingBottom: 20,
    justifyContent: 'space-between',
  },
  headerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  brandBlock: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusLed: { width: 8, height: 8, borderRadius: RADII.xs },
  brandCode: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  themeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  swatchBlock: { width: 10, height: 10, borderRadius: RADII.xs },
  themeBoxText: { fontSize: 11.5, fontWeight: '700' },
  heroZone: { gap: 18 },
  emblemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
  },
  logoFrame: {
    width: 86,
    height: 86,
    padding: 9,
    borderRadius: RADII.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrowStack: { flex: 1, gap: 4 },
  eyebrowMono: {
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.6,
    lineHeight: 33,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  specLedger: {
    paddingVertical: 4,
    paddingRight: 14,
    paddingLeft: 16,
  },
  specRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    gap: 12,
  },
  specCode: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '800',
    width: 24,
  },
  specBody: { flex: 1, gap: 2 },
  specTitle: { fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4 },
  specDetail: { fontSize: 12 },
  enterBtn: {
    height: 50,
    borderRadius: RADII.control,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  enterText: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
});
