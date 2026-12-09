import React from 'react';
import { View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { MiniPlayer } from '../components/MiniPlayer';
import { NowPlayingModal } from '../components/NowPlayingModal';
import { AuthorProfileScreen } from '../screens/listener/AuthorProfileScreen';
import { FavoritesScreen } from '../screens/listener/FavoritesScreen';
import { HomeScreen } from '../screens/listener/HomeScreen';
import { LibraryScreen } from '../screens/listener/LibraryScreen';
import { PlaylistDetailScreen } from '../screens/listener/PlaylistDetailScreen';
import { ProfileScreen } from '../screens/listener/ProfileScreen';
import { SearchScreen } from '../screens/listener/SearchScreen';
import { COLORS } from '../theme/colors';

const Tab = createBottomTabNavigator();
const HomeStack = createNativeStackNavigator();
const SearchStack = createNativeStackNavigator();
const PlaylistsStack = createNativeStackNavigator();

function HomeNavigator() {
  return (
    <HomeStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.bg },
        headerTintColor: COLORS.text,
        headerShadowVisible: false,
      }}
    >
      <HomeStack.Screen
        name="HomeFeed"
        component={HomeScreen}
        options={{ headerShown: false }}
      />
      <HomeStack.Screen
        name="AuthorProfile"
        component={AuthorProfileScreen}
        options={({ route }) => ({
          title: route?.params?.author?.name || 'Author',
        })}
      />
    </HomeStack.Navigator>
  );
}

function SearchNavigator() {
  return (
    <SearchStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.bg },
        headerTintColor: COLORS.text,
        headerShadowVisible: false,
      }}
    >
      <SearchStack.Screen
        name="SearchMain"
        component={SearchScreen}
        options={{ headerShown: false }}
      />
      <SearchStack.Screen
        name="AuthorProfile"
        component={AuthorProfileScreen}
        options={({ route }) => ({
          title: route?.params?.author?.name || 'Author',
        })}
      />
    </SearchStack.Navigator>
  );
}

function PlaylistsNavigator() {
  return (
    <PlaylistsStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.bg },
        headerTintColor: COLORS.text,
        headerShadowVisible: false,
      }}
    >
      <PlaylistsStack.Screen
        name="PlaylistsHome"
        component={LibraryScreen}
        options={{ headerShown: false }}
      />
      <PlaylistsStack.Screen
        name="PlaylistDetail"
        component={PlaylistDetailScreen}
        options={{ title: 'Playlist' }}
      />
    </PlaylistsStack.Navigator>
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
              backgroundColor: COLORS.bgDeep,
              borderTopWidth: 1,
              borderTopColor: COLORS.borderSubtle,
              height: 60,
              paddingBottom: 7,
              paddingTop: 6,
            },
            tabBarLabelStyle: {
              fontSize: 10.5,
              fontWeight: '600',
            },
            tabBarActiveTintColor: COLORS.primary,
            tabBarInactiveTintColor: COLORS.textSubtle,
            tabBarIcon: ({ color, size }) => {
              const icons = {
                Home: 'home',
                Search: 'search',
                Favorites: 'heart',
                Playlists: 'albums',
                Settings: 'settings-outline',
              };
              return <Ionicons name={icons[route.name] || 'ellipse'} size={size - 2} color={color} />;
            },
          })}
        >
          <Tab.Screen name="Home" component={HomeNavigator} />
          <Tab.Screen name="Search" component={SearchNavigator} />
          <Tab.Screen name="Favorites" component={FavoritesScreen} />
          <Tab.Screen name="Playlists" component={PlaylistsNavigator} />
          <Tab.Screen name="Settings" component={ProfileScreen} />
        </Tab.Navigator>
      </View>

      <MiniPlayer />
      <NowPlayingModal />
    </View>
  );
}
