// Pure scheduling rules (no I/O) so they can be unit tested.
export type Prefs = {
  quietStart: string | null; // "HH:MM" local, or null for no quiet hours
  quietEnd: string | null;
  snooze: number[];          // minutes offered in the snooze menu
  followUpMinutes: number;   // gap between follow-ups; 0 disables
  maxFollowUps: number;
  sound: 'default' | 'none';
};

export const DEFAULT_PREFS: Prefs = { quietStart: null, quietEnd: null, snooze: [5, 15, 60], followUpMinutes: 30, maxFollowUps: 1, sound: 'default' };

const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

// Moves a time that falls inside quiet hours to the moment quiet hours end. Handles overnight windows (22:00 to 07:00).
export function shiftOutOfQuiet(d: Date, start: string | null, end: string | null): Date {
  if (!start || !end) return d;
  const a = mins(start), b = mins(end), n = d.getHours() * 60 + d.getMinutes();
  if (a === b) return d;
  const inside = a < b ? n >= a && n < b : n >= a || n < b;
  if (!inside) return d;
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(b / 60), b % 60, 0, 0);
  if (a > b && n >= a) out.setDate(out.getDate() + 1); // evening part of an overnight window ends tomorrow morning
  return out;
}

// Every time a reminder should notify: the due (or snoozed-until) time, then follow-ups. High priority ignores quiet hours.
export function computeFireTimes(due: Date, snoozedUntil: Date | null, priority: 'low' | 'normal' | 'high', prefs: Prefs, now: Date): Date[] {
  const base = snoozedUntil && snoozedUntil > due ? snoozedUntil : due;
  const raw = [base];
  if (prefs.followUpMinutes > 0) for (let i = 1; i <= prefs.maxFollowUps; i++) raw.push(new Date(base.getTime() + prefs.followUpMinutes * 60000 * i));
  const seen = new Set<number>();
  return raw
    .map((t) => (priority === 'high' ? t : shiftOutOfQuiet(t, prefs.quietStart, prefs.quietEnd)))
    .filter((t) => t.getTime() > now.getTime() + 2000 && !seen.has(t.getTime()) && !!seen.add(t.getTime()))
    .sort((x, y) => x.getTime() - y.getTime());
}

export type PlanItem = { id: string; next: number | null; sig: string };

// Decide what to (re)schedule and what to cancel. Only the soonest `cap` reminders hold OS notifications
// (iOS allows about 64 pending per app); unchanged ones are left alone, so opening the app does not reschedule everything.
export function planSync(items: PlanItem[], stored: Record<string, string>, cap: number) {
  const chosen = items.filter((i) => i.next !== null).sort((a, b) => a.next! - b.next!).slice(0, cap);
  const keep = new Set(chosen.map((i) => i.id));
  return {
    toSchedule: chosen.filter((i) => stored[i.id] !== i.sig).map((i) => i.id),
    toCancel: Object.keys(stored).filter((id) => !keep.has(id)),
  };
}
