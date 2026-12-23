import { View, type ColorValue } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppText from '@/components/AppText';
import { C, SHADOW } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

// Libellé de l'onglet avec l'indicateur souligné quand il est actif
function TabLabel({ label, focused }: { label: string; focused: boolean }) {
  return (
    <View style={{ alignItems: 'center', gap: 4 }}>
      <AppText variant="tab" color={focused ? C.pInk : C.text2}>{label}</AppText>
      <View style={{ width: 28, height: 3, borderRadius: 2, backgroundColor: focused ? C.p500 : 'transparent' }} />
    </View>
  );
}

function tab(label: string, icon: IconName, iconActive: IconName) {
  return {
    title: label,
    tabBarLabel: ({ focused }: { focused: boolean }) => <TabLabel label={label} focused={focused} />,
    tabBarIcon: ({ focused }: { color: ColorValue; focused: boolean }) => <Ionicons name={focused ? iconActive : icon} size={24} color={focused ? C.p500 : C.text2} />
  };
}

// Navigation par onglets (barre flottante en bas de l'écran)
export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.p500,
        tabBarInactiveTintColor: C.text2,
        tabBarStyle: {
          position: 'absolute',
          marginHorizontal: 14,
          bottom: insets.bottom + 12,
          height: 72,
          paddingTop: 8,
          paddingBottom: 6,
          borderRadius: 28,
          borderTopWidth: 0,
          borderWidth: 1,
          borderColor: C.border,
          backgroundColor: C.white,
          boxShadow: SHADOW.card
        },
        tabBarItemStyle: { paddingTop: 2 }
      }}
    >
      <Tabs.Screen name="home" options={tab('Accueil', 'home-outline', 'home')} />
      <Tabs.Screen name="documents" options={tab('Documents', 'document-text-outline', 'document-text')} />
      <Tabs.Screen
        name="notifications"
        options={{ ...tab('Notifications', 'notifications-outline', 'notifications'), tabBarBadge: 2, tabBarBadgeStyle: { backgroundColor: C.danger, fontSize: 10 } }}
      />
      <Tabs.Screen name="profile" options={tab('Profil', 'person-outline', 'person')} />
    </Tabs>
  );
}
