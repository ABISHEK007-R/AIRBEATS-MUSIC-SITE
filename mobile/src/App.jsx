import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './context/AuthContext';
import { DownloadProvider } from './context/DownloadContext';
import { GroupSyncProvider } from './context/GroupSyncContext';
import { LibraryProvider } from './context/LibraryContext';
import { LocationProvider } from './context/LocationContext';
import { PlayerProvider } from './context/PlayerContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { AddToPlaylistModal } from './components/AddToPlaylistModal';
import { LocationPickerModal } from './components/LocationPickerModal';
import { ThemePickerModal } from './components/ThemePickerModal';
import { RootNavigator } from './navigation/RootNavigator';

function AppShell() {
  const { colors } = useTheme();
  return (
    <>
      <StatusBar style="light" backgroundColor={colors.bg} translucent={false} />
      <RootNavigator />
      <LocationPickerModal />
      <AddToPlaylistModal />
      <ThemePickerModal />
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <LocationProvider>
          <ThemeProvider>
            <DownloadProvider>
              <LibraryProvider>
                <GroupSyncProvider>
                  <PlayerProvider>
                    <AppShell />
                  </PlayerProvider>
                </GroupSyncProvider>
              </LibraryProvider>
            </DownloadProvider>
          </ThemeProvider>
        </LocationProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
