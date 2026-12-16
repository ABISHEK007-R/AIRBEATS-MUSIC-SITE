import React from 'react';
import { Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SyncSessionWorkspace } from './SyncSessionWorkspace';
import { useTheme } from '../context/ThemeContext';

export function HotspotSyncModal({ visible, onClose }) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView
        style={{ flex: 1, backgroundColor: colors.bg }}
        edges={['top', 'bottom', 'left', 'right']}
      >
        <SyncSessionWorkspace isActiveScreen={visible} onClose={onClose} />
      </SafeAreaView>
    </Modal>
  );
}
