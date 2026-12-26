import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../lib/session';
import { C, F } from '../../lib/theme';
import { Icon } from '../../lib/ui';

export default function TabLayout() {
  const { t } = useApp();
  const inset = useSafeAreaInsets();
  const icon = (name) =>
    function TabIcon({ focused }) {
      return (
        <Icon
          name={focused ? name : `${name}-outline`}
          size={27}
          color={focused ? C.ink : C.quiet}
        />
      );
    };
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.ink,
        tabBarInactiveTintColor: C.quiet,
        tabBarLabelStyle: { fontFamily: F.bold, fontSize: 15, lineHeight: 21 },
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: {
          height: 70 + inset.bottom,
          paddingTop: 6,
          paddingBottom: inset.bottom + 6,
          borderTopColor: C.line,
          backgroundColor: C.white,
        },
        sceneStyle: { backgroundColor: C.white },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabHome'), tabBarIcon: icon('home') }} />
      <Tabs.Screen name="reels" options={{ title: t('tabReels'), tabBarIcon: icon('film') }} />
      <Tabs.Screen name="shop" options={{ title: t('tabShop'), tabBarIcon: icon('storefront') }} />
    </Tabs>
  );
}
