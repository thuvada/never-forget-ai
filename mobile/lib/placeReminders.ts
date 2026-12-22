import { supabase } from './supabase';
import { createReminder } from './reminders';
import { syncGeofences } from './geo';

export type NewPlaceReminder = {
  title: string;
  notes?: string;
  categoryName?: string;
  place: { id?: string; name: string; latitude: number; longitude: number; kind?: 'home' | 'work' | 'store' | 'other'; favorite?: boolean };
  radius: number;
  triggerOn: 'arrive' | 'leave';
  days: number[] | null;
  from: string | null;
  to: string | null;
};

export async function createPlaceReminder(n: NewPlaceReminder) {
  const { data: u } = await supabase.auth.getUser();
  const uid = u.user?.id;
  if (!uid) throw new Error('Not signed in');

  let locationId = n.place.id;
  if (!locationId) {
    const { data, error } = await supabase.from('locations').insert({
      user_id: uid, name: n.place.name, latitude: n.place.latitude, longitude: n.place.longitude, kind: n.place.kind ?? 'other', is_favorite: !!n.place.favorite,
    }).select('id').single();
    if (error) throw error;
    locationId = data.id;
  }

  const reminder = await createReminder({ title: n.title, notes: n.notes, categoryName: n.categoryName ?? 'General', triggerType: 'location', due: null });
  const { error } = await supabase.from('geofences').insert({
    user_id: uid, reminder_id: reminder.id, location_id: locationId, radius_m: n.radius, trigger_on: n.triggerOn,
    active_days: n.days && n.days.length < 7 ? n.days : null, active_from: n.from, active_to: n.to,
  });
  if (error) { await supabase.from('reminders').delete().eq('id', reminder.id); throw error; }
  return syncGeofences();
}
