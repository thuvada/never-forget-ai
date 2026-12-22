import { useEffect, useState } from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import { Btn, Card, Chip, Field, Label, Row, Screen } from '@/components/ui';
import { getPrefs, savePrefs } from '@/lib/prefs';
import { DEFAULT_PREFS, type Prefs } from '@/lib/schedule-rules';
import { font, space, useTheme } from '@/lib/theme';

const SNOOZE_CHOICES = [5, 10, 15, 30, 60, 120];
const FOLLOW_UP_CHOICES = [0, 15, 30, 60];
const validTime = (s: string) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(s);
const pad = (s: string) => s.padStart(5, '0');
const label = (m: number) => (m >= 60 ? `${m / 60} h` : `${m} min`);

export default function NotificationSettings() {
  const t = useTheme();
  const [p, setP] = useState<Prefs>(DEFAULT_PREFS);
  const [quiet, setQuiet] = useState(false);
  const [start, setStart] = useState('22:00');
  const [end, setEnd] = useState('07:00');
  const [busy, setBusy] = useState(false);

  useEffect(() => { getPrefs().then((x) => { setP(x); setQuiet(!!x.quietStart); if (x.quietStart) { setStart(x.quietStart); setEnd(x.quietEnd ?? '07:00'); } }); }, []);

  const toggleSnooze = (m: number) => setP({ ...p, snooze: p.snooze.includes(m) ? p.snooze.filter((x) => x !== m) : [...p.snooze, m].sort((a, b) => a - b) });
  const quietOk = !quiet || (validTime(start) && validTime(end));
  const canSave = quietOk && p.snooze.length > 0 && !busy;

  const save = async () => {
    setBusy(true);
    try {
      await savePrefs({ ...p, quietStart: quiet ? pad(start) : null, quietEnd: quiet ? pad(end) : null });
      Alert.alert('Saved', 'Your notification settings now apply to all reminders.');
    } catch (e: any) { Alert.alert('Could not save', e.message); } finally { setBusy(false); }
  };

  return (
    <Screen title="Notifications">
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: font.body, fontWeight: '600', color: t.text }}>Quiet hours</Text>
          <Switch accessibilityLabel="Quiet hours" value={quiet} onValueChange={setQuiet} />
        </View>
        <Text style={{ color: t.sub, marginTop: 4 }}>Reminders during this time wait until it ends. High priority reminders still come through.</Text>
        {quiet && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Field label="From (24-hour)" value={start} onChangeText={setStart} placeholder="22:00" keyboardType="numbers-and-punctuation" /></View>
            <View style={{ flex: 1 }}><Field label="Until" value={end} onChangeText={setEnd} placeholder="07:00" keyboardType="numbers-and-punctuation" /></View>
          </View>
        )}
        {!quietOk && <Text style={{ color: '#DC2626', marginTop: 6 }}>Enter times like 22:00 and 07:00.</Text>}
      </Card>

      <Label>Snooze choices</Label>
      <Row>{SNOOZE_CHOICES.map((m) => <Chip key={m} label={label(m)} on={p.snooze.includes(m)} onPress={() => toggleSnooze(m)} />)}</Row>

      <Label>Follow up if I do nothing</Label>
      <Row>{FOLLOW_UP_CHOICES.map((m) => <Chip key={m} label={m === 0 ? 'Never' : `After ${label(m)}`} on={p.followUpMinutes === m} onPress={() => setP({ ...p, followUpMinutes: m })} />)}</Row>
      {p.followUpMinutes > 0 && (
        <>
          <Label>How many follow-ups</Label>
          <Row>{[1, 2, 3].map((n) => <Chip key={n} label={String(n)} on={p.maxFollowUps === n} onPress={() => setP({ ...p, maxFollowUps: n })} />)}</Row>
        </>
      )}

      <Label>Sound</Label>
      <Row>
        <Chip label="Default" on={p.sound === 'default'} onPress={() => setP({ ...p, sound: 'default' })} />
        <Chip label="Silent" on={p.sound === 'none'} onPress={() => setP({ ...p, sound: 'none' })} />
      </Row>
      <Text style={{ color: t.sub, fontSize: font.small, marginTop: space.sm }}>On Android, you can also pick the exact sound in system settings for the "Reminders" channel.</Text>
      <Btn title={busy ? 'Saving…' : 'Save'} onPress={save} disabled={!canSave} />
    </Screen>
  );
}
