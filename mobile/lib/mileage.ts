// Pure mileage logic (no I/O) so it can be unit tested. Intervals always come from the user; nothing is assumed.
export type MileageRule = { interval_miles: number | null; last_service_mileage: number | null; lead_miles: number; last_notified_for: number | null };

export const nextDueMileage = (r: MileageRule): number | null =>
  r.interval_miles && r.last_service_mileage != null ? r.last_service_mileage + r.interval_miles : null;

export type MileageState = { due: number | null; remaining: number | null; status: 'unset' | 'ok' | 'soon' | 'overdue' };

export function mileageState(r: MileageRule, current: number | null): MileageState {
  const due = nextDueMileage(r);
  if (due == null || current == null) return { due, remaining: null, status: 'unset' };
  const remaining = due - current;
  return { due, remaining, status: remaining <= 0 ? 'overdue' : remaining <= r.lead_miles ? 'soon' : 'ok' };
}

// True once per due mileage: when the heads-up distance is reached and this due value was not already announced.
export function shouldNotify(r: MileageRule, current: number | null): boolean {
  const s = mileageState(r, current);
  return (s.status === 'soon' || s.status === 'overdue') && s.due !== r.last_notified_for;
}

export function addMonths(dateStr: string, months: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12), nm = total % 12;
  const dim = new Date(ny, nm + 1, 0).getDate();
  return `${ny}-${String(nm + 1).padStart(2, '0')}-${String(Math.min(d, dim)).padStart(2, '0')}`;
}
