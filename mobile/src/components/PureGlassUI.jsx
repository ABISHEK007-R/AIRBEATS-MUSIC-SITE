import React, { useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { GLASS_SHADOWS, MONO_FONT, RADII } from '../theme/colors';

/**
 * Calibrated Obsidian Jewel refraction backdrop with dual angled facet washes
 * and an optical horizon hairline.
 */
export function GlassBackdrop({ variant = 'default' }) {
  const { colors } = useTheme();
  const isSync = variant === 'sync';
  const isRose = variant === 'rose';
  const topZoneColor = isSync
    ? colors.syncMuted
    : isRose
      ? colors.favoriteMuted
      : colors.glassOrbPrimary;
  const bottomZoneColor = isSync
    ? colors.glassOrbPrimary
    : isRose
      ? colors.primaryMuted
      : colors.glassOrbSecondary;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[styles.topBand, { backgroundColor: topZoneColor }]} />
      <View style={[styles.prismDiag, { backgroundColor: colors.primaryMuted }]} />
      <View style={[styles.bottomBand, { backgroundColor: bottomZoneColor }]} />
      <View
        style={[
          styles.horizonRule,
          { backgroundColor: colors.glassBorderSubtle },
        ]}
      />
    </View>
  );
}

/**
 * Jewel-cut optical card container: deep obsidian depth, light-catch specular bevel,
 * precision top-right chamfer bracket, and optional active rail.
 */
export function GlassSurface({
  children,
  style,
  variant = 'default',
  elevated = false,
  padded = false,
  accentColor = null,
  leftAccentColor = null,
  chamferAccent = false,
  onLayout = undefined,
}) {
  const { colors } = useTheme();
  const isSync = variant === 'sync';
  const isAccent = variant === 'accent';
  const isDanger = variant === 'danger';

  const bgColor = isSync
    ? colors.syncMuted
    : isAccent
      ? colors.primaryMuted
      : isDanger
        ? colors.dangerMuted
        : elevated
          ? colors.glassFillElevated
          : colors.glassFill;

  const borderColor = accentColor
    ? accentColor
    : isSync
      ? colors.syncBorder
      : isAccent
        ? colors.borderActive
        : isDanger
          ? colors.danger
          : colors.glassBorder;

  return (
    <View
      onLayout={onLayout}
      style={[
        styles.glassSurface,
        {
          backgroundColor: bgColor,
          borderColor,
        },
        padded && styles.glassPadded,
        elevated && GLASS_SHADOWS.card,
        style,
      ]}
    >
      <View
        pointerEvents="none"
        style={[
          styles.specularTop,
          { backgroundColor: colors.glassSpecularTop },
        ]}
      />
      {(chamferAccent || elevated) && (
        <View
          pointerEvents="none"
          style={[
            styles.surfaceFacetCorner,
            {
              borderTopColor: accentColor || colors.primaryGlow,
              borderRightColor: accentColor || colors.primaryGlow,
            },
          ]}
        />
      )}
      {leftAccentColor ? (
        <View
          pointerEvents="none"
          style={[styles.leftAccentRail, { backgroundColor: leftAccentColor }]}
        />
      ) : null}
      {children}
    </View>
  );
}

/**
 * Signature AirBeats Optical Chamfered Button:
 * Custom dual-bevel corner brackets, light-catch catchlight bar, and calibrated active jewel halo.
 */
export function JewelButton({
  children,
  style,
  containerStyle,
  onPress,
  onLongPress,
  disabled = false,
  active = false,
  chamfered = true,
  glowColor = null,
  scaleTo = 0.975,
  hitSlop,
  accessibilityLabel,
}) {
  const { colors } = useTheme();
  const scale = useRef(new Animated.Value(1)).current;
  const resolvedGlow = glowColor || colors.primaryGlow;

  // Hoist outer flex/width/margin layout properties onto Pressable so Android Flexbox
  // never collapses inner Animated.View buttons (fixes blank flex:1 segmented buttons).
  const flatStyle = StyleSheet.flatten(style) || {};
  const outerLayout = {};
  const innerStyle = { ...flatStyle };
  for (const key of [
    'flex',
    'flexGrow',
    'flexShrink',
    'flexBasis',
    'alignSelf',
    'margin',
    'marginTop',
    'marginBottom',
    'marginLeft',
    'marginRight',
    'marginHorizontal',
    'marginVertical',
    'width',
    'minWidth',
    'maxWidth',
  ]) {
    if (innerStyle[key] !== undefined) {
      outerLayout[key] = innerStyle[key];
      delete innerStyle[key];
    }
  }
  const innerStretchWidth =
    outerLayout.flex !== undefined || outerLayout.flexGrow !== undefined || outerLayout.width !== undefined
      ? { width: '100%' }
      : null;

  const animateTo = (val) => {
    Animated.spring(scale, {
      toValue: val,
      useNativeDriver: true,
      speed: 48,
      bounciness: 1,
    }).start();
  };

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      hitSlop={hitSlop}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPressIn={() => {
        if (!disabled) animateTo(scaleTo);
      }}
      onPressOut={() => animateTo(1)}
      style={({ pressed }) => [
        outerLayout,
        containerStyle,
        pressed && !disabled ? { opacity: 0.88 } : null,
        disabled ? { opacity: 0.45 } : null,
      ]}
    >
      <Animated.View
        style={[
          styles.jewelBase,
          innerStretchWidth,
          active && {
            borderColor: resolvedGlow,
            shadowColor: resolvedGlow,
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0.45,
            shadowRadius: 8,
            elevation: 6,
          },
          innerStyle,
          { transform: [{ scale }] },
        ]}
      >
        <View
          pointerEvents="none"
          style={[
            styles.buttonSpecular,
            { backgroundColor: active ? resolvedGlow : colors.glassSpecularTop },
          ]}
        />
        {chamfered && (
          <>
            <View
              pointerEvents="none"
              style={[
                styles.chamferTL,
                { borderColor: active ? resolvedGlow : colors.glassSpecularEdge },
              ]}
            />
            <View
              pointerEvents="none"
              style={[
                styles.chamferBR,
                { borderColor: active ? resolvedGlow : colors.glassSpecularEdge },
              ]}
            />
          </>
        )}
        {children}
      </Animated.View>
    </Pressable>
  );
}

export function GlassPressable(props) {
  return <JewelButton {...props} />;
}

/**
 * Compact chamfered jewel label / status tag.
 */
export function GlassTag({ children, style, active = false, sync = false }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.tag,
        {
          backgroundColor: sync
            ? colors.syncMuted
            : active
              ? colors.primaryMuted
              : colors.glassPillBg,
          borderColor: sync
            ? colors.syncBorder
            : active
              ? colors.borderActive
              : colors.glassBorder,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export const GlassPill = GlassTag;

/**
 * Architectural section rule with index code, uppercase clarity & light-catch line.
 */
export function SectionRule({ code, title, rightText, rightColor }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionRuleWrap}>
      <View style={styles.sectionRuleTop}>
        <View style={styles.sectionRuleLeft}>
          {code ? (
            <View
              style={[
                styles.codeChip,
                { backgroundColor: colors.primaryMuted, borderColor: colors.borderActive },
              ]}
            >
              <Text style={[styles.sectionCode, { color: colors.primaryGlow }]}>
                {code}
              </Text>
            </View>
          ) : null}
          <Text style={[styles.sectionTitle, { color: colors.text }]} numberOfLines={1}>
            {title}
          </Text>
        </View>
        {rightText ? (
          <Text
            style={[
              styles.sectionRight,
              { color: rightColor || colors.textMuted },
            ]}
            numberOfLines={1}
          >
            {rightText}
          </Text>
        ) : null}
      </View>
      <View style={[styles.ruleLine, { backgroundColor: colors.glassBorderSubtle }]} />
    </View>
  );
}

/**
 * Hairline divider.
 */
export function GlassDivider({ style }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.divider,
        { backgroundColor: colors.glassBorderSubtle },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  topBand: {
    position: 'absolute',
    top: -120,
    left: -40,
    right: -40,
    height: 270,
    opacity: 0.56,
  },
  prismDiag: {
    position: 'absolute',
    top: 20,
    right: -60,
    width: 220,
    height: 180,
    opacity: 0.14,
    transform: [{ rotate: '-18deg' }],
  },
  bottomBand: {
    position: 'absolute',
    bottom: -140,
    left: -60,
    right: -60,
    height: 250,
    opacity: 0.38,
  },
  horizonRule: {
    position: 'absolute',
    top: 108,
    left: 14,
    right: 14,
    height: 1,
  },
  glassSurface: {
    borderRadius: RADII.card,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  glassPadded: {
    padding: 13,
  },
  specularTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
  },
  surfaceFacetCorner: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 7,
    height: 7,
    borderTopWidth: 1.5,
    borderRightWidth: 1.5,
    opacity: 0.72,
  },
  leftAccentRail: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 3,
  },
  jewelBase: {
    position: 'relative',
    overflow: 'hidden',
  },
  buttonSpecular: {
    position: 'absolute',
    top: 0,
    left: 4,
    right: 4,
    height: 1,
    opacity: 0.55,
  },
  chamferTL: {
    position: 'absolute',
    top: 2,
    left: 2,
    width: 5,
    height: 5,
    borderTopWidth: 1.25,
    borderLeftWidth: 1.25,
    opacity: 0.8,
  },
  chamferBR: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 5,
    height: 5,
    borderBottomWidth: 1.25,
    borderRightWidth: 1.25,
    opacity: 0.8,
  },
  tag: {
    borderRadius: RADII.control,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sectionRuleWrap: {
    gap: 6,
  },
  sectionRuleTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionRuleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  codeChip: {
    borderWidth: 1,
    borderRadius: RADII.xs,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  sectionCode: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  sectionRight: {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  ruleLine: {
    height: 1,
    width: '100%',
  },
  divider: {
    height: 1,
    width: '100%',
  },
});
