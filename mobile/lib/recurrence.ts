export type Freq = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type Rule = {
  freq: Freq;
  interval: number;
  byWeekday?: number[] | null; // 0=Sun..6=Sat
  byMonthDay?: number | null;
  until?: string | null; // YYYY-MM-DD
};

const daysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate();

// Setting y/m/d/h/min via the local Date constructor keeps wall-clock time stable across DST.
function withDate(base: Date, y: number, m: number, d: number): Date {
  const dd = Math.min(d, daysInMonth(y, m));
  return new Date(y, m, dd, base.getHours(), base.getMinutes(), 0, 0);
}

// Day offsets must roll over month ends (no clamping); the Date constructor handles overflow.
function addDays(base: Date, n: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + n, base.getHours(), base.getMinutes(), 0, 0);
}

const dayIndex = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);

export function nextOccurrence(rule: Rule, current: Date): Date | null {
  let next: Date;
  const n = Math.max(1, rule.interval || 1);
  switch (rule.freq) {
    case 'daily':
      next = addDays(current, n);
      break;
    case 'weekly': {
      const days = rule.byWeekday?.length ? [...rule.byWeekday] : [current.getDay()];
      const weekStart = dayIndex(current) - current.getDay();
      let found: Date | null = null;
      for (let i = 1; i <= 7 * n + 7 && !found; i++) {
        const c = addDays(current, i);
        const weeksApart = Math.floor((dayIndex(c) - c.getDay() - weekStart) / 7);
        if (weeksApart % n === 0 && days.includes(c.getDay())) found = c;
      }
      if (!found) return null;
      next = found;
      break;
    }
    case 'monthly': {
      const day = rule.byMonthDay ?? current.getDate();
      const total = current.getFullYear() * 12 + current.getMonth() + n;
      next = withDate(current, Math.floor(total / 12), total % 12, day);
      break;
    }
    case 'yearly': {
      const day = rule.byMonthDay ?? current.getDate();
      next = withDate(current, current.getFullYear() + n, current.getMonth(), day);
      break;
    }
  }
  if (rule.until) {
    const end = new Date(`${rule.until}T23:59:59`);
    if (next > end) return null;
  }
  return next;
}

// First occurrence strictly after `after`, advancing from `start` (used to skip missed occurrences).
export function nextAfter(rule: Rule, start: Date, after: Date): Date | null {
  let d: Date | null = start;
  let guard = 0;
  while (d && d <= after && guard++ < 5000) d = nextOccurrence(rule, d);
  return d;
}
