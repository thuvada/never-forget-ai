import { listBills } from './bills';
import { listDocuments, expiryOf } from './documents';
import { listVehicles, listVehicleReminders, vehicleName } from './vehicles';
import { mileageState } from './mileage';
import { daysUntil, expiryStatus, money } from './dates';

export type Alert = { key: string; kind: 'bill' | 'document' | 'vehicle'; title: string; detail: string; tone: 'warn' | 'bad'; route: string };

// Dashboard alerts for bills due soon, documents expiring and car maintenance. Each source fails independently.
export async function loadAlerts(): Promise<Alert[]> {
  const out: Alert[] = [];
  const safe = async (fn: () => Promise<void>) => { try { await fn(); } catch {} };

  await safe(async () => {
    for (const b of await listBills()) {
      if (b.status !== 'unpaid') continue;
      const n = daysUntil(b.due_date);
      if (n <= 7) out.push({ key: `b${b.id}`, kind: 'bill', title: b.name, detail: `${n < 0 ? `${-n} days overdue` : n === 0 ? 'Due today' : `Due in ${n} day${n === 1 ? '' : 's'}`}${b.amount_cents != null ? ` · ${money(b.amount_cents, b.currency)}` : ''}`, tone: n <= 1 ? 'bad' : 'warn', route: '/bills' });
    }
  });
  await safe(async () => {
    for (const d of await listDocuments()) {
      const exp = expiryOf(d);
      const s = expiryStatus(exp, 60);
      if (exp && (s.tone === 'warn' || s.tone === 'bad')) out.push({ key: `d${d.id}`, kind: 'document', title: d.name, detail: daysUntil(exp) < 0 ? 'Already expired' : `Expires in ${daysUntil(exp)} days`, tone: s.tone as 'warn' | 'bad', route: '/documents' });
    }
  });
  await safe(async () => {
    for (const v of await listVehicles()) {
      for (const r of await listVehicleReminders(v.id)) {
        const s = mileageState(r, v.current_mileage);
        if (s.status === 'soon' || s.status === 'overdue') out.push({ key: `v${r.id}`, kind: 'vehicle', title: `${r.service_type} · ${vehicleName(v)}`, detail: s.status === 'overdue' ? 'Due now' : `About ${s.remaining!.toLocaleString()} mi to go`, tone: s.status === 'overdue' ? 'bad' : 'warn', route: `/vehicles/${v.id}` });
      }
      for (const [label, d] of [['Registration', v.registration_expires], ['Inspection', v.inspection_expires]] as const) {
        const st = expiryStatus(d, 45);
        if (d && (st.tone === 'warn' || st.tone === 'bad')) out.push({ key: `ve${v.id}${label}`, kind: 'vehicle', title: `${label} · ${vehicleName(v)}`, detail: daysUntil(d) < 0 ? 'Expired' : `Expires in ${daysUntil(d)} days`, tone: st.tone as 'warn' | 'bad', route: `/vehicles/${v.id}` });
      }
    }
  });
  return out.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === 'bad' ? -1 : 1));
}
