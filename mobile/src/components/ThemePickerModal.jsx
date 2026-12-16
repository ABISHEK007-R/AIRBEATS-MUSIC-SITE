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
    paddingHorizontal: 18,
    paddingBottom: 20,
    maxHeight: '72%',
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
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
  title: { fontSize: 19, fontWeight: '800' },
  sub: { fontSize: 12.5, marginTop: 3 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { gap: 9, paddingBottom: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: RADII.tile,
    borderWidth: 1,
  },
  swatch: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  name: { fontSize: 15, fontWeight: '700' },
  tagline: { fontSize: 12, marginTop: 1 },
});
