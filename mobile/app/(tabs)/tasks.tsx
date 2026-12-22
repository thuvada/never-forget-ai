import { useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { bucket } from '@/lib/reminders';
import { useReminders } from '@/lib/useReminders';
import { ReminderRow } from '@/components/ReminderRow';
import { useT } from '@/lib/i18n';
import { font, radius, space, useTheme } from '@/lib/theme';

const TABS = ['open', 'overdue', 'done'] as const;

export default function Tasks() {
  const t = useTheme();
  const tr = useT();
  const { items, loading, refresh } = useReminders();
  const [tab, setTab] = useState<(typeof TABS)[number]>('open');
  const b = bucket(items);
  const data = tab === 'open' ? [...b.today, ...b.upcoming, ...b.undated] : tab === 'overdue' ? b.overdue : b.completed;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['top']}>
      <Text accessibilityRole="header" style={{ fontSize: font.title, fontWeight: '800', color: t.text, padding: space.md }}>{tr('tabTasks')}</Text>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', marginHorizontal: space.md, backgroundColor: t.soft, borderRadius: radius, padding: 4 }}>
        {TABS.map((x) => (
          <Pressable key={x} accessibilityRole="tab" accessibilityState={{ selected: tab === x }} onPress={() => setTab(x)} style={{ flex: 1, padding: space.sm + 2, borderRadius: radius - 4, backgroundColor: tab === x ? t.card : 'transparent', alignItems: 'center', minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontSize: font.body, fontWeight: '600', color: t.text }}>{tr(x === 'open' ? 'open' : x === 'overdue' ? 'overdue' : 'done')}{x === 'overdue' && b.overdue.length ? ` (${b.overdue.length})` : ''}</Text>
          </Pressable>
        ))}
      </View>
      <FlatList
        data={data}
        keyExtractor={(r) => r.id}
        refreshing={loading}
        onRefresh={refresh}
        contentContainerStyle={{ padding: space.md, paddingBottom: 120 }}
        renderItem={({ item }) => <ReminderRow r={item} onChange={refresh} overdue={tab === 'overdue'} />}
        ListEmptyComponent={<Text style={{ fontSize: font.body, color: t.sub, textAlign: 'center', marginTop: space.lg }}>{tab === 'done' ? tr('nothingDone') : tr('allClear')}</Text>}
      />
    </SafeAreaView>
  );
}
