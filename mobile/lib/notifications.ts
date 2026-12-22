import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Reminder } from './reminders';
import { getPrefs } from './prefs';
import { computeFireTimes, planSync, type Prefs } from './schedule-rules';

// Core scheduling uses LOCAL notifications, so reminders fire with no network and no AI service.
const isWeb = Platform.OS === 'web';
const idsKey = (id: string) => `nf:${id}`;
const SIGS = 'nf:sigs'; // id -> signature of what is currently scheduled, so unchanged reminders are not rescheduled
const CAP = Platform.OS === 'ios' ? 50 : 400; // iOS allows about 64 pending local notifications per app

export function initNotifications() {
  if (isWeb) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  });
  Notifications.setNotificationCategoryAsync('reminder', [
    { identifier: 'done', buttonTitle: 'Done', options: { opensAppToForeground: false } },
    { identifier: 'snooze15', buttonTitle: 'Snooze 15 min', options: { opensAppToForeground: false } },
  ]);
  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync('reminders', { name: 'Reminders', importance: Notifications.AndroidImportance.HIGH });
    Notifications.setNotificationChannelAsync('reminders-silent', { name: 'Reminders (silent)', importance: Notifications.AndroidImportance.DEFAULT, sound: null });
  }
}

export async function ensurePermission(): Promise<boolean> {
  if (isWeb) return false;
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!cur.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

const loadSigs = async (): Promise<Record<string, string>> => { try { return JSON.parse((await AsyncStorage.getItem(SIGS)) ?? '{}'); } catch { return {}; } };
const saveSigs = (s: Record<string, string>) => AsyncStorage.setItem(SIGS, JSON.stringify(s)).catch(() => {});

const signature = (r: Reminder, p: Prefs) => JSON.stringify([r.due_at, r.snoozed_until, r.status, r.title, r.notes, r.priority, p]);

function times(r: Reminder, p: Prefs) {
  if (r.status !== 'pending' || r.trigger_type !== 'time' || !r.due_at) return [];
  return computeFireTimes(new Date(r.due_at), r.snoozed_until ? new Date(r.snoozed_until) : null, r.priority, p, new Date());
}

async function cancelIds(id: string) {
  const raw = await AsyncStorage.getItem(idsKey(id));
  if (raw) {
    for (const nid of JSON.parse(raw) as string[]) await Notifications.cancelScheduledNotificationAsync(nid).catch(() => {});
    await AsyncStorage.removeItem(idsKey(id));
  }
}

export async function cancelFor(id: string) {
  if (isWeb) return;
  await cancelIds(id);
  const sigs = await loadSigs();
  if (sigs[id]) { delete sigs[id]; await saveSigs(sigs); }
}

async function place(r: Reminder, p: Prefs, ts: Date[]) {
  const ids: string[] = [];
  for (let i = 0; i < ts.length; i++) {
    ids.push(await Notifications.scheduleNotificationAsync({
      content: {
        title: i === 0 ? r.title : `Still to do: ${r.title}`,
        body: r.notes ?? undefined,
        sound: p.sound === 'none' ? false : 'default',
        categoryIdentifier: 'reminder',
        data: { reminderId: r.id },
        ...(Platform.OS === 'android' ? { channelId: p.sound === 'none' ? 'reminders-silent' : 'reminders' } : {}),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: ts[i] },
    }));
  }
  if (ids.length) await AsyncStorage.setItem(idsKey(r.id), JSON.stringify(ids));
}

export async function scheduleFor(r: Reminder): Promise<void> {
  if (isWeb) return;
  const p = await getPrefs();
  await cancelIds(r.id);
  const ts = times(r, p);
  const sigs = await loadSigs();
  if (!ts.length || !(await ensurePermission())) { delete sigs[r.id]; await saveSigs(sigs); return; }
  await place(r, p, ts);
  sigs[r.id] = signature(r, p);
  await saveSigs(sigs);
}

// Call on app start/foreground. Only changed reminders are touched, and only the soonest CAP hold notifications.
export async function syncAll(reminders: Reminder[]) {
  if (isWeb) return;
  const p = await getPrefs();
  const sigs = await loadSigs();
  const byId = new Map(reminders.map((r) => [r.id, r]));
  const items = reminders.map((r) => ({ id: r.id, next: times(r, p)[0]?.getTime() ?? null, sig: signature(r, p) }));
  const plan = planSync(items, sigs, CAP);

  for (const id of plan.toCancel) { await cancelIds(id); delete sigs[id]; }
  if (plan.toSchedule.length && (await ensurePermission())) {
    for (const id of plan.toSchedule) {
      const r = byId.get(id)!;
      await cancelIds(id);
      await place(r, p, times(r, p));
      sigs[id] = items.find((i) => i.id === id)!.sig;
    }
  }
  await saveSigs(sigs);
}
