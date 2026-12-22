import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { DateField } from '@/components/DateField';
import { draftRule, parseReminder, type Draft } from '@/lib/ai';
import { createReminder } from '@/lib/reminders';
import { ensurePermission } from '@/lib/notifications';
import { ensureAiConsent } from '@/lib/consent';
import { enqueue, isNetworkError } from '@/lib/outbox';
import type { Freq, Rule } from '@/lib/recurrence';
import { categoryColors, font, palette, radius, space, useTheme } from '@/lib/theme';

const REPEATS: { label: string; freq: Freq | null }[] = [{ label: 'Never', freq: null }, { label: 'Daily', freq: 'daily' }, { label: 'Weekly', freq: 'weekly' }, { label: 'Monthly', freq: 'monthly' }, { label: 'Yearly', freq: 'yearly' }];
const CATEGORIES = Object.keys(categoryColors);

export default function Add() {
  const t = useTheme();
  const router = useRouter();
  const { q } = useLocalSearchParams<{ q?: string }>();

  const [text, setText] = useState('');
  const [asking, setAsking] = useState(false);
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [questions, setQuestions] = useState<string[]>([]);

  const [title, setTitle] = useState('');
  const [due, setDue] = useState<Date | null>(null);
  const [allDay, setAllDay] = useState(false);
  const [repeat, setRepeat] = useState<Freq | null>(null);
  const [rule, setRule] = useState<Rule | null>(null); // full rule when the assistant detected one (weekdays, day of month)
  const [category, setCategory] = useState('General');
  const [priority, setPriority] = useState<'low' | 'normal' | 'high'>('normal');
  const [fromAI, setFromAI] = useState(false);
  const [saving, setSaving] = useState(false);

  useSpeechRecognitionEvent('result', (e) => setText(e.results?.[0]?.transcript ?? ''));
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('error', () => setListening(false));

  const toggleMic = async () => {
    try {
      if (listening) return ExpoSpeechRecognitionModule.stop();
      const p = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!p.granted) return Alert.alert('Microphone access is off', 'Enable microphone and speech recognition for this app in Settings, or type your reminder instead.');
      setListening(true);
      ExpoSpeechRecognitionModule.start({ lang: Intl.DateTimeFormat().resolvedOptions().locale, interimResults: true });
    } catch {
      setListening(false);
      Alert.alert('Voice input is not available here', 'Please type your reminder instead.');
    }
  };

  const understand = async (input = text) => {
    if (input.trim().length < 2) return;
    if (!(await ensureAiConsent())) { setNotice('The assistant is off. You can fill in the fields below by hand, or turn it on in Profile.'); return; }
    setAsking(true); setNotice(null); setQuestions([]);
    try {
      const d: Draft = await parseReminder(input.trim());
      applyDraft(d);
    } catch (e: any) {
      setNotice(e.message);
    } finally { setAsking(false); }
  };

  const applyDraft = (d: Draft) => {
    setFromAI(true);
    setTitle(d.title);
    setCategory(CATEGORIES.includes(d.category) ? d.category : 'General');
    setAllDay(!!d.all_day);
    setDue(d.due_local ? new Date(d.due_local) : null); // null stays null: dates are never guessed
    const r = draftRule(d);
    setRule(r); setRepeat(r?.freq ?? null);
    setQuestions(d.missing ?? []);
    if (d.trigger_type === 'location') {
      // Hand off to the place picker so the exact place is confirmed on the map. Never guess a location.
      router.push({ pathname: '/location/new', params: { title: d.title, place: d.location_text ?? '' } });
    } else if (d.trigger_type === 'mileage') {
      setNotice('Mileage reminders live on your vehicle. Open Vehicles, choose the car and add a service reminder with your own interval. To save this as a normal reminder instead, pick a date.');
    }
  };

  useEffect(() => { if (q) { setText(q); understand(q); } }, [q]);

  const canSave = title.trim().length > 0 && due !== null && !saving;

  const save = async () => {
    if (!canSave || !due) return;
    setSaving(true);
    try {
      await ensurePermission();
      const recurrence: Rule | null = repeat ? (rule && rule.freq === repeat ? rule : { freq: repeat, interval: 1 }) : null;
      const payload = { title, due, allDay, categoryName: category, priority, recurrence, source: (fromAI ? 'ai' : 'manual') as 'ai' | 'manual', originalText: fromAI ? text : undefined, notes: fromAI && notice ? text : undefined };
      try {
        await createReminder(payload);
      } catch (e: any) {
        if (!isNetworkError(e)) throw e;
        await enqueue(payload); // offline: it still notifies on time and uploads when the network returns
        Alert.alert('Saved on this phone', 'You are offline. The reminder will still go off on time and will sync when you reconnect.');
      }
      setText(''); setTitle(''); setDue(null); setRepeat(null); setRule(null); setQuestions([]); setNotice(null); setFromAI(false); setPriority('normal'); setCategory('General');
      router.replace('/(tabs)');
    } catch (e: any) {
      Alert.alert('Could not save', e.message ?? 'Please try again');
    } finally { setSaving(false); }
  };

  const label = { fontSize: font.small, color: t.sub, marginTop: space.md, marginBottom: 6, fontWeight: '600' } as const;
  const chip = (on: boolean, color = t.accent) => ({ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 999, marginRight: 8, marginBottom: 8, backgroundColor: on ? color : t.soft } as const);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['top']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
          <Text style={{ fontSize: font.title, fontWeight: '800', color: t.text }}>Add reminder</Text>

          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.card, borderRadius: radius, borderWidth: 1, borderColor: t.border, marginTop: space.md, paddingLeft: space.md }}>
            <Ionicons name="sparkles" size={22} color={t.accent} />
            <TextInput accessibilityLabel="Tell the assistant what to remember" placeholder='e.g. "Remind me tomorrow to call the doctor"' placeholderTextColor={t.sub} value={text} onChangeText={setText} multiline style={{ flex: 1, fontSize: font.body, color: t.text, padding: space.md, minHeight: 56 }} />
            <Pressable accessibilityRole="button" accessibilityLabel={listening ? 'Stop listening' : 'Dictate a reminder'} onPress={toggleMic} style={{ padding: space.md }}>
              <Ionicons name={listening ? 'stop-circle' : 'mic'} size={28} color={listening ? '#DC2626' : t.accent} />
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" disabled={asking || text.trim().length < 2} onPress={() => understand()} style={{ backgroundColor: palette.navy, opacity: asking || text.trim().length < 2 ? 0.5 : 1, borderRadius: radius, padding: space.md, alignItems: 'center', marginTop: space.sm, flexDirection: 'row', justifyContent: 'center' }}>
            {asking ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontSize: font.body, fontWeight: '700' }}>Understand</Text>}
          </Pressable>

          {notice && <Text style={{ color: t.text, backgroundColor: t.soft, padding: space.md, borderRadius: radius, marginTop: space.md, fontSize: font.small }}>{notice}</Text>}
          {questions.length > 0 && (
            <View style={{ backgroundColor: '#FEF3C7', padding: space.md, borderRadius: radius, marginTop: space.md }}>
              <Text style={{ fontWeight: '700', color: '#78350F', marginBottom: 4 }}>I need a bit more:</Text>
              {questions.map((m) => <Text key={m} style={{ color: '#78350F', fontSize: font.body }}>• {m}</Text>)}
            </View>
          )}

          <Text style={label}>REMINDER</Text>
          <TextInput accessibilityLabel="Reminder title" placeholder="What do you need to remember?" placeholderTextColor={t.sub} value={title} onChangeText={setTitle} style={{ backgroundColor: t.card, color: t.text, borderRadius: radius, padding: space.md, fontSize: font.body, borderWidth: 1, borderColor: t.border }} />

          <Text style={label}>WHEN</Text>
          <DateField value={due} onChange={setDue} allDay={allDay} />
          <Pressable onPress={() => setAllDay(!allDay)} style={{ marginTop: space.sm }}>
            <Text style={{ color: t.accent, fontSize: font.body }}>{allDay ? '✓ All day (tap for a specific time)' : 'Make it all day'}</Text>
          </Pressable>

          <Text style={label}>REPEAT</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {REPEATS.map((r) => (
              <Pressable key={r.label} accessibilityRole="button" accessibilityState={{ selected: repeat === r.freq }} onPress={() => setRepeat(r.freq)} style={chip(repeat === r.freq)}>
                <Text style={{ color: repeat === r.freq ? '#fff' : t.text, fontSize: font.body }}>{r.label}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={label}>CATEGORY</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {CATEGORIES.map((c) => (
              <Pressable key={c} onPress={() => setCategory(c)} style={chip(category === c, categoryColors[c])}>
                <Text style={{ color: category === c ? '#fff' : t.text, fontSize: font.small }}>{c}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={label}>PRIORITY</Text>
          <View style={{ flexDirection: 'row' }}>
            {(['low', 'normal', 'high'] as const).map((p) => (
              <Pressable key={p} onPress={() => setPriority(p)} style={chip(priority === p)}>
                <Text style={{ color: priority === p ? '#fff' : t.text, fontSize: font.body, textTransform: 'capitalize' }}>{p}</Text>
              </Pressable>
            ))}
          </View>

          {!due && title.trim().length > 0 && <Text style={{ color: t.sub, marginTop: space.md }}>Choose a date and time to save. Nothing is saved with a guessed date.</Text>}
          <Pressable accessibilityRole="button" disabled={!canSave} onPress={save} style={{ backgroundColor: palette.blue, opacity: canSave ? 1 : 0.4, borderRadius: radius, padding: space.md + 2, alignItems: 'center', marginTop: space.lg }}>
            <Text style={{ color: '#fff', fontSize: font.h2, fontWeight: '700' }}>{saving ? 'Saving…' : fromAI ? 'Confirm and save' : 'Save reminder'}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
