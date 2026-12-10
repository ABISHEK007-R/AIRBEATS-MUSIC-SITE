import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { COLORS } from '../theme/colors';

const APP_ICON_SOURCE = require('../../assets/icon.png');

export function AirBeatsLogo({ size = 40, elevated = false }) {
  const radius = Math.round(size * 0.26);

  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: radius,
        },
        elevated && styles.elevated,
      ]}
    >
      <Image
        source={APP_ICON_SOURCE}
        style={{
          width: size,
          height: size,
          borderRadius: radius,
        }}
        resizeMode="cover"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  elevated: {
    borderColor: 'rgba(255, 90, 54, 0.42)',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.32,
    shadowRadius: 18,
    elevation: 10,
  },
});
