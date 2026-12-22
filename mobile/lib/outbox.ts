import AsyncStorage from '@react-native-async-storage/async-storage';
import { cancelFor, scheduleFor } from './notifications';
import { createReminder, type NewReminder, type Reminder } from './reminders';
import type { Rule } from './recurrence';

// Offline queue for new reminders. The reminder still notifies on time (a local notification is scheduled right away),
// and is uploaded when the network returns. Only plain time reminders are queued.
const KEY = 'outbox:v1';
type Item = { tempId: string; title: string; notes?: string; categoryName?: string; dueISO: string; allDay: boolean; priority: 'low' | 'normal' | 'high'; recurrence: Rule | null; source: 'manual' | 'ai'; originalText?: string; attempts: number };

export const isNetworkError = (e: any) => /network|fetch|offline|timed? ?out|failed to connect/i.test(String(e?.message ?? e));

const load = async (): Promise<Item[]> => { try { return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]'); } catch { return []; } };
const save = (l: Item[]) => AsyncStorage.setItem(KEY, JSON.stringify(l));

export async function outboxCount() { return (await load()).length; }

export async function enqueue(n: NewReminder) {
  if (!n.due) throw new Error('Offline saving needs a date');
  const item: Item = {
    tempId: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, title: n.title, notes: n.notes, categoryName: n.categoryName,
    dueISO: n.due.toISOString(), allDay: !!n.allDay, priority: n.priority ?? 'normal', recurrence: n.recurrence ?? null, source: n.source ?? 'manual', originalText: n.originalText, attempts: 0,
  };
  await save([...(await load()), item]);
  const temp = { id: item.tempId, title: item.title, notes: item.notes ?? null, due_at: item.dueISO, all_day: item.allDay, priority: item.priority, status: 'pending', trigger_type: 'time', snoozed_until: null } as Reminder;
  await scheduleFor(temp).catch(() => {});
}

let flushing = false;
// Returns how many were uploaded. Stops quietly on a network error and tries again later.
export async function flushOutbox(): Promise<number> {
  if (flushing) return 0;
  flushing = true;
  let sent = 0;
  try {
    const list = await load();
    const keep: Item[] = [];
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      try {
        await cancelFor(it.tempId); // createReminder schedules the real notification
        await createReminder({ title: it.title, notes: it.notes, categoryName: it.categoryName, due: new Date(it.dueISO), allDay: it.allDay, priority: it.priority, recurrence: it.recurrence, source: it.source, originalText: it.originalText });
        sent++;
      } catch (e) {
        if (isNetworkError(e)) { keep.push(...list.slice(i)); break; } // offline again: keep this and the rest
        if (it.attempts + 1 < 5) keep.push({ ...it, attempts: it.attempts + 1 });
      }
    }
    await save(keep);
    // Anything still queued must keep its local notification.
    for (const it of keep) await scheduleFor({ id: it.tempId, title: it.title, notes: it.notes ?? null, due_at: it.dueISO, all_day: it.allDay, priority: it.priority, status: 'pending', trigger_type: 'time', snoozed_until: null } as Reminder).catch(() => {});
  } finally { flushing = false; }
  return sent;
}
