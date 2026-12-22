// Date-only helpers. Date-only fields (bills, documents, registrations) are stored as YYYY-MM-DD and treated as local calendar days.
const p = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
export const parseYmd = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

export function atHour(dateStr: string, daysBefore: number, hour = 9): Date {
  const d = parseYmd(dateStr);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - daysBefore, hour, 0, 0, 0);
}

export function daysUntil(dateStr: string, now = new Date()): number {
  const a = parseYmd(dateStr).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((a - b) / 86400000);
}

export function expiryStatus(dateStr: string | null | undefined, warnDays = 60): { label: string; tone: 'ok' | 'warn' | 'bad' | 'neutral' } {
  if (!dateStr) return { label: 'No date', tone: 'neutral' };
  const n = daysUntil(dateStr);
  if (n < 0) return { label: `Expired ${-n}d ago`, tone: 'bad' };
  if (n === 0) return { label: 'Expires today', tone: 'bad' };
  if (n <= 30) return { label: `${n} days`, tone: 'bad' };
  if (n <= warnDays) return { label: `${n} days`, tone: 'warn' };
  return { label: 'Valid', tone: 'ok' };
}

export const fmtDate = (s: string) => parseYmd(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
export const money = (cents: number | null | undefined, cur = 'USD') => cents == null ? '' : (cents / 100).toLocaleString(undefined, { style: 'currency', currency: cur });
export const toCents = (s: string) => { const n = parseFloat(s.replace(/[^0-9.]/g, '')); return isNaN(n) ? null : Math.round(n * 100); };
