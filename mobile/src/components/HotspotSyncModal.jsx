import React from 'react';
import { Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SyncSessionWorkspace } from './SyncSessionWorkspace';
import { COLORS } from '../theme/colors';

export function HotspotSyncModal({ visible, onClose }) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView
        style={{ flex: 1, backgroundColor: COLORS.bg }}
        edges={['top', 'bottom', 'left', 'right']}
      >
        <SyncSessionWorkspace isActiveScreen={visible} onClose={onClose} />
      </SafeAreaView>
    </Modal>
  );
}
