import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

const APP_ICON_SOURCE = require('../../assets/icon.png');

export function AirBeatsLogo({ size = 40 }) {
  const radius = Math.round(size * 0.24);

  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: radius,
        },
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
    backgroundColor: '#121620',
  },
});
