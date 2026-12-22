import { supabase } from './supabase';
import { createReminder, deleteBySourceRef } from './reminders';
import { addMonths, MileageRule, shouldNotify, nextDueMileage } from './mileage';
import { atHour, ymd, parseYmd } from './dates';

export type Vehicle = {
  id: string; make: string; model: string; year: number | null; license_plate: string | null; vin: string | null;
  current_mileage: number | null; purchase_date: string | null; insurance_provider: string | null;
  registration_expires: string | null; inspection_expires: string | null;
};
export type VehicleReminder = MileageRule & { id: string; vehicle_id: string; service_type: string; interval_months: number | null; last_service_date: string | null };
export type ServiceRecord = { id: string; service_type: string; serviced_on: string; mileage: number | null; cost_cents: number | null; notes: string | null };

// Matches the list in the product brief. Intervals are never prefilled: the user sets them from their owner's manual.
export const SERVICE_TYPES = [
  'Oil change', 'Tire rotation', 'Tire replacement', 'Brake inspection', 'Battery replacement', 'Engine air filter',
  'Cabin air filter', 'Transmission service', 'Coolant service', 'Vehicle inspection', 'Registration renewal', 'Insurance renewal', 'Emissions test',
];

export const vehicleName = (v: Vehicle) => [v.year, v.make, v.model].filter(Boolean).join(' ');

export async function listVehicles(): Promise<Vehicle[]> {
  const { data, error } = await supabase.from('vehicles').select('*').order('created_at');
  if (error) throw error;
  return (data ?? []) as Vehicle[];
}
export async function getVehicle(id: string) {
  const { data } = await supabase.from('vehicles').select('*').eq('id', id).maybeSingle();
  return data as Vehicle | null;
}
export async function listVehicleReminders(vehicleId: string): Promise<VehicleReminder[]> {
  const { data } = await supabase.from('vehicle_reminders').select('*').eq('vehicle_id', vehicleId).order('created_at');
  return (data ?? []) as VehicleReminder[];
}
export async function listService(vehicleId: string): Promise<ServiceRecord[]> {
  const { data } = await supabase.from('vehicle_service_records').select('*').eq('vehicle_id', vehicleId).order('serviced_on', { ascending: false });
  return (data ?? []) as ServiceRecord[];
}

async function uid() {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error('Not signed in');
  return data.user.id;
}

// Registration and inspection expiry: 30 days, 7 days and the day itself.
export async function syncExpiryReminders(v: Vehicle) {
  const jobs: [string, string | null, string][] = [
    ['registration', v.registration_expires, 'Registration'], ['inspection', v.inspection_expires, 'Inspection'],
  ];
  for (const [key, date, label] of jobs) {
    const ref = `veh:${v.id}:${key}`;
    await deleteBySourceRef(ref);
    if (!date) continue;
    for (const d of [30, 7, 0]) {
      const when = atHour(date, d);
      if (when.getTime() <= Date.now()) continue;
      await createReminder({ title: d === 0 ? `${label} expires today: ${vehicleName(v)}` : `${label} expires in ${d} days: ${vehicleName(v)}`, due: when, categoryName: 'Vehicle', sourceRef: ref });
    }
  }
}

export async function saveVehicle(input: Omit<Vehicle, 'id'>, id?: string): Promise<Vehicle> {
  const user_id = await uid();
  const q = id
    ? supabase.from('vehicles').update(input).eq('id', id)
    : supabase.from('vehicles').insert({ ...input, user_id });
  const { data, error } = await q.select('*').single();
  if (error) throw error;
  await syncExpiryReminders(data as Vehicle);
  return data as Vehicle;
}

export async function deleteVehicle(v: Vehicle) {
  await deleteBySourceRef(`veh:${v.id}`, true);
  const { error } = await supabase.from('vehicles').delete().eq('id', v.id);
  if (error) throw error;
}

export async function addServiceInterval(vehicleId: string, service_type: string, interval_miles: number | null, interval_months: number | null, lead_miles: number, lastMileage: number | null, lastDate: string | null) {
  if (!interval_miles && !interval_months) throw new Error('Enter how often this is due, in miles, months, or both.');
  const user_id = await uid();
  const { data, error } = await supabase.from('vehicle_reminders').insert({
    user_id, vehicle_id: vehicleId, service_type, interval_miles, interval_months, lead_miles,
    last_service_mileage: lastMileage, last_service_date: lastDate,
  }).select('*').single();
  if (error) throw error;
  const v = await getVehicle(vehicleId);
  if (v) await refreshVehicleReminder(v, data as VehicleReminder);
}

export async function removeServiceInterval(r: VehicleReminder) {
  await deleteBySourceRef(`veh:${r.vehicle_id}:svc:${r.id}`);
  await supabase.from('vehicle_reminders').delete().eq('id', r.id);
}

// Date based part (months) plus the mileage heads-up check for one service interval.
async function refreshVehicleReminder(v: Vehicle, r: VehicleReminder) {
  const ref = `veh:${v.id}:svc:${r.id}`;
  await deleteBySourceRef(ref);
  if (r.interval_months && r.last_service_date) {
    const due = addMonths(r.last_service_date, r.interval_months);
    for (const d of [14, 0]) {
      const when = atHour(due, d);
      if (when.getTime() > Date.now()) await createReminder({ title: d === 0 ? `${r.service_type} due today: ${vehicleName(v)}` : `${r.service_type} due in ${d} days: ${vehicleName(v)}`, due: when, categoryName: 'Vehicle', sourceRef: ref });
    }
  }
  await checkMileage(v, [r]);
}

// Called whenever mileage changes. Fires at most once per due mileage.
export async function checkMileage(v: Vehicle, rules?: VehicleReminder[]) {
  const list = rules ?? (await listVehicleReminders(v.id));
  for (const r of list) {
    if (!shouldNotify(r, v.current_mileage)) continue;
    const due = nextDueMileage(r)!;
    const left = due - (v.current_mileage ?? 0);
    await createReminder({
      title: `${r.service_type} due${left > 0 ? ` in about ${left.toLocaleString()} mi` : ' now'}: ${vehicleName(v)}`,
      notes: `Due at ${due.toLocaleString()} mi. Now ${v.current_mileage?.toLocaleString()} mi.`,
      due: new Date(Date.now() + 10_000), categoryName: 'Vehicle', priority: 'high', sourceRef: `veh:${v.id}:svc:${r.id}`,
    });
    await supabase.from('vehicle_reminders').update({ last_notified_for: due }).eq('id', r.id);
  }
}

export async function updateMileage(v: Vehicle, mileage: number): Promise<Vehicle> {
  if (v.current_mileage != null && mileage < v.current_mileage) throw new Error('That is lower than the current mileage. Check the number.');
  const { data, error } = await supabase.from('vehicles').update({ current_mileage: mileage }).eq('id', v.id).select('*').single();
  if (error) throw error;
  await checkMileage(data as Vehicle);
  return data as Vehicle;
}

export async function addServiceRecord(v: Vehicle, rec: { service_type: string; serviced_on: Date; mileage: number | null; cost_cents: number | null; notes: string | null }) {
  const user_id = await uid();
  const day = ymd(rec.serviced_on);
  const { error } = await supabase.from('vehicle_service_records').insert({ user_id, vehicle_id: v.id, ...rec, serviced_on: day });
  if (error) throw error;

  let vehicle = v;
  if (rec.mileage != null && (v.current_mileage ?? 0) < rec.mileage) {
    const { data } = await supabase.from('vehicles').update({ current_mileage: rec.mileage }).eq('id', v.id).select('*').single();
    if (data) vehicle = data as Vehicle;
  }
  // Reset any matching interval so the next due mileage and date are recalculated from this service.
  const rules = (await listVehicleReminders(v.id)).filter((r) => r.service_type === rec.service_type);
  for (const r of rules) {
    const { data } = await supabase.from('vehicle_reminders')
      .update({ last_service_mileage: rec.mileage ?? r.last_service_mileage, last_service_date: day, last_notified_for: null })
      .eq('id', r.id).select('*').single();
    if (data) await refreshVehicleReminder(vehicle, data as VehicleReminder);
  }
}

export const toYmd = (d: Date | null) => (d ? ymd(d) : null);
export const fromYmd = (s: string | null) => (s ? parseYmd(s) : null);
