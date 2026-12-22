import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { listReminders, rollMissed, type Reminder } from './reminders';
import { syncAll } from './notifications';
import { flushOutbox, outboxCount } from './outbox';

export function useReminders() {
  const [items, setItems] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(0); // reminders saved offline that have not uploaded yet

  const refresh = useCallback(async () => {
    try {
      await flushOutbox().catch(() => {});
      setWaiting(await outboxCount());
      const data = await rollMissed(await listReminders());
      setItems(data);
      setError(null);
      syncAll(data).catch(() => {});
    } catch (e: any) {
      setError(/network|fetch/i.test(String(e?.message)) ? 'You are offline. Showing nothing new until you reconnect.' : e?.message ?? 'Could not load reminders');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
  useEffect(() => { refresh(); }, [refresh]);
  return { items, loading, error, refresh, waiting };
}
