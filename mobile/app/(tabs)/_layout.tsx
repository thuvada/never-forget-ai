import { Tabs } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { palette, useTheme } from '@/lib/theme';
import { useT } from '@/lib/i18n';
import { feature } from '@/lib/features';

export default function TabsLayout() {
  const t = useTheme();
  const tr = useT();
  const icon = (name: keyof typeof Ionicons.glyphMap) => ({ color, size }: { color: string; size: number }) => <Ionicons name={name} size={size} color={color} />;
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: t.accent, tabBarInactiveTintColor: t.sub, tabBarStyle: { backgroundColor: t.card, borderTopColor: t.border, height: 68, paddingBottom: 8 }, tabBarLabelStyle: { fontSize: 12 } }}>
      <Tabs.Screen name="index" options={{ title: tr('tabHome'), tabBarIcon: icon('home') }} />
      <Tabs.Screen name="tasks" options={{ title: tr('tabTasks'), tabBarIcon: icon('checkmark-done') }} />
      <Tabs.Screen
        name="add"
        options={{
          title: tr('tabAdd'),
          tabBarAccessibilityLabel: 'Add reminder',
          tabBarButton: (props) => (
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Add reminder" onPress={props.onPress as any}
                style={{ top: -18, width: 64, height: 64, borderRadius: 32, backgroundColor: palette.navy, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 6, borderWidth: 3, borderColor: t.bg }}>
                <Ionicons name="add" size={36} color="#fff" />
              </Pressable>
            </View>
          ),
        }}
      />
      <Tabs.Screen name="places" options={{ title: tr('tabPlaces'), tabBarIcon: icon('location'), href: feature('places') ? undefined : null }} />
      <Tabs.Screen name="profile" options={{ title: tr('tabProfile'), tabBarIcon: icon('person') }} />
    </Tabs>
  );
}
