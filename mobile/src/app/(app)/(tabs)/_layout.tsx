import { Tabs } from 'expo-router/js-tabs';

import GlassTabBar from '../../../components/GlassTabBar';
import { DecorativeIcon, type FeatherIconName } from '../../../components/ui';
import { colors, iconSize } from '../../../theme';

// The five bottom tabs of docs/design/StyleGuide.md §5, drawn by GlassTabBar as a
// floating glass bar. The active icon sits white on a teal pill (see GlassTabBar).
function tabIcon(name: FeatherIconName) {
  return function renderTabIcon({ focused }: { focused: boolean }) {
    return <DecorativeIcon name={name} size={iconSize.md} color={focused ? colors.onPrimary : colors.text} />;
  };
}

// Each tab draws its own teal header (components/TabHeader), so the navigator's is hidden
export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <GlassTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: tabIcon('home') }} />
      <Tabs.Screen name="discover" options={{ title: 'Discover', tabBarIcon: tabIcon('compass') }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendar', tabBarIcon: tabIcon('calendar') }} />
      <Tabs.Screen name="clubs" options={{ title: 'Clubs', tabBarIcon: tabIcon('users') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: tabIcon('user') }} />
    </Tabs>
  );
}
