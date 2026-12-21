import React from 'react';
import { CommonActions } from '@react-navigation/native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { MiniPlayer } from '../components/MiniPlayer';
import { NowPlayingModal } from '../components/NowPlayingModal';
import { useGroupSync } from '../context/GroupSyncContext';
import { useTheme } from '../context/ThemeContext';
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
import { GLASS_SHADOWS, MONO_FONT, RADII } from '../theme/colors';

const Tab = createBottomTabNavigator();
const HomeStack = createNativeStackNavigator();
const SearchStack = createNativeStackNavigator();
const LibraryStack = createNativeStackNavigator();

function useStackHeaderOptions() {
  const { colors } = useTheme();
  return {
    headerStyle: { backgroundColor: colors.bg },
    headerTintColor: colors.text,
    headerTitleStyle: { fontWeight: '700', fontSize: 17 },
    headerShadowVisible: false,
  };
}

function HomeNavigator() {
  const screenOptions = useStackHeaderOptions();
  return (
    <HomeStack.Navigator screenOptions={screenOptions}>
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
  const screenOptions = useStackHeaderOptions();
  return (
    <SearchStack.Navigator screenOptions={screenOptions}>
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
      <SearchStack.Screen
        name="GenrePlaylist"
        component={GenrePlaylistScreen}
        options={({ route }) => ({
          title: route?.params?.genre?.title || 'Genre Mix',
        })}
      />
      <SearchStack.Screen
        name="PlaylistDetail"
        component={PlaylistDetailScreen}
        options={{ title: 'Playlist' }}
      />
    </SearchStack.Navigator>
  );
}

function LibraryNavigator() {
  const screenOptions = useStackHeaderOptions();
  return (
    <LibraryStack.Navigator screenOptions={screenOptions}>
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
        options={{ title: 'Downloads' }}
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
  Home: { icons: ['home', 'home-outline'], label: 'Home', rootScreen: 'HomeFeed' },
  Search: { icons: ['search', 'search-outline'], label: 'Search', rootScreen: 'SearchMain' },
  Sync: { icons: ['radio', 'radio-outline'], label: 'Sync' },
  Library: { icons: ['albums', 'albums-outline'], label: 'Vault', rootScreen: 'PlaylistsHome' },
  Settings: { icons: ['settings', 'settings-outline'], label: 'Settings' },
};

function makeResetChildStackListener(rootScreenName) {
  return ({ navigation, route }) => ({
    blur: () => {
      const childState = route?.state;
      if (childState && childState.index > 0 && childState.key) {
        navigation.dispatch({
          ...CommonActions.reset({
            index: 0,
            routes: [{ name: rootScreenName }],
          }),
          target: childState.key,
        });
      }
    },
  });
}

function ArchitecturalConsoleRail({ state, navigation }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { isHosting, isClientConnected } = useGroupSync();
  const syncLive = isHosting || isClientConnected;

  return (
    <View
      style={[
        styles.dockWrap,
        {
          paddingBottom: Math.max(insets.bottom, 6),
          backgroundColor: colors.bg,
          borderTopColor: colors.glassBorder,
        },
      ]}
    >
      <View style={styles.dockRow}>
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const cfg = TAB_CONFIG[route.name] || {
            icons: ['ellipse', 'ellipse-outline'],
            label: route.name,
          };
          const [activeIcon, idleIcon] = cfg.icons;
          const isSync = route.name === 'Sync';
          const activeColor = isSync ? colors.syncAccent : colors.primaryGlow;
          const iconColor = focused ? activeColor : colors.textSubtle;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (event.defaultPrevented) return;

            if (cfg.rootScreen) {
              navigation.navigate(route.name, {
                screen: cfg.rootScreen,
                params: { tabFocusNonce: Date.now() },
              });
            } else if (!focused) {
              navigation.navigate(route.name);
            }
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={focused ? { selected: true } : {}}
              onPress={onPress}
              style={[
                styles.tabSlot,
                index > 0 && { borderLeftWidth: 1, borderLeftColor: colors.glassBorderSubtle },
                focused && {
                  backgroundColor: isSync ? colors.syncMuted : colors.glassFill,
                },
              ]}
            >
              {focused && (
                <View style={[styles.topActiveBar, { backgroundColor: activeColor }]} />
              )}
              <View style={styles.iconWrap}>
                <Ionicons
                  name={focused ? activeIcon : idleIcon}
                  size={18}
                  color={iconColor}
                />
                {isSync && syncLive && !focused && (
                  <View style={[styles.liveLed, { backgroundColor: colors.syncAccent }]} />
                )}
              </View>
              <Text
                style={[
                  styles.tabLabel,
                  { color: focused ? (isSync ? colors.syncAccent : colors.text) : colors.textSubtle },
                ]}
                numberOfLines={1}
              >
                {cfg.label.toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function ListenerTabs() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Tab.Navigator
        tabBar={(props) => <ArchitecturalConsoleRail {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: colors.bg },
        }}
      >
        <Tab.Screen
          name="Home"
          component={HomeNavigator}
          listeners={makeResetChildStackListener('HomeFeed')}
        />
        <Tab.Screen
          name="Search"
          component={SearchNavigator}
          listeners={makeResetChildStackListener('SearchMain')}
        />
        <Tab.Screen name="Sync" component={SyncScreen} />
        <Tab.Screen
          name="Library"
          component={LibraryNavigator}
          listeners={makeResetChildStackListener('PlaylistsHome')}
        />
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
    borderTopWidth: 1,
    zIndex: 50,
    elevation: 18,
    ...GLASS_SHADOWS.dock,
  },
  dockRow: {
    flexDirection: 'row',
    height: 56,
  },
  tabSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    position: 'relative',
  },
  topActiveBar: {
    position: 'absolute',
    top: 0,
    left: 10,
    right: 10,
    height: 2.5,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveLed: {
    position: 'absolute',
    top: -1,
    right: -6,
    width: 6,
    height: 6,
    borderRadius: RADII.xs,
  },
  tabLabel: {
    fontFamily: MONO_FONT,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
});
