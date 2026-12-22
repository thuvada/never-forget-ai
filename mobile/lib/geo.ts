import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Alert, Platform } from 'react-native';
import { supabase } from './supabase';
import { GeoRule, pickNearest, shouldFire } from './geofence-rules';

export const GEO_TASK = 'nf-geofence';
const INDEX_KEY = 'geo:index';
const MAX_REGIONS = Platform.OS === 'ios' ? 20 : 90;

type Entry = GeoRule & { title: string; notes: string | null; reminderId: string; place: string };
type Index = Record<string, Entry>;

const loadIndex = async (): Promise<Index> => { try { return JSON.parse((await AsyncStorage.getItem(INDEX_KEY)) ?? '{}'); } catch { return {}; } };

// Must be defined at module scope so the OS can wake the app headless. Reads only the local cache, so it
// works offline and never uploads location.
if (Platform.OS !== 'web') {
  TaskManager.defineTask(GEO_TASK, async ({ data, error }: any) => {
    if (error || !data) return;
    const event = data.eventType === Location.GeofencingEventType.Enter ? 'enter' : 'exit';
    const id: string = data.region?.identifier;
    const index = await loadIndex();
    const e = index[id];
    if (!e) return;
    const now = new Date();
    if (!shouldFire(e, event, now)) return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: e.title,
        body: e.notes ?? (event === 'enter' ? `You arrived at ${e.place}` : `You left ${e.place}`),
        categoryIdentifier: 'reminder',
        data: { reminderId: e.reminderId },
      },
      trigger: null,
    });
    index[id] = { ...e, lastFiredAt: now.getTime() };
    await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index));
  });
}

export type LocPerm = 'granted' | 'foreground' | 'denied' | 'unsupported';

// Prominent disclosure shown BEFORE the system background-location prompt. Google Play and Apple both require
// an in-app explanation of what background location is used for. Returns true if the user agrees to continue.
function discloseBackgroundLocation(): Promise<boolean> {
  return new Promise((resolve) =>
    Alert.alert(
      'Location in the background',
      'Never Forget AI uses your location even when the app is closed, only to notice when you arrive at or leave places you saved, so it can show your reminders.\n\nYour location is checked on your phone. It is not uploaded, sold or shared. You can pause any place, or turn this off in Settings, at any time.',
      [{ text: 'No thanks', style: 'cancel', onPress: () => resolve(false) }, { text: 'Continue', onPress: () => resolve(true) }],
      { cancelable: false },
    ));
}

export async function locationPermission(ask = false): Promise<LocPerm> {
  if (Platform.OS === 'web') return 'unsupported';
  let fg = await Location.getForegroundPermissionsAsync();
  if (!fg.granted && ask && fg.canAskAgain) fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) return 'denied';
  let bg = await Location.getBackgroundPermissionsAsync();
  if (!bg.granted && ask && bg.canAskAgain && (await discloseBackgroundLocation())) bg = await Location.requestBackgroundPermissionsAsync();
  return bg.granted ? 'granted' : 'foreground';
}

export async function currentPosition() {
  const p = await locationPermission(true);
  if (p === 'denied' || p === 'unsupported') throw new Error('Location permission is off. Enable it in Settings, or search for the place instead.');
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
}

export async function searchPlace(q: string) {
  const res = await Location.geocodeAsync(q); // on-device geocoder: Apple or Google, no extra key
  const out = [];
  for (const r of res.slice(0, 5)) {
    let label = q;
    try {
      const [a] = await Location.reverseGeocodeAsync({ latitude: r.latitude, longitude: r.longitude });
      if (a) label = [a.name, a.street, a.city].filter(Boolean).join(', ');
    } catch {}
    out.push({ latitude: r.latitude, longitude: r.longitude, label });
  }
  return out;
}

// Rebuild the set of monitored regions from the database. Call after any change and on app start.
export async function syncGeofences(): Promise<{ monitored: number; skipped: number }> {
  if (Platform.OS === 'web') return { monitored: 0, skipped: 0 };
  const { data, error } = await supabase
    .from('geofences')
    .select('id, radius_m, trigger_on, active_days, active_from, active_to, paused, reminders!inner(id,title,notes,status), locations!inner(name,latitude,longitude)')
    .eq('paused', false)
    .eq('reminders.status', 'pending');
  if (error) throw error;

  const old = await loadIndex();
  const rows = (data ?? []).map((g: any) => ({ ...g, latitude: g.locations.latitude, longitude: g.locations.longitude }));

  let from = null as { latitude: number; longitude: number } | null;
  try { const last = await Location.getLastKnownPositionAsync(); if (last) from = last.coords; } catch {}
  const chosen = pickNearest(rows, from, MAX_REGIONS);

  const index: Index = {};
  for (const g of chosen) {
    index[g.id] = {
      on: g.trigger_on, days: g.active_days, from: g.active_from, to: g.active_to,
      lastFiredAt: old[g.id]?.lastFiredAt ?? null,
      title: g.reminders.title, notes: g.reminders.notes, reminderId: g.reminders.id, place: g.locations.name,
    };
  }
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index));

  const started = await Location.hasStartedGeofencingAsync(GEO_TASK).catch(() => false);
  if (chosen.length === 0) {
    if (started) await Location.stopGeofencingAsync(GEO_TASK);
    return { monitored: 0, skipped: 0 };
  }
  if ((await locationPermission(false)) !== 'granted') return { monitored: 0, skipped: rows.length };

  await Location.startGeofencingAsync(GEO_TASK, chosen.map((g: any) => ({
    identifier: g.id, latitude: g.latitude, longitude: g.longitude, radius: g.radius_m,
    notifyOnEnter: g.trigger_on === 'arrive', notifyOnExit: g.trigger_on === 'leave',
  })));
  return { monitored: chosen.length, skipped: rows.length - chosen.length };
}

export type PlaceReminder = {
  id: string; radius_m: number; trigger_on: 'arrive' | 'leave'; active_days: number[] | null; active_from: string | null; active_to: string | null; paused: boolean;
  reminders: { id: string; title: string; status: string };
  locations: { id: string; name: string; latitude: number; longitude: number };
};

export async function listPlaceReminders(): Promise<PlaceReminder[]> {
  const { data, error } = await supabase
    .from('geofences')
    .select('id, radius_m, trigger_on, active_days, active_from, active_to, paused, reminders!inner(id,title,status), locations!inner(id,name,latitude,longitude)')
    .eq('reminders.status', 'pending')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as any;
}

export async function listSavedPlaces() {
  const { data } = await supabase.from('locations').select('*').order('is_favorite', { ascending: false }).order('created_at', { ascending: false });
  return data ?? [];
}

export async function setPaused(geofenceId: string, paused: boolean) {
  const { error } = await supabase.from('geofences').update({ paused }).eq('id', geofenceId);
  if (error) throw error;
  await syncGeofences();
}
