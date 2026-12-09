import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './context/AuthContext';
import { LocationProvider } from './context/LocationContext';
import { PlayerProvider } from './context/PlayerContext';
import { LocationPickerModal } from './components/LocationPickerModal';
import { RootNavigator } from './navigation/RootNavigator';

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <LocationProvider>
          <PlayerProvider>
            <StatusBar style="light" />
            <RootNavigator />
            <LocationPickerModal />
          </PlayerProvider>
        </LocationProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
