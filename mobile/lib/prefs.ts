import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { DEFAULT_PREFS, type Prefs } from './schedule-rules';

const KEY = 'prefs:notifications';
let mem: Prefs | null = null;

const hm = (t: string | null) => (t ? t.slice(0, 5) : null);

// Local cache first so the scheduler works offline; the database copy follows the user across devices.
export async function getPrefs(): Promise<Prefs> {
  if (mem) return mem;
  try { const raw = await AsyncStorage.getItem(KEY); mem = raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : { ...DEFAULT_PREFS }; }
  catch { mem = { ...DEFAULT_PREFS }; }
  return mem!;
}

export async function loadPrefsFromServer(): Promise<Prefs> {
  const { data } = await supabase.from('notification_preferences').select('*').maybeSingle();
  if (data) {
    mem = {
      quietStart: hm(data.quiet_hours_start), quietEnd: hm(data.quiet_hours_end),
      snooze: data.snooze_minutes?.length ? data.snooze_minutes : DEFAULT_PREFS.snooze,
      followUpMinutes: data.follow_up_minutes ?? DEFAULT_PREFS.followUpMinutes,
      maxFollowUps: data.max_follow_ups ?? DEFAULT_PREFS.maxFollowUps,
      sound: data.sound === 'none' ? 'none' : 'default',
    };
    await AsyncStorage.setItem(KEY, JSON.stringify(mem)).catch(() => {});
  }
  return getPrefs();
}

export async function savePrefs(p: Prefs) {
  mem = p;
  await AsyncStorage.setItem(KEY, JSON.stringify(p)).catch(() => {});
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return;
  const { error } = await supabase.from('notification_preferences').upsert({
    user_id: u.user.id, quiet_hours_start: p.quietStart, quiet_hours_end: p.quietEnd, snooze_minutes: p.snooze,
    follow_up_minutes: p.followUpMinutes, max_follow_ups: p.maxFollowUps, sound: p.sound,
  });
  if (error) throw error;
}
