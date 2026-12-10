import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { COLORS } from '../theme/colors';

const APP_ICON_SOURCE = require('../../assets/icon.png');

export function AirBeatsLogo({ size = 40, elevated = false }) {
  const radius = Math.round(size * 0.25);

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
  },
  elevated: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.45,
    shadowRadius: 24,
    elevation: 12,
  },
});
