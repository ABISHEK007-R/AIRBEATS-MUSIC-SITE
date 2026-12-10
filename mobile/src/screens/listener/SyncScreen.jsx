import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { SyncSessionWorkspace } from '../../components/SyncSessionWorkspace';
import { useTheme } from '../../context/ThemeContext';

export function SyncScreen() {
  const isFocused = useIsFocused();
  const { colors } = useTheme();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'left', 'right']}>
      <SyncSessionWorkspace isActiveScreen={isFocused} />
    </SafeAreaView>
  );
}
