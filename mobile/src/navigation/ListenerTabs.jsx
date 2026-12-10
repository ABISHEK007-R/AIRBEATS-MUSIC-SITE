import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { MiniPlayer } from '../components/MiniPlayer';
import { NowPlayingModal } from '../components/NowPlayingModal';
import { AuthorProfileScreen } from '../screens/listener/AuthorProfileScreen';
import { DownloadsScreen } from '../screens/listener/DownloadsScreen';
import { FavoritesScreen } from '../screens/listener/FavoritesScreen';
import { HomeScreen } from '../screens/listener/HomeScreen';
import { LibraryScreen } from '../screens/listener/LibraryScreen';
import { PlaylistDetailScreen } from '../screens/listener/PlaylistDetailScreen';
import { ProfileScreen } from '../screens/listener/ProfileScreen';
import { SearchScreen } from '../screens/listener/SearchScreen';
import { SyncScreen } from '../screens/listener/SyncScreen';
import { useGroupSync } from '../context/GroupSyncContext';
import { COLORS, LIVING_SHADOWS, RADII } from '../theme/colors';

const Tab = createBottomTabNavigator();
const HomeStack = createNativeStackNavigator();
const SearchStack = createNativeStackNavigator();
const LibraryStack = createNativeStackNavigator();

const stackHeaderOptions = {
  headerStyle: { backgroundColor: COLORS.bg },
  headerTintColor: COLORS.text,
  headerTitleStyle: { fontWeight: '700' },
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

function LibraryNavigator() {
  return (
    <LibraryStack.Navigator screenOptions={stackHeaderOptions}>
      <LibraryStack.Screen
        name="PlaylistsHome"
        component={LibraryScreen}
        options={{ headerShown: false }}
      />
      <LibraryStack.Screen
        name="PlaylistDetail"
        component={PlaylistDetailScreen}
        options={{ title: 'Playlist' }}
      />
      <LibraryStack.Screen
        name="Downloads"
        component={DownloadsScreen}
        options={{ title: 'Downloaded Songs' }}
      />
      <LibraryStack.Screen
        name="Favorites"
        component={FavoritesScreen}
        options={{ title: 'Favorite Songs' }}
      />
    </LibraryStack.Navigator>
  );
}

const TAB_ICONS = {
  Home: ['home', 'home-outline'],
  Search: ['search', 'search-outline'],
  Sync: ['radio', 'radio-outline'],
  Library: ['albums', 'albums-outline'],
  Settings: ['settings', 'settings-outline'],
};

function FloatingNavigationIsland({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();
  const { isHosting, isClientConnected } = useGroupSync();
  const syncLive = isHosting || isClientConnected;

  const [barWidth, setBarWidth] = useState(0);
  const pillX = useRef(new Animated.Value(0)).current;
  const tabCount = state.routes.length || 5;
  const innerPad = 6;
  const slotWidth = barWidth > innerPad * 2 ? (barWidth - innerPad * 2) / tabCount : 0;

  useEffect(() => {
    if (!slotWidth) return;
    Animated.spring(pillX, {
      toValue: state.index * slotWidth,
      tension: 310,
      friction: 24,
      useNativeDriver: true,
    }).start();
  }, [state.index, slotWidth, pillX]);

  const activeRoute = state.routes[state.index]?.name;
  const activeAccent = activeRoute === 'Sync' || syncLive ? COLORS.syncAccent : COLORS.primaryGlow;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.islandHost, { bottom: Math.max(insets.bottom, 10) + 6 }]}
    >
      <View
        style={styles.islandPill}
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        <View pointerEvents="none" style={styles.islandSpecular} />

        {slotWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activeCapsule,
              {
                width: slotWidth,
                transform: [{ translateX: pillX }],
                borderColor:
                  activeRoute === 'Sync' ? COLORS.syncBorder : 'rgba(158, 184, 255, 0.28)',
                backgroundColor:
                  activeRoute === 'Sync' ? COLORS.syncMuted : COLORS.primaryMuted,
              },
            ]}
          />
        )}

        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label = options.tabBarLabel ?? options.title ?? route.name;
          const focused = state.index === index;
          const [activeIcon, idleIcon] = TAB_ICONS[route.name] || ['ellipse', 'ellipse-outline'];
          const iconColor = focused
            ? route.name === 'Sync'
              ? COLORS.syncAccent
              : COLORS.text
            : COLORS.textSubtle;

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
              style={styles.tabSlot}
            >
              <View style={styles.iconWrap}>
                <Ionicons
                  name={focused ? activeIcon : idleIcon}
                  size={20}
                  color={iconColor}
                />
                {route.name === 'Sync' && syncLive && !focused && (
                  <View style={[styles.liveBeacon, { backgroundColor: activeAccent }]} />
                )}
              </View>
              <Text
                style={[
                  styles.tabLabel,
                  { color: focused ? (route.name === 'Sync' ? COLORS.syncAccent : COLORS.text) : COLORS.textSubtle },
                ]}
                numberOfLines={1}
              >
                {label}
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
        tabBar={(props) => <FloatingNavigationIsland {...props} />}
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
  islandHost: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 40,
  },
  islandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 64,
    paddingHorizontal: 6,
    borderRadius: RADII.island,
    backgroundColor: COLORS.floatingIslandBg,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    ...LIVING_SHADOWS.island,
  },
  islandSpecular: {
    position: 'absolute',
    top: 0,
    left: 22,
    right: 22,
    height: 1,
    backgroundColor: COLORS.acrylicSpecularTop,
  },
  activeCapsule: {
    position: 'absolute',
    left: 6,
    top: 6,
    bottom: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  tabSlot: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveBeacon: {
    position: 'absolute',
    top: -1,
    right: -5,
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  tabLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
});
