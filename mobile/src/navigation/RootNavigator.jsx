import React, { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { WelcomeScreen } from '../screens/WelcomeScreen';
import { ListenerTabs } from './ListenerTabs';
import { AdminTabs } from './AdminTabs';
import { COLORS } from '../theme/colors';

const AirBeatsNavTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: COLORS.bg,
    card: COLORS.surface,
    text: COLORS.text,
    border: COLORS.border,
    primary: COLORS.primary,
  },
};

export function RootNavigator() {
  const { isHydrating, isAdmin, adminPreviewListenerMode } = useAuth();
  const [hasEntered, setHasEntered] = useState(false);

  if (isHydrating) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: COLORS.bg,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!hasEntered && !isAdmin) {
    return <WelcomeScreen onEnter={() => setHasEntered(true)} />;
  }

  return (
    <NavigationContainer theme={AirBeatsNavTheme}>
      {isAdmin && !adminPreviewListenerMode ? <AdminTabs /> : <ListenerTabs />}
    </NavigationContainer>
  );
}
