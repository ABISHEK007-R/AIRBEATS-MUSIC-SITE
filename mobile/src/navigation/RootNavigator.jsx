import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Linking from 'expo-linking';
import { useAuth } from '../context/AuthContext';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { ForgotPasswordScreen } from '../screens/auth/ForgotPasswordScreen';
import { ResetPasswordScreen } from '../screens/auth/ResetPasswordScreen';
import { ListenerTabs } from './ListenerTabs';
import { AdminTabs } from './AdminTabs';
import { COLORS } from '../theme/colors';

const AuthStack = createNativeStackNavigator();

const linking = {
  prefixes: [Linking.createURL('/'), 'airbeats://'],
  config: {
    screens: {
      ResetPassword: 'reset-password',
    },
  },
};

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
  const { isHydrating, isAuthenticated, isAdmin, adminPreviewListenerMode } = useAuth();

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

  return (
    <NavigationContainer theme={AirBeatsNavTheme} linking={linking}>
      {!isAuthenticated ? (
        <AuthStack.Navigator screenOptions={{ headerShown: false }}>
          <AuthStack.Screen name="Login" component={LoginScreen} />
          <AuthStack.Screen name="Register" component={RegisterScreen} />
          <AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
          <AuthStack.Screen name="ResetPassword" component={ResetPasswordScreen} />
        </AuthStack.Navigator>
      ) : isAdmin && !adminPreviewListenerMode ? (
        <AdminTabs />
      ) : (
        <ListenerTabs />
      )}
    </NavigationContainer>
  );
}
