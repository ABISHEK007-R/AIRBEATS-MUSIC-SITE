import React, { useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { COLORS, LIVING_SHADOWS, RADII } from '../theme/colors';

/**
 * Pure GPU-transformed Fluid Fusion pressable wrapper.
 * Delivers smooth tactile spring scale & subtle luminous response without causing vertical layout shift.
 */
export function FluidPressable({
  children,
  onPress,
  onLongPress,
  disabled = false,
  scaleTo = 0.968,
  style,
  hitSlop,
  accessibilityLabel,
}) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    if (disabled) return;
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: scaleTo,
        tension: 340,
        friction: 22,
        useNativeDriver: true,
      }),
      Animated.timing(glowAnim, {
        toValue: 0.88,
        duration: 110,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handlePressOut = () => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 260,
        friction: 18,
        useNativeDriver: true,
      }),
      Animated.timing(glowAnim, {
        toValue: 1,
        duration: 160,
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
            opacity: disabled ? 0.55 : glowAnim,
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
 * Translucent ColorOS 17 Liquid Acrylic container with top specular glass sheen.
 */
export function AcrylicCard({ children, style, elevated = false, accentColor = null }) {
  return (
    <View
      style={[
        styles.acrylicCard,
        elevated && styles.acrylicCardElevated,
        accentColor ? { borderColor: accentColor } : null,
        style,
      ]}
    >
      <View pointerEvents="none" style={styles.specularEdge} />
      {children}
    </View>
  );
}

/**
 * Ambient luminous diffusion background (non-interactive, fixed absolute backdrop).
 */
export function LivingAmbientBackdrop({ variant = 'blue' }) {
  const primaryOrb =
    variant === 'sync'
      ? COLORS.auraCyan
      : variant === 'violet'
        ? COLORS.auraViolet
        : variant === 'rose'
          ? COLORS.auraRose
          : COLORS.auraBlue;
  const secondaryOrb = variant === 'sync' ? COLORS.auraBlue : COLORS.auraCyan;

  return (
    <View pointerEvents="none" style={styles.backdropWrap}>
      <View style={[styles.orbPrimary, { backgroundColor: primaryOrb }]} />
      <View style={[styles.orbSecondary, { backgroundColor: secondaryOrb }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  acrylicCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...LIVING_SHADOWS.card,
  },
  acrylicCardElevated: {
    backgroundColor: COLORS.surfaceElevated,
  },
  specularEdge: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1,
    backgroundColor: COLORS.acrylicSpecularTop,
  },
  backdropWrap: {
    position: 'absolute',
    top: -40,
    left: 0,
    right: 0,
    height: 300,
    overflow: 'hidden',
  },
  orbPrimary: {
    position: 'absolute',
    top: -70,
    left: -40,
    width: 260,
    height: 260,
    borderRadius: 130,
  },
  orbSecondary: {
    position: 'absolute',
    top: -40,
    right: -60,
    width: 220,
    height: 220,
    borderRadius: 110,
  },
});
