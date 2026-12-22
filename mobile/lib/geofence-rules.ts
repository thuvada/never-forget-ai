// Pure rules for when a geofence event may notify. Tested in geofence-rules.test.ts.
export type GeoRule = {
  on: 'arrive' | 'leave';
  days: number[] | null;   // 0=Sun..6=Sat, null = every day
  from: string | null;     // "HH:MM" or "HH:MM:SS"
  to: string | null;
  lastFiredAt?: number | null;
};

export const COOLDOWN_MS = 6 * 3600 * 1000; // stops repeated alerts while hovering at a boundary

const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

export function inWindow(rule: GeoRule, now: Date): boolean {
  if (rule.days && rule.days.length && !rule.days.includes(now.getDay())) return false;
  if (rule.from && rule.to) {
    const n = now.getHours() * 60 + now.getMinutes(), a = mins(rule.from), b = mins(rule.to);
    return a <= b ? n >= a && n <= b : n >= a || n <= b; // supports windows past midnight
  }
  return true;
}

export function shouldFire(rule: GeoRule, event: 'enter' | 'exit', now: Date): boolean {
  if ((rule.on === 'arrive') !== (event === 'enter')) return false;
  if (!inWindow(rule, now)) return false;
  if (rule.lastFiredAt && now.getTime() - rule.lastFiredAt < COOLDOWN_MS) return false;
  return true;
}

// iOS monitors at most 20 regions per app, Android about 100. Keep the nearest ones.
export function pickNearest<T extends { latitude: number; longitude: number }>(items: T[], from: { latitude: number; longitude: number } | null, max: number): T[] {
  if (!from || items.length <= max) return items.slice(0, max);
  const d = (a: T) => (a.latitude - from.latitude) ** 2 + ((a.longitude - from.longitude) * Math.cos((from.latitude * Math.PI) / 180)) ** 2;
  return [...items].sort((x, y) => d(x) - d(y)).slice(0, max);
}
