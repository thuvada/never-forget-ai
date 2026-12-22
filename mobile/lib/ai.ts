import { supabase } from './supabase';
import type { Rule } from './recurrence';

export type Draft = {
  title: string;
  due_local: string | null;
  all_day?: boolean;
  recurrence?: { freq: Rule['freq']; interval: number; by_weekday?: number[]; by_month_day?: number | null } | null;
  category: string;
  trigger_type: 'time' | 'location' | 'mileage' | 'expiration';
  location_text?: string | null;
  missing: string[];
};

// Returns a draft only. Nothing is saved until the user confirms in the UI.
export async function parseReminder(text: string): Promise<Draft> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const n = new Date();
  const p = (x: number) => String(x).padStart(2, '0');
  const now = `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}T${p(n.getHours())}:${p(n.getMinutes())}`;
  const { data, error } = await supabase.functions.invoke('parse-reminder', { body: { text, now, timeZone: tz } });
  if (error) {
    let code = '';
    try { code = (await (error as any).context?.json?.())?.error ?? ''; } catch {}
    if (code === 'consent_required') throw new Error('Turn on "Use AI to understand my reminders" in Profile to use the assistant.');
    if (code === 'limit_reached') throw new Error('You have reached today\'s assistant limit. You can still add reminders by hand, and the limit resets tomorrow.');
    throw new Error('The assistant is unavailable right now. You can still add the reminder manually.');
  }
  if (!data?.draft) throw new Error('The assistant is unavailable right now. You can still add the reminder manually.');
  return data.draft as Draft;
}

export function draftRule(d: Draft): Rule | null {
  const r = d.recurrence;
  return r ? { freq: r.freq, interval: r.interval, byWeekday: r.by_weekday ?? null, byMonthDay: r.by_month_day ?? null } : null;
}
