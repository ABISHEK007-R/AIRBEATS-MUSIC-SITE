import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './context/AuthContext';
import { BluetoothSyncProvider } from './context/BluetoothSyncContext';
import { LibraryProvider } from './context/LibraryContext';
import { LocationProvider } from './context/LocationContext';
import { PlayerProvider } from './context/PlayerContext';
import { AddToPlaylistModal } from './components/AddToPlaylistModal';
import { LocationPickerModal } from './components/LocationPickerModal';
import { RootNavigator } from './navigation/RootNavigator';
import { COLORS } from './theme/colors';

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <LocationProvider>
          <LibraryProvider>
            <BluetoothSyncProvider>
              <PlayerProvider>
                <StatusBar style="light" backgroundColor={COLORS.bg} translucent={false} />
                <RootNavigator />
                <LocationPickerModal />
                <AddToPlaylistModal />
              </PlayerProvider>
            </BluetoothSyncProvider>
          </LibraryProvider>
        </LocationProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
