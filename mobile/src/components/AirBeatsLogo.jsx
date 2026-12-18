import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { COLORS, MONO_FONT } from '../theme/colors';

const APP_ICON_SOURCE = require('../../assets/icon.png');

export function AirBeatsLogo({ size = 40, elevated = false, showWordmark = false }) {
  const radius = Math.round(size * 0.24);

  return (
    <View style={styles.row}>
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
      {showWordmark && (
        <View style={styles.wordmarkWrap}>
          <Text style={styles.wordmarkTitle}>AirBeats</Text>
          <Text style={styles.wordmarkSub}>AUDIO ENGINE</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wrap: {
    overflow: 'hidden',
    backgroundColor: '#090E14',
    borderWidth: 1,
    borderColor: 'rgba(46, 230, 168, 0.26)',
  },
  wordmarkWrap: {
    justifyContent: 'center',
  },
  wordmarkTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  wordmarkSub: {
    fontFamily: MONO_FONT,
    color: COLORS.primaryGlow,
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  elevated: {
    shadowColor: '#2EE6A8',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 10,
  },
});
