import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { SyncSessionWorkspace } from '../../components/SyncSessionWorkspace';
import { COLORS } from '../../theme/colors';

export function SyncScreen() {
  const isFocused = useIsFocused();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: COLORS.bg }} edges={['top', 'left', 'right']}>
      <SyncSessionWorkspace isActiveScreen={isFocused} />
    </SafeAreaView>
  );
}
