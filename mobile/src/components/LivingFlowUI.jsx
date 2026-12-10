import React, { useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { COLORS, LIVING_SHADOWS, RADII } from '../theme/colors';

/**
 * Tactile mechanical switch wrapper — instant hardware detent with zero vertical layout bounce.
 */
export function FluidPressable({
  children,
  onPress,
  onLongPress,
  disabled = false,
  scaleTo = 0.978,
  style,
  hitSlop,
  accessibilityLabel,
}) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const dimAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    if (disabled) return;
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: scaleTo,
        tension: 440,
        friction: 26,
        useNativeDriver: true,
      }),
      Animated.timing(dimAnim, {
        toValue: 0.86,
        duration: 75,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handlePressOut = () => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 340,
        friction: 22,
        useNativeDriver: true,
      }),
      Animated.timing(dimAnim, {
        toValue: 1,
        duration: 120,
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
            opacity: disabled ? 0.52 : dimAnim,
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
 * Monolith Studio Hardware Panel: sharp brushed graphite console module with precision 1px bezel.
 */
export function AcrylicCard({ children, style, elevated = false, accentColor = null }) {
  return (
    <View
      style={[
        styles.studioModule,
        elevated && styles.studioModuleElevated,
        accentColor ? { borderColor: accentColor } : null,
        style,
      ]}
    >
      <View
        pointerEvents="none"
        style={[
          styles.rackTrim,
          accentColor ? { backgroundColor: accentColor } : null,
        ]}
      />
      {children}
    </View>
  );
}

/**
 * Architectural studio rack calibration lines (replaces old frosted aura orbs).
 */
export function LivingAmbientBackdrop({ variant = 'blue' }) {
  const accentLine =
    variant === 'sync'
      ? COLORS.syncAccent
      : variant === 'rose'
        ? COLORS.favorite
        : COLORS.primary;

  return (
    <View pointerEvents="none" style={styles.rackBackdrop}>
      <View style={[styles.topSignalLine, { backgroundColor: accentLine }]} />
      <View style={styles.hairlineRule} />
    </View>
  );
}

const styles = StyleSheet.create({
  studioModule: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...LIVING_SHADOWS.card,
  },
  studioModuleElevated: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: '#313746',
  },
  rackTrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1.5,
    backgroundColor: COLORS.acrylicSpecularTop,
  },
  rackBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    zIndex: 1,
  },
  topSignalLine: {
    height: 2,
    width: '32%',
  },
  hairlineRule: {
    height: 1,
    backgroundColor: COLORS.borderSubtle,
  },
});
