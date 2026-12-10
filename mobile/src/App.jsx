import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './context/AuthContext';
import { DownloadProvider } from './context/DownloadContext';
import { GroupSyncProvider } from './context/GroupSyncContext';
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
          <DownloadProvider>
            <LibraryProvider>
              <GroupSyncProvider>
                <PlayerProvider>
                  <StatusBar style="light" backgroundColor={COLORS.bg} translucent={false} />
                  <RootNavigator />
                  <LocationPickerModal />
                  <AddToPlaylistModal />
                </PlayerProvider>
              </GroupSyncProvider>
            </LibraryProvider>
          </DownloadProvider>
        </LocationProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
