import React, { useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { GLASS_SHADOWS, MONO_FONT, RADII } from '../theme/colors';

/**
 * Architectural atmospheric glass backdrop with subtle calibrated depth zones.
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
 * Sharp architectural Pure Glass panel with hairline perimeter, specular top edge,
 * and optional left structural accent stripe.
 */
export function GlassSurface({
  children,
  style,
  variant = 'default',
  elevated = false,
  padded = false,
  accentColor = null,
  leftAccentColor = null,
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
 * Architectural micro-chamfered rectangular badge / tag.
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
 * Architectural section header strip with numeric index code, uppercase title & hairline rule.
 */
export function SectionRule({ code, title, rightText, rightColor }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionRuleWrap}>
      <View style={styles.sectionRuleTop}>
        <View style={styles.sectionRuleLeft}>
          {code ? (
            <Text style={[styles.sectionCode, { color: colors.primaryGlow }]}>
              {code}
            </Text>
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
 * Hairline architectural grid divider.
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

/**
 * Crisp rectangular pressable with tight mechanical compression feedback.
 */
export function GlassPressable({
  children,
  style,
  onPress,
  onLongPress,
  disabled = false,
  scaleTo = 0.985,
  hitSlop,
  accessibilityLabel,
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (val) => {
    Animated.spring(scale, {
      toValue: val,
      useNativeDriver: true,
      speed: 45,
      bounciness: 1,
    }).start();
  };

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      hitSlop={hitSlop}
      accessibilityLabel={accessibilityLabel}
      onPressIn={() => {
        if (!disabled) animateTo(scaleTo);
      }}
      onPressOut={() => animateTo(1)}
      style={({ pressed }) => [
        pressed && !disabled ? { opacity: 0.86 } : null,
        disabled ? { opacity: 0.45 } : null,
      ]}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topBand: {
    position: 'absolute',
    top: -120,
    left: -40,
    right: -40,
    height: 280,
    opacity: 0.65,
  },
  bottomBand: {
    position: 'absolute',
    bottom: -140,
    left: -60,
    right: -60,
    height: 260,
    opacity: 0.5,
  },
  horizonRule: {
    position: 'absolute',
    top: 148,
    left: 0,
    right: 0,
    height: 1,
    opacity: 0.35,
  },
  glassSurface: {
    borderRadius: RADII.card,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  glassPadded: {
    padding: 14,
  },
  specularTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    opacity: 0.75,
  },
  leftAccentRail: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 3,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADII.control,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  sectionRuleWrap: {
    gap: 6,
  },
  sectionRuleTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionRuleLeft: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 7,
    flex: 1,
  },
  sectionCode: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  sectionRight: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: '700',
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
