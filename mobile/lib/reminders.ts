import { supabase } from './supabase';
import { nextAfter, Rule, type Freq } from './recurrence';
import { cancelFor, scheduleFor } from './notifications';
import { syncGeofences } from './geo';

export type Reminder = {
  id: string;
  title: string;
  notes: string | null;
  category_id: string | null;
  trigger_type: 'time' | 'location' | 'mileage' | 'expiration';
  due_at: string | null;
  all_day: boolean;
  priority: 'low' | 'normal' | 'high';
  status: 'pending' | 'completed' | 'dismissed';
  snoozed_until: string | null;
  recurrence_id: string | null;
  source: 'manual' | 'ai';
  completed_at: string | null;
  source_ref: string | null; // set when generated from a bill, document or vehicle; edit the source instead
  reminder_categories?: { name: string; color: string } | null;
  recurring_schedules?: { freq: Rule['freq']; interval_n: number; by_weekday: number[] | null; by_month_day: number | null; until_date: string | null } | null;
};

export type NewReminder = {
  title: string;
  notes?: string;
  categoryName?: string;
  due?: Date | null;
  allDay?: boolean;
  priority?: Reminder['priority'];
  triggerType?: Reminder['trigger_type'];
  recurrence?: Rule | null;
  source?: 'manual' | 'ai';
  originalText?: string;
  sourceRef?: string; // links generated reminders to a bill, document or vehicle
};

const SELECT = '*, reminder_categories(name,color), recurring_schedules(freq,interval_n,by_weekday,by_month_day,until_date)';

export function ruleOf(r: Reminder): Rule | null {
  const s = r.recurring_schedules;
  return s ? { freq: s.freq, interval: s.interval_n, byWeekday: s.by_weekday, byMonthDay: s.by_month_day, until: s.until_date } : null;
}

export async function listReminders(): Promise<Reminder[]> {
  const { data, error } = await supabase.from('reminders').select(SELECT).order('due_at', { ascending: true, nullsFirst: false });
  if (error) throw error;
  return (data ?? []) as Reminder[];
}

export async function getReminder(id: string): Promise<Reminder | null> {
  const { data } = await supabase.from('reminders').select(SELECT).eq('id', id).maybeSingle();
  return (data as Reminder) ?? null;
}

export async function createReminder(input: NewReminder): Promise<Reminder> {
  const { data: u } = await supabase.auth.getUser();
  const uid = u.user?.id;
  if (!uid) throw new Error('Not signed in');

  let recurrence_id: string | null = null;
  if (input.recurrence) {
    const rule = input.recurrence;
    const { data, error } = await supabase.from('recurring_schedules').insert({
      user_id: uid, freq: rule.freq, interval_n: rule.interval, by_weekday: rule.byWeekday ?? null,
      by_month_day: rule.byMonthDay ?? null, until_date: rule.until ?? null,
    }).select('id').single();
    if (error) throw error;
    recurrence_id = data.id;
  }

  let category_id: string | null = null;
  if (input.categoryName) {
    const { data } = await supabase.from('reminder_categories').select('id').eq('name', input.categoryName).maybeSingle();
    category_id = data?.id ?? null;
  }

  const { data, error } = await supabase.from('reminders').insert({
    user_id: uid, title: input.title.trim(), notes: input.notes ?? null, category_id,
    trigger_type: input.triggerType ?? 'time', due_at: input.due ? input.due.toISOString() : null,
    all_day: input.allDay ?? false, time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    priority: input.priority ?? 'normal', recurrence_id, source: input.source ?? 'manual', original_text: input.originalText ?? null,
    source_ref: input.sourceRef ?? null,
  }).select(SELECT).single();
  if (error) throw error;
  await scheduleFor(data as Reminder);
  return data as Reminder;
}

export async function updateReminder(id: string, patch: Partial<Pick<Reminder, 'title' | 'notes' | 'due_at' | 'priority' | 'all_day'>>) {
  const { data, error } = await supabase.from('reminders').update(patch).eq('id', id).select(SELECT).single();
  if (error) throw error;
  await scheduleFor(data as Reminder);
  return data as Reminder;
}

export async function completeReminder(r: Reminder) {
  const rule = ruleOf(r);
  if (rule && r.due_at) {
    const next = nextAfter(rule, new Date(r.due_at), new Date());
    if (next) {
      // Recurring: roll to the next occurrence, keep it pending.
      return updateReminder(r.id, { due_at: next.toISOString() }).then(async (x) => {
        await supabase.from('reminders').update({ snoozed_until: null }).eq('id', r.id);
        return x;
      });
    }
  }
  await cancelFor(r.id);
  const { error } = await supabase.from('reminders').update({ status: 'completed', completed_at: new Date().toISOString(), snoozed_until: null }).eq('id', r.id);
  if (error) throw error;
  if (r.trigger_type === 'location') await syncGeofences();
}

export async function dismissReminder(r: Reminder) {
  await cancelFor(r.id);
  const { error } = await supabase.from('reminders').update({ status: 'dismissed' }).eq('id', r.id);
  if (error) throw error;
  if (r.trigger_type === 'location') await syncGeofences();
}

export async function snoozeReminder(r: Reminder, minutes: number) {
  const until = new Date(Date.now() + minutes * 60000).toISOString();
  const { data, error } = await supabase.from('reminders').update({ snoozed_until: until }).eq('id', r.id).select(SELECT).single();
  if (error) throw error;
  await scheduleFor(data as Reminder);
}

export async function deleteReminder(id: string) {
  await cancelFor(id);
  const { error } = await supabase.from('reminders').delete().eq('id', id);
  if (error) throw error;
  await syncGeofences().catch(() => {});
}

// Remove every reminder generated for a bill, document or vehicle, cancelling their notifications first.
export async function deleteBySourceRef(ref: string, prefix = false) {
  const q = supabase.from('reminders').select('id');
  const { data } = await (prefix ? q.like('source_ref', `${ref}%`) : q.eq('source_ref', ref));
  for (const r of data ?? []) await cancelFor(r.id);
  const del = supabase.from('reminders').delete();
  await (prefix ? del.like('source_ref', `${ref}%`) : del.eq('source_ref', ref));
}

// ---- grouping helpers for the dashboard ----
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export function bucket(reminders: Reminder[], now = new Date()) {
  const today0 = startOfDay(now).getTime();
  const tomorrow0 = today0 + 86400000;
  const pending = reminders.filter((r) => r.status === 'pending');
  const at = (r: Reminder) => (r.due_at ? new Date(r.due_at).getTime() : null);
  return {
    overdue: pending.filter((r) => { const t = at(r); return t !== null && (r.all_day ? t < today0 : t < now.getTime()) && !(t >= today0 && r.all_day); }),
    today: pending.filter((r) => { const t = at(r); return t !== null && t >= today0 && t < tomorrow0 && !(!r.all_day && t < now.getTime()); }),
    upcoming: pending.filter((r) => { const t = at(r); return t !== null && t >= tomorrow0; }),
    undated: pending.filter((r) => r.due_at === null),
    completed: reminders.filter((r) => r.status === 'completed'),
  };
}

export type Edits = { title: string; notes: string | null; due: Date | null; allDay: boolean; priority: Reminder['priority']; categoryName: string; repeat: Freq | null };

// Full edit of a time reminder: fields, category and repeat rule. Replaces the repeat schedule when its type changes.
export async function saveEdits(r: Reminder, e: Edits): Promise<Reminder> {
  const { data: u } = await supabase.auth.getUser();
  const uid = u.user?.id;
  if (!uid) throw new Error('Not signed in');

  let recurrence_id: string | null = r.recurrence_id;
  const oldId = r.recurrence_id;
  if (e.repeat === null) {
    recurrence_id = null;
  } else if (!(r.recurring_schedules && r.recurring_schedules.freq === e.repeat && oldId)) {
    const { data, error } = await supabase.from('recurring_schedules').insert({
      user_id: uid, freq: e.repeat, interval_n: 1, by_month_day: e.repeat === 'monthly' && e.due ? e.due.getDate() : null,
    }).select('id').single();
    if (error) throw error;
    recurrence_id = data.id;
  }

  const { data: cat } = await supabase.from('reminder_categories').select('id').eq('name', e.categoryName).maybeSingle();
  const { data, error } = await supabase.from('reminders').update({
    title: e.title.trim(), notes: e.notes, due_at: e.due ? e.due.toISOString() : null, all_day: e.allDay, priority: e.priority,
    category_id: cat?.id ?? r.category_id, recurrence_id, snoozed_until: null,
  }).eq('id', r.id).select(SELECT).single();
  if (error) throw error;
  if (oldId && oldId !== recurrence_id) await supabase.from('recurring_schedules').delete().eq('id', oldId);
  await scheduleFor(data as Reminder);
  return data as Reminder;
}

// A repeating reminder that was ignored for more than a day moves to its next future occurrence, so the series never stalls.
// Reminders in the last 24 hours stay put and show as overdue.
export async function rollMissed(items: Reminder[], now = new Date()): Promise<Reminder[]> {
  const out: Reminder[] = [];
  for (const r of items) {
    const rule = ruleOf(r);
    const stale = r.status === 'pending' && r.due_at && rule && new Date(r.due_at).getTime() < now.getTime() - 86400000
      && !(r.snoozed_until && new Date(r.snoozed_until) > now);
    if (!stale) { out.push(r); continue; }
    const next = nextAfter(rule!, new Date(r.due_at!), now);
    if (!next) { out.push(r); continue; }
    const { error } = await supabase.from('reminders').update({ due_at: next.toISOString(), snoozed_until: null }).eq('id', r.id);
    out.push(error ? r : { ...r, due_at: next.toISOString(), snoozed_until: null });
  }
  return out;
}
