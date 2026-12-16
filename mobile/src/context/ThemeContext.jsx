import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as FileSystem from 'expo-file-system';
import { useLocation } from './LocationContext';
import { RADII } from '../theme/colors';
import { resolveAdaptivePaletteId, themeRegistry } from '../theme/themePresets';

const THEME_FILE = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}airbeats_theme_pref.json`
  : null;

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const { location } = useLocation();
  const [selectedThemeId, setSelectedThemeId] = useState('adaptive');
  const [pickerVisible, setPickerVisible] = useState(false);

  useEffect(() => {
    if (!THEME_FILE) return;
    FileSystem.getInfoAsync(THEME_FILE)
      .then((info) => (info.exists ? FileSystem.readAsStringAsync(THEME_FILE) : null))
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed?.themeId && themeRegistry.get(parsed.themeId)) {
          setSelectedThemeId(parsed.themeId);
        }
      })
      .catch(() => {});
  }, []);

  const selectTheme = useCallback(async (themeId) => {
    const preset = themeRegistry.get(themeId);
    if (!preset) return;
    setSelectedThemeId(preset.id);
    if (THEME_FILE) {
      FileSystem.writeAsStringAsync(THEME_FILE, JSON.stringify({ themeId: preset.id })).catch(() => {});
    }
  }, []);

  const effectivePreset = useMemo(() => {
    if (selectedThemeId === 'adaptive') {
      const adaptedId = resolveAdaptivePaletteId(location);
      const base = themeRegistry.get(adaptedId);
      return {
        ...base,
        id: 'adaptive',
        name: `Adaptive (${base.name})`,
      };
    }
    return themeRegistry.get(selectedThemeId);
  }, [selectedThemeId, location]);

  const allThemes = useMemo(() => themeRegistry.getAll(), []);

  const value = useMemo(
    () => ({
      selectedThemeId,
      activePreset: effectivePreset,
      colors: effectivePreset.colors,
      radii: RADII,
      themes: allThemes,
      selectTheme,
      pickerVisible,
      setPickerVisible,
    }),
    [selectedThemeId, effectivePreset, allThemes, selectTheme, pickerVisible]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    const fallback = themeRegistry.get('terracotta');
    return {
      selectedThemeId: fallback.id,
      activePreset: fallback,
      colors: fallback.colors,
      radii: RADII,
      themes: themeRegistry.getAll(),
      selectTheme: async () => {},
      pickerVisible: false,
      setPickerVisible: () => {},
    };
  }
  return ctx;
}
