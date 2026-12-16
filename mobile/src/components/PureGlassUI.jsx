import React, { useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { GLASS_SHADOWS, RADII } from '../theme/colors';

/**
 * Soft atmospheric light pools behind frosted Pure Glass panels.
 */
export function GlassBackdrop({ variant = 'default' }) {
  const { colors } = useTheme();
  const isSync = variant === 'sync';
  const isRose = variant === 'rose';
  const topOrbColor = isSync
    ? colors.syncMuted
    : isRose
      ? colors.favoriteMuted
      : colors.glassOrbPrimary;
  const bottomOrbColor = isSync
    ? colors.glassOrbPrimary
    : isRose
      ? colors.primaryMuted
      : colors.glassOrbSecondary;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View
        style={[
          styles.orbTopRight,
          { backgroundColor: topOrbColor },
        ]}
      />
      <View
        style={[
          styles.orbBottomLeft,
          { backgroundColor: bottomOrbColor },
        ]}
      />
      <View
        style={[
          styles.orbCenterGlow,
          { backgroundColor: colors.glassFill },
        ]}
      />
    </View>
  );
}

/**
 * Calibrated translucent frosted glass surface with crisp specular top edge & hairline perimeter.
 */
export function GlassSurface({
  children,
  style,
  variant = 'default',
  elevated = false,
  padded = false,
  accentColor = null,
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
      {children}
    </View>
  );
}

/**
 * Compact translucent glass pill chip for badges, tags, and filter controls.
 */
export function GlassPill({ children, style, active = false, sync = false }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.pill,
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

/**
 * Hairline translucent separator line.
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
 * Crisp glass pressable with gentle spring compression and optical dimming feedback.
 */
export function GlassPressable({
  children,
  style,
  onPress,
  onLongPress,
  disabled = false,
  scaleTo = 0.97,
  hitSlop,
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (val) => {
    Animated.spring(scale, {
      toValue: val,
      useNativeDriver: true,
      speed: 38,
      bounciness: 3,
    }).start();
  };

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      hitSlop={hitSlop}
      onPressIn={() => {
        if (!disabled) animateTo(scaleTo);
      }}
      onPressOut={() => animateTo(1)}
      style={({ pressed }) => [
        pressed && !disabled ? { opacity: 0.88 } : null,
        disabled ? { opacity: 0.48 } : null,
      ]}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  orbTopRight: {
    position: 'absolute',
    top: -110,
    right: -80,
    width: 320,
    height: 320,
    borderRadius: 160,
    opacity: 0.85,
  },
  orbBottomLeft: {
    position: 'absolute',
    bottom: -120,
    left: -90,
    width: 300,
    height: 300,
    borderRadius: 150,
    opacity: 0.72,
  },
  orbCenterGlow: {
    position: 'absolute',
    top: '34%',
    right: -130,
    width: 240,
    height: 240,
    borderRadius: 120,
    opacity: 0.4,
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
    left: 16,
    right: 16,
    height: 1,
    opacity: 0.75,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  divider: {
    height: 1,
    width: '100%',
  },
});
