import React from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { GlassPressable } from './PureGlassUI';
import { useTheme } from '../context/ThemeContext';
import { RADII } from '../theme/colors';

export function ThemePickerModal() {
  const {
    colors,
    themes,
    selectedThemeId,
    selectTheme,
    pickerVisible,
    setPickerVisible,
  } = useTheme();

  return (
    <Modal visible={pickerVisible} transparent animationType="slide">
      <View style={styles.overlay}>
        <SafeAreaView
          style={[
            styles.sheet,
            {
              backgroundColor: colors.glassSheetBg,
              borderColor: colors.glassBorder,
            },
          ]}
          edges={['bottom', 'left', 'right']}
        >
          <View style={styles.handle} />
          <View style={styles.header}>
            <View>
              <Text style={[styles.title, { color: colors.text }]}>Choose Theme</Text>
              <Text style={[styles.sub, { color: colors.textMuted }]}>
                Pick a color mood or let Adaptive match your region.
              </Text>
            </View>
            <TouchableOpacity
              style={[
                styles.closeBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
              onPress={() => setPickerVisible(false)}
            >
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.list}>
            {themes.map((t) => {
              const active = t.id === selectedThemeId;
              return (
                <GlassPressable
                  key={t.id}
                  style={[
                    styles.row,
                    {
                      backgroundColor: active ? colors.glassFillElevated : colors.glassFill,
                      borderColor: active ? t.swatch : colors.glassBorder,
                    },
                  ]}
                  onPress={() => {
                    selectTheme(t.id);
                    setPickerVisible(false);
                  }}
                >
                  <View style={[styles.swatch, { backgroundColor: t.swatch }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.name, { color: colors.text }]}>{t.name}</Text>
                    <Text style={[styles.tagline, { color: colors.textMuted }]}>
                      {t.tagline}
                    </Text>
                  </View>
                  {active && (
                    <Ionicons name="checkmark-circle" size={20} color={t.swatch} />
                  )}
                </GlassPressable>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(4, 6, 10, 0.72)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingBottom: 20,
    maxHeight: '72%',
  },
  handle: {
    width: 34,
    height: 3,
    borderRadius: RADII.xs,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: { fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  sub: { fontSize: 12, marginTop: 3 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: RADII.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { gap: 10, paddingBottom: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 14,
    borderRadius: RADII.tile,
    borderWidth: 1,
  },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: RADII.xs,
  },
  name: { fontSize: 14.5, fontWeight: '700' },
  tagline: { fontSize: 11.5, marginTop: 1 },
});
