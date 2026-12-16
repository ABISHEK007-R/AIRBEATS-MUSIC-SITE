import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AirBeatsLogo } from '../components/AirBeatsLogo';
import {
  GlassBackdrop,
  GlassDivider,
  GlassPressable,
  GlassSurface,
} from '../components/PureGlassUI';
import { useTheme } from '../context/ThemeContext';
import { MONO_FONT, RADII } from '../theme/colors';

const STUDIO_SPECS = [
  { code: '01', title: 'STATE-CURATED MIXES', detail: 'Regional language playlists & top local charts' },
  { code: '02', title: 'OFFLINE VAULT', detail: 'Deduplicated high-rate local cache & batch save' },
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
            <Text style={[styles.brandCode, { color: colors.textMuted }]}>AIRBEATS // AUDIO CONSOLE</Text>
          </View>
          <GlassPressable
            style={[styles.themeBox, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
            onPress={() => setPickerVisible(true)}
          >
            <View style={[styles.swatchBlock, { backgroundColor: activePreset.swatch }]} />
            <Text style={[styles.themeBoxText, { color: colors.text }]}>{activePreset.name}</Text>
          </GlassPressable>
        </View>

        <View style={styles.heroZone}>
          <View style={styles.emblemRow}>
            <GlassSurface elevated style={styles.logoFrame}>
              <AirBeatsLogo size={68} />
            </GlassSurface>
            <View style={styles.eyebrowStack}>
              <Text style={[styles.eyebrowMono, { color: colors.primaryGlow }]}>STUDIO ARCHITECTURE</Text>
              <Text style={[styles.title, { color: colors.text }]}>Music,{'\n'}Precision Built.</Text>
            </View>
          </View>

          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            Architectural frosted workspace built for regional discovery, uninterrupted offline playback, and tight multi-device clock sync.
          </Text>

          <GlassSurface leftAccentColor={colors.primaryGlow} style={styles.specLedger}>
            {STUDIO_SPECS.map((spec, idx) => (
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

        <GlassPressable
          style={[styles.enterBtn, { backgroundColor: colors.ctaBg }]}
          onPress={onEnter}
          scaleTo={0.985}
        >
          <Text style={[styles.enterText, { color: colors.ctaText }]}>ENTER WORKSPACE</Text>
          <Ionicons name="arrow-forward" size={18} color={colors.ctaText} />
        </GlassPressable>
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
    gap: 7,
    borderWidth: 1,
    borderRadius: RADII.control,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  swatchBlock: { width: 10, height: 10, borderRadius: RADII.xs },
  themeBoxText: { fontSize: 11.5, fontWeight: '700' },
  heroZone: { gap: 18 },
  emblemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  logoFrame: {
    padding: 12,
    borderRadius: RADII.card,
  },
  eyebrowStack: { flex: 1, gap: 4 },
  eyebrowMono: {
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  title: {
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.7,
    lineHeight: 33,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  specLedger: {
    paddingLeft: 3,
  },
  specRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  specCode: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
  },
  specBody: { flex: 1, gap: 2 },
  specTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  specDetail: {
    fontSize: 12,
    lineHeight: 17,
  },
  enterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    height: 54,
    borderRadius: RADII.control,
  },
  enterText: {
    fontFamily: MONO_FONT,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 1,
  },
});
