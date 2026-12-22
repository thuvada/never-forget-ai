import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Card, Chip, Field, Label, Row, Screen } from '@/components/ui';
import { PlaceMap } from '@/components/PlaceMap';
import { currentPosition, listSavedPlaces, locationPermission, searchPlace } from '@/lib/geo';
import { createPlaceReminder } from '@/lib/placeReminders';
import { font, space, useTheme } from '@/lib/theme';

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const RADII = [100, 150, 300, 500];

type Pick = { id?: string; name: string; latitude: number; longitude: number };

export default function NewLocationReminder() {
  const t = useTheme();
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Pick[]>([]);
  const [saved, setSaved] = useState<any[]>([]);
  const [place, setPlace] = useState<Pick | null>(null);
  const [placeName, setPlaceName] = useState('');
  const [radius, setRadius] = useState(150);
  const [on, setOn] = useState<'arrive' | 'leave'>('arrive');
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);

  const params = useLocalSearchParams<{ title?: string; place?: string }>();
  useEffect(() => {
    listSavedPlaces().then(setSaved).catch(() => {});
    if (params.title) setTitle(params.title);
    if (params.place) {
      setQ(params.place);
      searchPlace(params.place).then((r) => setResults(r.map((x) => ({ name: x.label, latitude: x.latitude, longitude: x.longitude })))).catch(() => {});
    }
  }, []);

  const search = async () => {
    if (q.trim().length < 2) return;
    try {
      const r = await searchPlace(q.trim());
      if (!r.length) Alert.alert('No match', 'Try adding the city, or tap the map to choose the spot.');
      setResults(r.map((x) => ({ name: x.label, latitude: x.latitude, longitude: x.longitude })));
    } catch { Alert.alert('Search is unavailable', 'Check your connection, or tap the map to choose the spot.'); }
  };

  const choose = (p: Pick) => { setPlace(p); setPlaceName(p.name); setResults([]); };

  const useHere = async () => {
    try { const c = await currentPosition(); choose({ name: 'Current location', ...c }); }
    catch (e: any) { Alert.alert('Could not get your location', e.message); }
  };

  const validTime = (s: string) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(s);
  const timeOk = (!from && !to) || (validTime(from) && validTime(to));
  const canSave = title.trim().length > 0 && !!place && placeName.trim().length > 0 && timeOk && days.length > 0 && !busy;

  const save = async () => {
    if (!place) return;
    setBusy(true);
    try {
      const perm = await locationPermission(true);
      await createPlaceReminder({
        title, place: { ...place, name: placeName.trim() }, radius, triggerOn: on, days,
        from: from ? from.padStart(5, '0') : null, to: to ? to.padStart(5, '0') : null,
      });
      if (perm !== 'granted') Alert.alert('Saved, but location is not fully allowed', 'It will not trigger until you allow location "Always" on the Places tab.');
      router.back();
    } catch (e: any) { Alert.alert('Could not save', e.message ?? 'Please try again'); }
    finally { setBusy(false); }
  };

  return (
    <Screen title="Location reminder">
      <Field label="What should I remind you?" placeholder="Buy milk, eggs and bread" value={title} onChangeText={setTitle} />

      <Label>Where</Label>
      {saved.length > 0 && <Row>{saved.map((s) => <Chip key={s.id} label={s.name} on={place?.id === s.id} onPress={() => choose({ id: s.id, name: s.name, latitude: s.latitude, longitude: s.longitude })} />)}</Row>}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Field label="Search a place" placeholder="Walmart, 123 Main St" value={q} onChangeText={setQ} onSubmitEditing={search} returnKeyType="search" /></View>
      </View>
      <Row><Btn title="Search" secondary onPress={search} /><View style={{ width: 8 }} /><Btn title="Use my location" secondary onPress={useHere} /></Row>
      {results.map((r, i) => (
        <Pressable key={i} onPress={() => choose(r)} style={{ paddingVertical: space.sm }}>
          <Text style={{ fontSize: font.body, color: t.accent }}>{r.name}</Text>
        </Pressable>
      ))}
      <View style={{ marginTop: space.md }}>
        <PlaceMap markers={[]} picked={place ? { ...place, radius } : null} onPick={(lat, lng) => choose({ name: 'Selected spot', latitude: lat, longitude: lng })} height={240} />
        <Text style={{ color: t.sub, fontSize: font.small, marginTop: 6 }}>Tap the map to choose a spot.</Text>
      </View>
      {place && <Field label="Name this place" value={placeName} onChangeText={setPlaceName} />}

      <Label>When</Label>
      <Row><Chip label="When I arrive" on={on === 'arrive'} onPress={() => setOn('arrive')} /><Chip label="When I leave" on={on === 'leave'} onPress={() => setOn('leave')} /></Row>

      <Label>Area size</Label>
      <Row>{RADII.map((r) => <Chip key={r} label={`${r} m`} on={radius === r} onPress={() => setRadius(r)} />)}</Row>

      <Label>Active days</Label>
      <Row>{DAYS.map((d, i) => <Chip key={i} label={d} on={days.includes(i)} onPress={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])} />)}</Row>

      <Label>Only between (optional, 24-hour)</Label>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Field label="From" placeholder="09:00" value={from} onChangeText={setFrom} keyboardType="numbers-and-punctuation" /></View>
        <View style={{ flex: 1 }}><Field label="To" placeholder="18:00" value={to} onChangeText={setTo} keyboardType="numbers-and-punctuation" /></View>
      </View>
      {!timeOk && <Text style={{ color: '#DC2626', marginTop: 6 }}>Enter both times like 09:00 and 18:00, or leave both empty.</Text>}

      <Card style={{ marginTop: space.md }}><Text style={{ color: t.sub, fontSize: font.small }}>Your phone watches this place in the background. Your location stays on your device.</Text></Card>
      <Btn title={busy ? 'Saving…' : 'Save location reminder'} onPress={save} disabled={!canSave} />
    </Screen>
  );
}
