import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS } from '../theme/colors';

/**
 * Custom geometric AirBeats emblem inspired by ColorOS 17 luminous glass rings
 * and dynamic equalizer bars.
 */
export function AirBeatsLogo({ size = 108 }) {
  const outer = size;
  const middle = Math.round(size * 0.78);
  const inner = Math.round(size * 0.56);
  const barWidth = Math.max(4, Math.round(size * 0.055));

  return (
    <View style={[styles.wrap, { width: outer, height: outer, borderRadius: outer / 2 }]}>
      <View
        style={[
          styles.middleRing,
          { width: middle, height: middle, borderRadius: middle / 2 },
        ]}
      >
        <View
          style={[
            styles.innerCore,
            { width: inner, height: inner, borderRadius: inner / 2 },
          ]}
        >
          <View style={styles.barsRow}>
            <View style={[styles.bar, { width: barWidth, height: inner * 0.28, backgroundColor: COLORS.cyanAccent }]} />
            <View style={[styles.bar, { width: barWidth, height: inner * 0.52, backgroundColor: COLORS.primary }]} />
            <View style={[styles.bar, { width: barWidth, height: inner * 0.68, backgroundColor: '#FFFFFF' }]} />
            <View style={[styles.bar, { width: barWidth, height: inner * 0.44, backgroundColor: COLORS.primary }]} />
            <View style={[styles.bar, { width: barWidth, height: inner * 0.24, backgroundColor: COLORS.cyanAccent }]} />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: 'rgba(16, 217, 138, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(16, 217, 138, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 24,
    elevation: 10,
  },
  middleRing: {
    backgroundColor: 'rgba(34, 211, 238, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(34, 211, 238, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerCore: {
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bar: {
    borderRadius: 999,
  },
});
