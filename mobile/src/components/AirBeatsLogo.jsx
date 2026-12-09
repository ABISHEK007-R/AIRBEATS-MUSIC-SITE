import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { COLORS } from '../theme/colors';

const ICON_SOURCE = require('../../assets/icon.png');

/**
 * Custom AirBeats emblem rendered using the generated ColorOS Life Flow artwork
 * framed inside a luminous glass ring.
 */
export function AirBeatsLogo({ size = 108 }) {
  const inner = Math.round(size * 0.88);

  return (
    <View style={[styles.outerGlow, { width: size, height: size, borderRadius: size / 2 }]}>
      <Image
        source={ICON_SOURCE}
        style={{ width: inner, height: inner, borderRadius: inner / 2 }}
        resizeMode="cover"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  outerGlow: {
    backgroundColor: 'rgba(16, 217, 138, 0.12)',
    borderWidth: 1.5,
    borderColor: 'rgba(34, 211, 238, 0.36)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 12,
  },
});
