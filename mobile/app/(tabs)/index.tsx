import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, TextInput, Pressable, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { bucket } from '@/lib/reminders';
import { useReminders } from '@/lib/useReminders';
import { ReminderRow } from '@/components/ReminderRow';
import { Pill } from '@/components/ui';
import { loadAlerts, type Alert } from '@/lib/overview';
import { useWidgets } from '@/lib/dashboard';
import { feature } from '@/lib/features';
import { dateLocale, useT } from '@/lib/i18n';
import { categoryColors, font, radius, space, useTheme } from '@/lib/theme';

export default function Home() {
  const t = useTheme();
  const tr = useT();
  const router = useRouter();
  const w = useWidgets();
  const { items, loading, error, refresh, waiting } = useReminders();
  const [q, setQ] = useState('');
  const [alerts, setAlerts] = useState<Alert[]>([]);
  useFocusEffect(useCallback(() => { loadAlerts().then(setAlerts).catch(() => {}); }, []));
  const b = bucket(items);

  const h = new Date().getHours();
  const greeting = h < 5 ? tr('goodNight') : h < 12 ? tr('goodMorning') : h < 18 ? tr('goodAfternoon') : tr('goodEvening');

  const counts = new Map<string, number>();
  items.filter((r) => r.status === 'pending').forEach((r) => { const n = r.reminder_categories?.name ?? 'General'; counts.set(n, (counts.get(n) ?? 0) + 1); });

  const Section = ({ title, color, data, overdue }: { title: string; color?: string; data: typeof items; overdue?: boolean }) =>
    data.length === 0 ? null : (
      <View style={{ marginTop: space.lg }}>
        <Text accessibilityRole="header" style={{ fontSize: font.h2, fontWeight: '700', color: color ?? t.text, marginBottom: space.sm }}>{title} · {data.length}</Text>
        {data.slice(0, 5).map((r) => <ReminderRow key={r.id} r={r} onChange={refresh} overdue={overdue} />)}
        {data.length > 5 && <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/tasks')}><Text style={{ color: t.accent, fontSize: font.body }}>{tr('seeAll', { n: data.length })}</Text></Pressable>}
      </View>
    );

  // Plain summary computed from saved data (an AI-written summary is planned for Phase 4).
  const summary = b.overdue.length + b.today.length === 0 ? tr('nothingToday')
    : `${tr('dueToday', { n: b.today.length })}${b.overdue.length ? `, ${tr('overdueCount', { n: b.overdue.length })}` : ''}.`;

  const go = () => q.trim() && router.push({ pathname: '/(tabs)/add', params: { q: q.trim() } });
  const modules = ([['vehicles', tr('vehicles'), 'car', '/vehicles'], ['bills', tr('bills'), 'card', '/bills'], ['documents', tr('documents'), 'document-text', '/documents']] as const).filter(([k]) => feature(k));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: 120 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}>
        <Text accessibilityRole="header" style={{ fontSize: font.title, fontWeight: '800', color: t.text }}>{greeting}</Text>
        <Text style={{ fontSize: font.body, color: t.sub }}>{new Date().toLocaleDateString(dateLocale(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</Text>

        {waiting > 0 && <Text style={{ color: '#D97706', fontSize: font.small, marginTop: space.sm }}>{tr('waiting', { n: waiting })}</Text>}

        {w.summary && (
          <View style={{ backgroundColor: t.soft, borderRadius: radius, padding: space.md, marginTop: space.md }}>
            <Text style={{ fontSize: font.body, color: t.text, fontWeight: '600' }}>{summary}</Text>
          </View>
        )}

        {w.ask && feature('assistant') && (
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.card, borderRadius: radius, borderWidth: 1, borderColor: t.border, marginTop: space.md, paddingHorizontal: space.md }}>
            <Ionicons name="sparkles" size={22} color={t.accent} />
            <TextInput accessibilityLabel={tr('whatRemember')} placeholder={tr('whatRemember')} placeholderTextColor={t.sub} value={q} onChangeText={setQ} returnKeyType="go" onSubmitEditing={go}
              style={{ flex: 1, fontSize: font.body, color: t.text, padding: space.md }} />
            {q.trim().length > 0 && <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={go} hitSlop={10}><Ionicons name="arrow-forward-circle" size={32} color={t.accent} /></Pressable>}
          </View>
        )}

        {error && <Text style={{ color: '#DC2626', marginTop: space.md }}>{error}</Text>}

        {w.categories && counts.size > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: space.lg }}>
            {[...counts.entries()].map(([name, n]) => (
              <View key={name} accessible accessibilityLabel={`${name}: ${n}`} style={{ backgroundColor: t.card, borderRadius: radius, padding: space.md, marginRight: space.sm, minWidth: 110, borderTopWidth: 5, borderTopColor: categoryColors[name] ?? t.accent, borderWidth: 1, borderColor: t.border }}>
                <Text style={{ fontSize: 28, fontWeight: '800', color: t.text }}>{n}</Text>
                <Text style={{ fontSize: font.small, color: t.sub }}>{name}</Text>
              </View>
            ))}
          </ScrollView>
        )}

        {w.modules && modules.length > 0 && (
          <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg }}>
            {modules.map(([k, label, icon, path]) => (
              <Pressable key={k} accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push(path)} style={{ flex: 1, backgroundColor: t.card, borderRadius: radius, padding: space.md, alignItems: 'center', borderWidth: 1, borderColor: t.border, minHeight: 72 }}>
                <Ionicons name={icon} size={26} color={t.accent} />
                <Text style={{ fontSize: font.small, fontWeight: '600', color: t.text, marginTop: 4 }}>{label}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {w.alerts && alerts.length > 0 && (
          <View style={{ marginTop: space.lg }}>
            <Text accessibilityRole="header" style={{ fontSize: font.h2, fontWeight: '700', color: t.text, marginBottom: space.sm }}>{tr('needsAttention')}</Text>
            {alerts.slice(0, 5).map((a) => (
              <Pressable key={a.key} accessibilityRole="button" onPress={() => router.push(a.route as any)} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.card, borderRadius: radius, padding: space.md, marginBottom: space.sm, borderWidth: 1, borderColor: t.border }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: font.body, fontWeight: '600', color: t.text }}>{a.title}</Text>
                  <Text style={{ fontSize: font.small, color: t.sub }}>{a.detail}</Text>
                </View>
                <Pill label={a.kind === 'bill' ? tr('bills') : a.kind === 'document' ? tr('documents') : tr('vehicles')} tone={a.tone} />
              </Pressable>
            ))}
          </View>
        )}

        {w.overdue && <Section title={tr('overdue')} color="#DC2626" data={b.overdue} overdue />}
        {w.today && <Section title={tr('today')} data={b.today} />}
        {w.upcoming && <Section title={tr('upcoming')} data={b.upcoming} />}
        {w.upcoming && <Section title={tr('noDate')} data={b.undated} />}
        {!loading && items.length === 0 && <Text style={{ fontSize: font.body, color: t.sub, marginTop: space.lg }}>{tr('emptyHome')}</Text>}
        {w.completed && <Section title={tr('completed')} data={b.completed.slice(0, 3)} />}
      </ScrollView>
    </SafeAreaView>
  );
}
