import React, { useState } from 'react';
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
import { useLocation } from '../context/LocationContext';
import { COUNTRIES_AND_STATES } from '../services/locationStore';
import { COLORS, RADII } from '../theme/colors';

export function LocationPickerModal() {
  const { location, pickerVisible, setPickerVisible, selectLocation } = useLocation();
  const [draftCountryCode, setDraftCountryCode] = useState(location.countryCode);

  const selectedCountry =
    COUNTRIES_AND_STATES.find((c) => c.countryCode === draftCountryCode) ||
    COUNTRIES_AND_STATES[0];

  const handleOpenCountry = (countryCode) => {
    setDraftCountryCode(countryCode);
  };

  const handlePickState = (countryObj, stateObj) => {
    selectLocation({
      countryCode: countryObj.countryCode,
      countryName: countryObj.countryName,
      state: stateObj.name,
      musicTag: stateObj.musicTag,
    });
  };

  return (
    <Modal
      visible={pickerVisible}
      transparent
      animationType="slide"
      onShow={() => setDraftCountryCode(location.countryCode)}
    >
      <View style={styles.overlay}>
        <SafeAreaView style={styles.sheet} edges={['bottom', 'left', 'right']}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <Ionicons name="location" size={20} color={COLORS.primary} />
              <Text style={styles.title}>Choose Country & State</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={() => setPickerVisible(false)}>
              <Ionicons name="close" size={20} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>
          <Text style={styles.subtitle}>
            Select any country below to browse its states and update your Top 10 songs.
          </Text>

          <Text style={styles.sectionLabel}>COUNTRY</Text>
          <View style={styles.countryGrid}>
            {COUNTRIES_AND_STATES.map((c) => {
              const active = c.countryCode === selectedCountry.countryCode;
              return (
                <TouchableOpacity
                  key={c.countryCode}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => handleOpenCountry(c.countryCode)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {c.countryName}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.sectionLabel}>
            STATE / REGION IN {selectedCountry.countryName.toUpperCase()}
          </Text>
          <ScrollView style={styles.statesScroll} contentContainerStyle={styles.statesGrid}>
            {selectedCountry.states.map((st) => {
              const isCurrent =
                location.countryCode === selectedCountry.countryCode &&
                location.state === st.name;
              return (
                <TouchableOpacity
                  key={st.name}
                  style={[styles.stateCard, isCurrent && styles.stateCardActive]}
                  onPress={() => handlePickState(selectedCountry, st)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.stateName, isCurrent && { color: COLORS.primary }]}>
                      {st.name}
                    </Text>
                    <Text style={styles.stateFlavor}>{st.musicTag}</Text>
                  </View>
                  {isCurrent ? (
                    <Ionicons name="checkmark-circle" size={22} color={COLORS.primary} />
                  ) : (
                    <Ionicons name="chevron-forward" size={18} color={COLORS.textSubtle} />
                  )}
                </TouchableOpacity>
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
    backgroundColor: 'rgba(4, 7, 13, 0.78)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '88%',
    backgroundColor: COLORS.bgDeep,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  handle: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: { color: COLORS.text, fontSize: 19, fontWeight: '800' },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 12.5,
    marginTop: 6,
    marginBottom: 12,
  },
  sectionLabel: {
    color: COLORS.textSubtle,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 4,
    marginBottom: 8,
  },
  countryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
    flexShrink: 0,
  },
  chip: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  chipActive: {
    backgroundColor: COLORS.primaryMuted,
    borderColor: COLORS.borderActive,
  },
  chipText: { color: COLORS.textMuted, fontSize: 12.5, fontWeight: '600' },
  chipTextActive: { color: COLORS.primary },
  statesScroll: {
    flexGrow: 0,
    maxHeight: 280,
  },
  statesGrid: {
    gap: 8,
    paddingBottom: 16,
  },
  stateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderSubtle,
    borderWidth: 1,
    borderRadius: RADII.tile,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  stateCardActive: {
    borderColor: COLORS.borderActive,
    backgroundColor: COLORS.primaryMuted,
  },
  stateName: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  stateFlavor: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
});
