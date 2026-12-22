import { useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Card, Chip, Field, Label, Row, Screen } from '@/components/ui';
import { DateField } from '@/components/DateField';
import { deleteReminder, getReminder, saveEdits, updateReminder, type Reminder } from '@/lib/reminders';
import type { Freq } from '@/lib/recurrence';
import { categoryColors, font, useTheme } from '@/lib/theme';

const REPEATS: [Freq | null, string][] = [[null, 'Never'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly']];

export default function EditReminder() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [r, setR] = useState<Reminder | null>(null);
  const [missing, setMissing] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [due, setDue] = useState<Date | null>(null);
  const [allDay, setAllDay] = useState(false);
  const [repeat, setRepeat] = useState<Freq | null>(null);
  const [category, setCategory] = useState('General');
  const [priority, setPriority] = useState<Reminder['priority']>('normal');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getReminder(id).then((x) => {
      if (!x) return setMissing(true);
      setR(x); setTitle(x.title); setNotes(x.notes ?? ''); setDue(x.due_at ? new Date(x.due_at) : null); setAllDay(x.all_day);
      setRepeat(x.recurring_schedules?.freq ?? null); setCategory(x.reminder_categories?.name ?? 'General'); setPriority(x.priority);
    }).catch(() => setMissing(true));
  }, [id]);

  if (missing) return <Screen title="Reminder"><Text style={{ color: t.sub, fontSize: font.body }}>This reminder no longer exists.</Text></Screen>;
  if (!r) return <Screen title="Reminder"><Text style={{ color: t.sub }}>Loading…</Text></Screen>;

  const timed = r.trigger_type === 'time';
  const generated = !!r.source_ref;
  const canSave = title.trim().length > 0 && (!timed || due !== null) && !busy && !generated;

  const save = async () => {
    setBusy(true);
    try {
      if (timed) await saveEdits(r, { title, notes: notes.trim() || null, due, allDay, priority, categoryName: category, repeat });
      else await updateReminder(r.id, { title: title.trim(), notes: notes.trim() || null, priority });
      router.back();
    } catch (e: any) { Alert.alert('Could not save', e.message); } finally { setBusy(false); }
  };

  return (
    <Screen title="Edit reminder">
      {generated && (
        <Card style={{ backgroundColor: t.soft }}>
          <Text style={{ color: t.text, fontSize: font.body }}>This reminder was created from a bill, document or vehicle, so change it there. Edits here would be replaced the next time that item updates.</Text>
        </Card>
      )}
      <Field label="Reminder" value={title} onChangeText={setTitle} editable={!generated} />
      <Field label="Notes (optional)" value={notes} onChangeText={setNotes} multiline editable={!generated} />

      {timed && (
        <>
          <Label>When</Label>
          <DateField value={due} onChange={setDue} allDay={allDay} />
          <Text onPress={() => !generated && setAllDay(!allDay)} style={{ color: t.accent, fontSize: font.body, marginTop: 10 }}>{allDay ? '✓ All day (tap for a specific time)' : 'Make it all day'}</Text>
          <Label>Repeat</Label>
          <Row>{REPEATS.map(([f, l]) => <Chip key={l} label={l} on={repeat === f} onPress={() => !generated && setRepeat(f)} />)}</Row>
          <Label>Category</Label>
          <Row>{Object.keys(categoryColors).map((c) => <Chip key={c} label={c} on={category === c} color={categoryColors[c]} onPress={() => !generated && setCategory(c)} />)}</Row>
        </>
      )}
      {!timed && <Text style={{ color: t.sub, marginTop: 12 }}>The place and trigger are edited from the Places tab.</Text>}

      <Label>Priority</Label>
      <Row>{(['low', 'normal', 'high'] as const).map((p) => <Chip key={p} label={p[0].toUpperCase() + p.slice(1)} on={priority === p} onPress={() => !generated && setPriority(p)} />)}</Row>
      <Text style={{ color: t.sub, fontSize: font.small }}>High priority ignores quiet hours.</Text>

      <Btn title={busy ? 'Saving…' : 'Save changes'} onPress={save} disabled={!canSave} />
      <Btn danger title="Delete reminder" onPress={() => Alert.alert('Delete this reminder?', r.title, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => deleteReminder(r.id).then(() => router.back()).catch((e) => Alert.alert('Could not delete', e.message)) }])} />
    </Screen>
  );
}
