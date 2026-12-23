import '@/lib/webAlert';
import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { Platform, View, ActivityIndicator } from 'react-native';
import { useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { initNotifications } from '@/lib/notifications';
import { completeReminder, getReminder, snoozeReminder } from '@/lib/reminders';

import { syncGeofences } from '@/lib/geo'; // also registers the background geofence task at startup
import { AppState } from 'react-native';
import { initLang } from '@/lib/i18n';
import { loadPrefsFromServer } from '@/lib/prefs';
import { flushOutbox } from '@/lib/outbox';

initNotifications();

// Default ON for now (no login screen). Set EXPO_PUBLIC_GUEST_MODE=0 to bring the login page back.
const GUEST_MODE = process.env.EXPO_PUBLIC_GUEST_MODE !== '0';

export default function Root() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session || !GUEST_MODE) return setSession(data.session);
      // Guest mode: a real anonymous Supabase session, so RLS and saving still work without a login screen.
      const { data: g, error } = await supabase.auth.signInAnonymously();
      setSession(error ? null : g.session); // if anonymous sign-in is not enabled, fall back to the login screen
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session === undefined) return;
    const inAuth = segments[0] === '(auth)';
    if (!session && !inAuth) router.replace('/(auth)/login');
    if (session && inAuth) router.replace('/(tabs)');
  }, [session, segments]);

  useEffect(() => { initLang(); }, []);

  // On sign-in and every time the app returns to the foreground: pull settings, upload anything saved offline, refresh geofences.
  useEffect(() => {
    if (!session) return;
    const refresh = () => {
      loadPrefsFromServer().catch(() => {});
      flushOutbox().catch(() => {});
      syncGeofences().catch(() => {});
    };
    refresh();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => sub.remove();
  }, [session]);

  // Notification action buttons (Done / Snooze) work without opening the app.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener(async (resp) => {
      const id = resp.notification.request.content.data?.reminderId as string | undefined;
      if (!id) return;
      const r = await getReminder(id);
      if (!r) return;
      if (resp.actionIdentifier === 'done') await completeReminder(r);
      else if (resp.actionIdentifier === 'snooze15') await snoozeReminder(r, 15);
    });
    return () => sub.remove();
  }, []);

  if (session === undefined) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator /></View>;
  return (<><StatusBar style="auto" /><Stack screenOptions={{ headerShown: false }} /></>);
}
