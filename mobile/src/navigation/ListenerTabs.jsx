import React from 'react';
import { View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { MiniPlayer } from '../components/MiniPlayer';
import { NowPlayingModal } from '../components/NowPlayingModal';
import { HomeScreen } from '../screens/listener/HomeScreen';
import { SearchScreen } from '../screens/listener/SearchScreen';
import { LibraryScreen } from '../screens/listener/LibraryScreen';
import { PlaylistDetailScreen } from '../screens/listener/PlaylistDetailScreen';
import { ProfileScreen } from '../screens/listener/ProfileScreen';
import { COLORS, RADII } from '../theme/colors';

const Tab = createBottomTabNavigator();
const LibraryStack = createNativeStackNavigator();

function LibraryNavigator() {
  return (
    <LibraryStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.bg },
        headerTintColor: COLORS.text,
      }}
    >
      <LibraryStack.Screen
        name="LibraryHome"
        component={LibraryScreen}
        options={{ headerShown: false }}
      />
      <LibraryStack.Screen
        name="PlaylistDetail"
        component={PlaylistDetailScreen}
        options={{ title: 'Playlist' }}
      />
    </LibraryStack.Navigator>
  );
}

export function ListenerTabs() {
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <View style={{ flex: 1 }}>
        <Tab.Navigator
          screenOptions={({ route }) => ({
            headerShown: false,
            tabBarStyle: {
              backgroundColor: COLORS.surface,
              borderTopWidth: 1,
              borderTopColor: COLORS.border,
              height: 64,
              paddingBottom: 8,
              paddingTop: 6,
              borderTopLeftRadius: RADII.floatingBar,
              borderTopRightRadius: RADII.floatingBar,
            },
            tabBarLabelStyle: {
              fontSize: 11,
              fontWeight: '700',
            },
            tabBarActiveTintColor: COLORS.primary,
            tabBarInactiveTintColor: COLORS.textMuted,
            tabBarIcon: ({ color, size }) => {
              const icons = {
                Home: 'home',
                Search: 'search',
                Library: 'library',
                Settings: 'settings-outline',
              };
              return <Ionicons name={icons[route.name] || 'ellipse'} size={size} color={color} />;
            },
          })}
        >
          <Tab.Screen name="Home" component={HomeScreen} />
          <Tab.Screen name="Search" component={SearchScreen} />
          <Tab.Screen name="Library" component={LibraryNavigator} />
          <Tab.Screen name="Settings" component={ProfileScreen} />
        </Tab.Navigator>
      </View>

      <MiniPlayer />
      <NowPlayingModal />
    </View>
  );
}
