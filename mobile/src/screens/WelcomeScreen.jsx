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
import { MONO_FONT, RADII, SERIF_FONT } from '../theme/colors';

const LINER_NOTES = [
  { code: 'SIDE A', title: 'REGIONAL PRESSINGS', detail: 'State-aligned language shelves & full-length hits' },
  { code: 'SIDE B', title: 'OFFLINE ARCHIVE', detail: 'Deduplicated local sleeve vault & missing track sync' },
  { code: 'LOCKED', title: 'MASTER CLOCK', detail: 'Sub-10ms LAN alignment with shared chunk relay' },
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
            <View style={[styles.statusLed, { backgroundColor: colors.primary }]} />
            <Text style={[styles.brandCode, { color: colors.textMuted }]}>AIRBEATS // VINYL PRESS</Text>
          </View>
          <GlassPressable
            style={[styles.themeBox, { backgroundColor: colors.glassFill, borderColor: colors.glassBorder }]}
            onPress={() => setPickerVisible(true)}
          >
            <View style={[styles.swatchBlock, { backgroundColor: activePreset.swatch || colors.primary }]} />
            <Text style={[styles.themeBoxText, { color: colors.text }]}>{activePreset.name}</Text>
          </GlassPressable>
        </View>

        <View style={styles.heroZone}>
          <View style={styles.emblemRow}>
            <View style={styles.vinylStage}>
              <View
                style={[
                  styles.vinylDisc,
                  { backgroundColor: colors.vinylBlack || '#0D0C0B', borderColor: colors.glassBorder },
                ]}
              >
                <View style={[styles.vinylGroove, { borderColor: colors.vinylGroove || colors.glassBorderSubtle }]} />
                <View style={[styles.vinylInnerRing, { borderColor: colors.primary }]} />
              </View>
              <GlassSurface elevated style={styles.logoFrame}>
                <AirBeatsLogo size={64} />
              </GlassSurface>
            </View>
            <View style={styles.eyebrowStack}>
              <Text style={[styles.eyebrowMono, { color: colors.primary }]}>EDITORIAL SLATE</Text>
              <Text style={[styles.title, { color: colors.text }]}>Warm Sound,{'\n'}On Every Deck.</Text>
            </View>
          </View>

          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            A quiet warm-slate listening room for regional discovery, gapless local sleeves, and tightly clocked multi-room sessions.
          </Text>

          <GlassSurface leftAccentColor={colors.primary} style={styles.specLedger}>
            {LINER_NOTES.map((spec, idx) => (
              <View key={spec.code}>
                {idx > 0 && <GlassDivider />}
                <View style={styles.specRow}>
                  <Text style={[styles.specCode, { color: colors.primary }]}>{spec.code}</Text>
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
          <Text style={[styles.enterText, { color: colors.ctaText }]}>ENTER LISTENING ROOM</Text>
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
    gap: 16,
  },
  vinylStage: {
    width: 102,
    height: 88,
    position: 'relative',
    justifyContent: 'center',
  },
  vinylDisc: {
    position: 'absolute',
    right: 0,
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vinylGroove: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vinylInnerRing: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
  },
  logoFrame: {
    width: 80,
    height: 80,
    padding: 7,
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
    fontFamily: SERIF_FONT,
    fontSize: 27,
    fontWeight: '700',
    letterSpacing: -0.4,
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
    fontSize: 10.5,
    fontWeight: '800',
    width: 48,
  },
  specBody: { flex: 1, gap: 2 },
  specTitle: { fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4 },
  specDetail: { fontSize: 12 },
  enterBtn: {
    height: 50,
    borderRadius: RADII.control,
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
