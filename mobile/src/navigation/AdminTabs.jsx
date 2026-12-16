import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { AdminDashboardScreen } from '../screens/admin/AdminDashboardScreen';
import { AdminUsersScreen } from '../screens/admin/AdminUsersScreen';
import { AdminTracksScreen } from '../screens/admin/AdminTracksScreen';
import { COLORS } from '../theme/colors';

const Tab = createBottomTabNavigator();

export function AdminTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: COLORS.glassFillDock,
          borderTopColor: COLORS.glassBorder,
        },
        tabBarActiveTintColor: COLORS.adminAccent,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarIcon: ({ color, size }) => {
          const icons = {
            Metrics: 'stats-chart',
            Users: 'people',
            Catalog: 'cloud-upload',
          };
          return <Ionicons name={icons[route.name] || 'shield'} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Metrics" component={AdminDashboardScreen} />
      <Tab.Screen name="Users" component={AdminUsersScreen} />
      <Tab.Screen name="Catalog" component={AdminTracksScreen} />
    </Tab.Navigator>
  );
}
