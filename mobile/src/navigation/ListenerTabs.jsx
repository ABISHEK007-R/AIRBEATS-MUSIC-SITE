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

const stackHeaderOptions = {
  headerStyle: { backgroundColor: COLORS.bg },
  headerTintColor: COLORS.text,
  headerTitleStyle: { fontWeight: '800' },
  headerShadowVisible: false,
};

function HomeNavigator() {
  return (
    <HomeStack.Navigator screenOptions={stackHeaderOptions}>
      <HomeStack.Screen
        name="HomeFeed"
        component={HomeScreen}
        options={{ headerShown: false }}
      />
      <HomeStack.Screen
        name="AuthorProfile"
        component={AuthorProfileScreen}
        options={({ route }) => ({
          title: route?.params?.author?.name || 'Artist',
        })}
      />
    </HomeStack.Navigator>
  );
}

function SearchNavigator() {
  return (
    <SearchStack.Navigator screenOptions={stackHeaderOptions}>
      <SearchStack.Screen
        name="SearchMain"
        component={SearchScreen}
        options={{ headerShown: false }}
      />
      <SearchStack.Screen
        name="AuthorProfile"
        component={AuthorProfileScreen}
        options={({ route }) => ({
          title: route?.params?.author?.name || 'Artist',
        })}
      />
    </SearchStack.Navigator>
  );
}

function PlaylistsNavigator() {
  return (
    <PlaylistsStack.Navigator screenOptions={stackHeaderOptions}>
      <PlaylistsStack.Screen
        name="PlaylistsHome"
        component={LibraryScreen}
        options={{ headerShown: false }}
      />
      <PlaylistsStack.Screen
        name="PlaylistDetail"
        component={PlaylistDetailScreen}
        options={{ title: 'Collection' }}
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
              borderTopColor: COLORS.border,
              height: 62,
              paddingBottom: 8,
              paddingTop: 7,
            },
            tabBarLabelStyle: {
              fontSize: 10.5,
              fontWeight: '700',
              letterSpacing: 0.2,
            },
            tabBarActiveTintColor: COLORS.primary,
            tabBarInactiveTintColor: COLORS.textSubtle,
            tabBarIcon: ({ focused, color, size }) => {
              const icons = {
                Home: focused ? 'compass' : 'compass-outline',
                Search: focused ? 'search' : 'search-outline',
                Favorites: focused ? 'heart' : 'heart-outline',
                Playlists: focused ? 'albums' : 'albums-outline',
                Settings: focused ? 'options' : 'options-outline',
              };
              return <Ionicons name={icons[route.name] || 'ellipse'} size={size - 1} color={color} />;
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
