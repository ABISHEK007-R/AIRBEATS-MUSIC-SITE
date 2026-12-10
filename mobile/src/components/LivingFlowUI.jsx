import React, { useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { LIVING_SHADOWS, RADII } from '../theme/colors';

/**
 * Clean, responsive tactile pressable wrapper with smooth scale feel.
 */
export function FluidPressable({
  children,
  onPress,
  onLongPress,
  disabled = false,
  scaleTo = 0.975,
  style,
  hitSlop,
  accessibilityLabel,
}) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    if (disabled) return;
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: scaleTo,
        tension: 360,
        friction: 24,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0.9,
        duration: 90,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handlePressOut = () => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 300,
        friction: 20,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 130,
        useNativeDriver: true,
      }),
    ]).start();
  };

  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      onLongPress={disabled ? undefined : onLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      hitSlop={hitSlop}
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View
        style={[
          style,
          {
            opacity: disabled ? 0.52 : opacityAnim,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

/**
 * Clean adaptive surface card with gentle border and subtle elevation.
 */
export function AcrylicCard({ children, style, elevated = false, accentColor = null }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: elevated ? colors.surfaceElevated : colors.surface,
          borderColor: accentColor || colors.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/**
 * Subtle top accent bar synced to the active adaptive theme (no noisy blobs).
 */
export function LivingAmbientBackdrop({ variant = 'blue' }) {
  const { colors } = useTheme();
  const barColor =
    variant === 'sync'
      ? colors.syncAccent
      : variant === 'rose'
        ? colors.favorite
        : colors.primary;

  return (
    <View pointerEvents="none" style={styles.topTintWrap}>
      <View style={[styles.topTintBar, { backgroundColor: barColor }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.card,
    borderWidth: 1,
    overflow: 'hidden',
    ...LIVING_SHADOWS.card,
  },
  topTintWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    opacity: 0.45,
    zIndex: 1,
  },
  topTintBar: {
    width: '100%',
    height: 2,
  },
});
