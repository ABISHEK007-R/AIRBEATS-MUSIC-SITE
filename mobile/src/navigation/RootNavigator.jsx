import React, { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { WelcomeScreen } from '../screens/WelcomeScreen';
import { ListenerTabs } from './ListenerTabs';
import { AdminTabs } from './AdminTabs';

export function RootNavigator() {
  const { isHydrating, isAdmin, adminPreviewListenerMode } = useAuth();
  const { colors } = useTheme();
  const [hasEntered, setHasEntered] = useState(false);

  const navTheme = {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      background: colors.bg,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      primary: colors.primary,
    },
  };

  if (isHydrating) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.bg,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!hasEntered && !isAdmin) {
    return <WelcomeScreen onEnter={() => setHasEntered(true)} />;
  }

  return (
    <NavigationContainer theme={navTheme}>
      {isAdmin && !adminPreviewListenerMode ? <AdminTabs /> : <ListenerTabs />}
    </NavigationContainer>
  );
}
