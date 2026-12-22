import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ActionSheet } from '@/components/ActionSheet';
import { categoryColors, font, radius, space, useTheme } from '@/lib/theme';
import { completeReminder, deleteReminder, dismissReminder, snoozeReminder, updateReminder, type Reminder } from '@/lib/reminders';
import { getPrefs } from '@/lib/prefs';
import { DEFAULT_PREFS } from '@/lib/schedule-rules';

export function formatDue(r: Reminder) {
  if (!r.due_at) return r.trigger_type === 'location' ? 'When you arrive or leave' : 'No date';
  const d = new Date(r.due_at);
  const day = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  return r.all_day ? day : `${day} · ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

const snoozeLabel = (m: number) => (m >= 60 ? `Snooze ${m / 60} hour${m > 60 ? 's' : ''}` : `Snooze ${m} minutes`);

export function ReminderRow({ r, onChange, overdue }: { r: Reminder; onChange: () => void; overdue?: boolean }) {
  const t = useTheme();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [snooze, setSnooze] = useState<number[]>(DEFAULT_PREFS.snooze);
  useEffect(() => { getPrefs().then((p) => setSnooze(p.snooze)); }, []);

  const cat = r.reminder_categories?.name ?? 'General';
  const color = r.reminder_categories?.color ?? categoryColors[cat] ?? t.accent;
  const done = r.status === 'completed';
  const timed = r.trigger_type === 'time' && !!r.due_at;
  const run = (fn: () => Promise<unknown>) => fn().then(onChange).catch((e) => Alert.alert('Something went wrong', String(e?.message ?? e)));

  const options = [
    { label: 'Edit', onPress: () => router.push(`/reminder/${r.id}`) },
    ...(timed ? snooze.map((m) => ({ label: snoozeLabel(m), onPress: () => run(() => snoozeReminder(r, m)) })) : []),
    ...(timed ? [{ label: 'Move to tomorrow 9:00', onPress: () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); run(() => updateReminder(r.id, { due_at: d.toISOString(), all_day: false })); } }] : []),
    { label: 'Dismiss', onPress: () => run(() => dismissReminder(r)) },
    { label: 'Delete', danger: true, onPress: () => run(() => deleteReminder(r.id)) },
  ];

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.card, borderRadius: radius, padding: space.md, marginBottom: space.sm, borderLeftWidth: 5, borderLeftColor: color, borderWidth: 1, borderColor: t.border }}>
      <Pressable accessibilityRole="button" accessibilityLabel={done ? 'Completed' : `Mark ${r.title} done`} disabled={done} onPress={() => run(() => completeReminder(r))} hitSlop={12} style={{ marginRight: space.md, minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={30} color={done ? '#16A34A' : t.sub} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${r.title}`} onPress={() => router.push(`/reminder/${r.id}`)} style={{ flex: 1 }}>
        <Text style={{ fontSize: font.body, fontWeight: '600', color: t.text, textDecorationLine: done ? 'line-through' : 'none' }}>{r.title}</Text>
        <Text style={{ fontSize: font.small, color: overdue ? '#DC2626' : t.sub, marginTop: 2 }}>
          {formatDue(r)}{r.recurrence_id ? ' · repeats' : ''}{r.source === 'ai' ? ' · from assistant' : ''}
        </Text>
      </Pressable>
      {!done && (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel={`More options for ${r.title}`} onPress={() => setMenu(true)} hitSlop={12} style={{ minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="ellipsis-horizontal" size={24} color={t.sub} />
          </Pressable>
          <ActionSheet visible={menu} title={r.title} options={options} onClose={() => setMenu(false)} />
        </>
      )}
    </View>
  );
}
