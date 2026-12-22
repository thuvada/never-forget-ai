import { useCallback, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Btn, Card, Empty, Pill } from '@/components/ui';
import { PlaceMap } from '@/components/PlaceMap';
import { deleteReminder } from '@/lib/reminders';
import { listPlaceReminders, locationPermission, setPaused, syncGeofences, type LocPerm, type PlaceReminder } from '@/lib/geo';
import { font, space, useTheme } from '@/lib/theme';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function Places() {
  const t = useTheme();
  const router = useRouter();
  const [items, setItems] = useState<PlaceReminder[]>([]);
  const [perm, setPerm] = useState<LocPerm>('denied');
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await listPlaceReminders());
      setPerm(await locationPermission(false));
      const s = await syncGeofences();
      setNote(s.skipped ? `Watching the ${s.monitored} nearest places. Your phone limits how many it can monitor at once; others activate when you are nearer.` : null);
    } catch (e: any) { Alert.alert('Could not load places', e.message); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const enable = async () => {
    const p = await locationPermission(true);
    setPerm(p);
    if (p !== 'granted') Alert.alert(
      'Allow location "Always"',
      'Reminders need to notice when you arrive or leave while the app is closed. Your location is checked by your phone and never uploaded. Choose "Always" in Settings.',
      [{ text: 'Open Settings', onPress: () => Linking.openSettings() }, { text: 'Not now', style: 'cancel' }]);
    else load();
  };

  const remove = (g: PlaceReminder) => Alert.alert('Delete this location reminder?', g.reminders.title, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => { await deleteReminder(g.reminders.id); load(); } },
  ]);

  const describe = (g: PlaceReminder) => {
    const days = g.active_days?.length ? g.active_days.map((d) => DAYS[d]).join(' ') : 'Every day';
    const time = g.active_from && g.active_to ? ` · ${g.active_from.slice(0, 5)}–${g.active_to.slice(0, 5)}` : '';
    return `${g.trigger_on === 'arrive' ? 'Arrive at' : 'Leave'} ${g.locations.name} · ${g.radius_m} m · ${days}${time}`;
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: 120 }}>
        <Text style={{ fontSize: font.title, fontWeight: '800', color: t.text }}>Places</Text>

        {Platform.OS === 'web' && <Card><Text style={{ color: t.sub, fontSize: font.body }}>Location reminders trigger on your phone. Open the iOS or Android app to add and use them. You can still see them here.</Text></Card>}
        {Platform.OS !== 'web' && perm !== 'granted' && (
          <Card style={{ marginTop: space.md }}>
            <Text style={{ fontSize: font.h2, fontWeight: '700', color: t.text }}>Turn on location reminders</Text>
            <Text style={{ color: t.sub, fontSize: font.body, marginTop: 6 }}>Your phone checks when you arrive or leave a saved place. Your location is not tracked continuously or uploaded. You can pause any place.</Text>
            <Btn title={perm === 'foreground' ? 'Allow "Always" access' : 'Allow location'} onPress={enable} />
          </Card>
        )}

        <View style={{ marginTop: space.md }}>
          <PlaceMap markers={items.map((g) => ({ id: g.id, latitude: g.locations.latitude, longitude: g.locations.longitude, radius: g.radius_m, label: g.locations.name }))} />
        </View>
        {note && <Text style={{ color: t.sub, fontSize: font.small, marginTop: space.sm }}>{note}</Text>}

        <Btn title="Add location reminder" onPress={() => router.push('/location/new')} />

        <Text style={{ fontSize: font.h2, fontWeight: '700', color: t.text, marginTop: space.lg, marginBottom: space.sm }}>Active location reminders</Text>
        {items.length === 0 && <Empty text={'None yet. Try "buy milk when I arrive at Walmart".'} />}
        {items.map((g) => (
          <Card key={g.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: font.body, fontWeight: '600', color: t.text }}>{g.reminders.title}</Text>
                <Text style={{ fontSize: font.small, color: t.sub, marginTop: 2 }}>{describe(g)}</Text>
              </View>
              <Switch accessibilityLabel={`${g.paused ? 'Resume' : 'Pause'} ${g.reminders.title}`} value={!g.paused} onValueChange={(on) => setPaused(g.id, !on).then(load)} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: space.sm, alignItems: 'center' }}>
              <Pill label={g.paused ? 'Paused' : 'Active'} tone={g.paused ? 'neutral' : 'ok'} />
              <Pressable onPress={() => remove(g)} hitSlop={10}><Text style={{ color: '#DC2626', fontSize: font.body }}>Delete</Text></Pressable>
            </View>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
