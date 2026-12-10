import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { MiniPlayer } from '../components/MiniPlayer';
import { NowPlayingModal } from '../components/NowPlayingModal';
import { AuthorProfileScreen } from '../screens/listener/AuthorProfileScreen';
import { DownloadsScreen } from '../screens/listener/DownloadsScreen';
import { FavoritesScreen } from '../screens/listener/FavoritesScreen';
import { GenrePlaylistScreen } from '../screens/listener/GenrePlaylistScreen';
import { HomeScreen } from '../screens/listener/HomeScreen';
import { LibraryScreen } from '../screens/listener/LibraryScreen';
import { PlaylistDetailScreen } from '../screens/listener/PlaylistDetailScreen';
import { ProfileScreen } from '../screens/listener/ProfileScreen';
import { SearchScreen } from '../screens/listener/SearchScreen';
import { SyncScreen } from '../screens/listener/SyncScreen';
import { useGroupSync } from '../context/GroupSyncContext';
import { COLORS, LIVING_SHADOWS, MONO_FONT } from '../theme/colors';

const Tab = createBottomTabNavigator();
const HomeStack = createNativeStackNavigator();
const SearchStack = createNativeStackNavigator();
const LibraryStack = createNativeStackNavigator();

const stackHeaderOptions = {
  headerStyle: { backgroundColor: COLORS.bg },
  headerTintColor: COLORS.text,
  headerTitleStyle: { fontWeight: '800', fontSize: 16 },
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
        name="GenrePlaylist"
        component={GenrePlaylistScreen}
        options={({ route }) => ({
          title: route?.params?.genre?.title || 'Genre Mix',
        })}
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

function LibraryNavigator() {
  return (
    <LibraryStack.Navigator screenOptions={stackHeaderOptions}>
      <LibraryStack.Screen
        name="PlaylistsHome"
        component={LibraryScreen}
        options={{ headerShown: false }}
      />
      <LibraryStack.Screen
        name="GenrePlaylist"
        component={GenrePlaylistScreen}
        options={({ route }) => ({
          title: route?.params?.genre?.title || 'Genre Mix',
        })}
      />
      <LibraryStack.Screen
        name="PlaylistDetail"
        component={PlaylistDetailScreen}
        options={{ title: 'Playlist' }}
      />
      <LibraryStack.Screen
        name="Downloads"
        component={DownloadsScreen}
        options={{ title: 'Offline Downloads' }}
      />
      <LibraryStack.Screen
        name="Favorites"
        component={FavoritesScreen}
        options={{ title: 'Favorite Songs' }}
      />
    </LibraryStack.Navigator>
  );
}

const TAB_CONFIG = {
  Home: { icons: ['grid', 'grid-outline'], label: 'DECK' },
  Search: { icons: ['search', 'search-outline'], label: 'FIND' },
  Sync: { icons: ['radio', 'radio-outline'], label: 'SYNC' },
  Library: { icons: ['albums', 'albums-outline'], label: 'VAULT' },
  Settings: { icons: ['options', 'options-outline'], label: 'SYS' },
};

function MonolithConsoleDock({ state, navigation }) {
  const insets = useSafeAreaInsets();
  const { isHosting, isClientConnected } = useGroupSync();
  const syncLive = isHosting || isClientConnected;

  return (
    <View
      style={[
        styles.dockWrap,
        { paddingBottom: Math.max(insets.bottom, 8) },
      ]}
    >
      <View style={styles.dockRail}>
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const cfg = TAB_CONFIG[route.name] || { icons: ['ellipse', 'ellipse-outline'], label: route.name.toUpperCase() };
          const [activeIcon, idleIcon] = cfg.icons;
          const isSync = route.name === 'Sync';
          const accentColor = isSync ? COLORS.syncAccent : COLORS.primary;
          const iconColor = focused ? accentColor : COLORS.textSubtle;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={focused ? { selected: true } : {}}
              onPress={onPress}
              style={[styles.dockSlot, focused && styles.dockSlotActive]}
            >
              <View
                style={[
                  styles.topLedBar,
                  { backgroundColor: focused ? accentColor : 'transparent' },
                ]}
              />
              <View style={styles.iconWrap}>
                <Ionicons
                  name={focused ? activeIcon : idleIcon}
                  size={19}
                  color={iconColor}
                />
                {isSync && syncLive && !focused && (
                  <View style={styles.liveLedSquare} />
                )}
              </View>
              <Text
                style={[
                  styles.dockLabel,
                  { color: focused ? (isSync ? COLORS.syncAccent : COLORS.text) : COLORS.textSubtle },
                ]}
                numberOfLines={1}
              >
                {cfg.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function ListenerTabs() {
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <Tab.Navigator
        tabBar={(props) => <MonolithConsoleDock {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: COLORS.bg },
        }}
      >
        <Tab.Screen name="Home" component={HomeNavigator} />
        <Tab.Screen name="Search" component={SearchNavigator} />
        <Tab.Screen name="Sync" component={SyncScreen} />
        <Tab.Screen name="Library" component={LibraryNavigator} />
        <Tab.Screen name="Settings" component={ProfileScreen} />
      </Tab.Navigator>
      <MiniPlayer />
      <NowPlayingModal />
    </View>
  );
}

const styles = StyleSheet.create({
  dockWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.floatingIslandBg,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    zIndex: 40,
    ...LIVING_SHADOWS.island,
  },
  dockRail: {
    flexDirection: 'row',
    height: 58,
  },
  dockSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderRightWidth: 1,
    borderRightColor: COLORS.borderSubtle,
  },
  dockSlotActive: {
    backgroundColor: COLORS.surface,
  },
  topLedBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2.5,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveLedSquare: {
    position: 'absolute',
    top: -1,
    right: -6,
    width: 6,
    height: 6,
    backgroundColor: COLORS.syncAccent,
  },
  dockLabel: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
});
