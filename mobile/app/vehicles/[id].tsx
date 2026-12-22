import { useCallback, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Card, Chip, Field, Label, Pill, Row, Screen } from '@/components/ui';
import { DateField } from '@/components/DateField';
import {
  addServiceInterval, addServiceRecord, deleteVehicle, getVehicle, listService, listVehicleReminders, removeServiceInterval, SERVICE_TYPES, updateMileage, vehicleName,
  type ServiceRecord, type Vehicle, type VehicleReminder,
} from '@/lib/vehicles';
import { mileageState } from '@/lib/mileage';
import { addMonths } from '@/lib/mileage';
import { expiryStatus, fmtDate, money, toCents, ymd } from '@/lib/dates';
import { font, space, useTheme } from '@/lib/theme';

const int = (s: string) => (s.trim() === '' ? null : parseInt(s.replace(/[^0-9]/g, ''), 10));

export default function VehicleDetail() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [v, setV] = useState<Vehicle | null>(null);
  const [rules, setRules] = useState<VehicleReminder[]>([]);
  const [hist, setHist] = useState<ServiceRecord[]>([]);
  const [miles, setMiles] = useState('');
  const [panel, setPanel] = useState<'none' | 'interval' | 'service'>('none');

  // interval form
  const [svc, setSvc] = useState(SERVICE_TYPES[0]);
  const [everyMi, setEveryMi] = useState('');
  const [everyMo, setEveryMo] = useState('');
  const [lead, setLead] = useState('300');
  const [lastMi, setLastMi] = useState('');
  // service form
  const [sDate, setSDate] = useState<Date | null>(new Date());
  const [sMi, setSMi] = useState('');
  const [sCost, setSCost] = useState('');
  const [sNotes, setSNotes] = useState('');

  const load = useCallback(async () => {
    const veh = await getVehicle(id);
    setV(veh);
    if (veh) { setRules(await listVehicleReminders(veh.id)); setHist(await listService(veh.id)); }
  }, [id]);
  useFocusEffect(useCallback(() => { load().catch((e) => Alert.alert('Could not load', e.message)); }, [load]));

  if (!v) return <Screen title="Vehicle"><Text style={{ color: t.sub }}>Loading…</Text></Screen>;
  const run = (fn: () => Promise<unknown>, after?: () => void) => fn().then(() => { after?.(); return load(); }).catch((e) => Alert.alert('Something went wrong', e.message));

  return (
    <Screen title={vehicleName(v)}>
      <Card>
        <Text style={{ color: t.sub, fontSize: font.body }}>{v.license_plate ?? 'No plate'}{v.vin ? ` · VIN ${v.vin}` : ''}</Text>
        <Text style={{ fontSize: 30, fontWeight: '800', color: t.text, marginTop: 6 }}>{v.current_mileage != null ? `${v.current_mileage.toLocaleString()} mi` : 'Mileage not set'}</Text>
        <Field label="Update mileage" placeholder="New odometer reading" keyboardType="number-pad" value={miles} onChangeText={setMiles} />
        <Btn title="Update mileage" secondary disabled={!int(miles)} onPress={() => run(() => updateMileage(v, int(miles)!), () => setMiles(''))} />
      </Card>

      <Card>
        {[['Registration', v.registration_expires], ['Inspection', v.inspection_expires]].map(([label, d]) => {
          const s = expiryStatus(d as string | null);
          return (
            <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 }}>
              <Text style={{ color: t.text, fontSize: font.body }}>{label}{d ? ` · ${fmtDate(d as string)}` : ''}</Text>
              <Pill label={s.label} tone={s.tone} />
            </View>
          );
        })}
        {v.insurance_provider && <Text style={{ color: t.sub, marginTop: 6 }}>Insurance: {v.insurance_provider}</Text>}
      </Card>

      <Text style={{ fontSize: font.h2, fontWeight: '700', color: t.text, marginTop: space.md, marginBottom: space.sm }}>Service reminders</Text>
      {rules.length === 0 && <Text style={{ color: t.sub, fontSize: font.body }}>None yet. Set how often each service is due, using your owner's manual.</Text>}
      {rules.map((r) => {
        const s = mileageState(r, v.current_mileage);
        const dateDue = r.interval_months && r.last_service_date ? addMonths(r.last_service_date, r.interval_months) : null;
        return (
          <Card key={r.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: font.body, fontWeight: '700', color: t.text }}>{r.service_type}</Text>
              {s.status !== 'unset' && <Pill tone={s.status === 'ok' ? 'ok' : s.status === 'soon' ? 'warn' : 'bad'} label={s.status === 'overdue' ? 'Due now' : s.status === 'soon' ? 'Due soon' : 'On track'} />}
            </View>
            <Text style={{ color: t.sub, marginTop: 4 }}>
              {r.interval_miles ? `Every ${r.interval_miles.toLocaleString()} mi` : ''}{r.interval_miles && r.interval_months ? ' or ' : ''}{r.interval_months ? `every ${r.interval_months} months` : ''}
            </Text>
            {s.due != null && <Text style={{ color: t.text, marginTop: 4 }}>Next at {s.due.toLocaleString()} mi{s.remaining != null ? s.remaining > 0 ? ` (${s.remaining.toLocaleString()} to go)` : ` (${(-s.remaining).toLocaleString()} over)` : ''}</Text>}
            {r.interval_miles && r.last_service_mileage == null && <Text style={{ color: '#D97706', marginTop: 4 }}>Add the mileage of the last service to start tracking.</Text>}
            {dateDue && <Text style={{ color: t.text, marginTop: 4 }}>Next by {fmtDate(dateDue)}</Text>}
            <Text onPress={() => Alert.alert('Remove this reminder?', r.service_type, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => run(() => removeServiceInterval(r)) }])} style={{ color: '#DC2626', marginTop: 8 }}>Remove</Text>
          </Card>
        );
      })}

      {panel === 'interval' ? (
        <Card>
          <Label>Service</Label>
          <Row>{SERVICE_TYPES.map((s) => <Chip key={s} label={s} on={svc === s} onPress={() => setSvc(s)} />)}</Row>
          <Field label="Every how many miles" placeholder="e.g. 5000" keyboardType="number-pad" value={everyMi} onChangeText={setEveryMi} />
          <Field label="Or every how many months (counted from today)" placeholder="e.g. 6" keyboardType="number-pad" value={everyMo} onChangeText={setEveryMo} />
          <Field label="Last done at (miles)" keyboardType="number-pad" value={lastMi} onChangeText={setLastMi} />
          <Field label="Warn me this many miles early" keyboardType="number-pad" value={lead} onChangeText={setLead} />
          <Btn title="Save reminder" onPress={() => run(() => addServiceInterval(v.id, svc, int(everyMi), int(everyMo), int(lead) ?? 300, int(lastMi), int(everyMo) ? ymd(new Date()) : null), () => { setPanel('none'); setEveryMi(''); setEveryMo(''); setLastMi(''); })} />
          <Btn title="Cancel" secondary onPress={() => setPanel('none')} />
        </Card>
      ) : <Btn title="Add service reminder" secondary onPress={() => setPanel('interval')} />}

      <Text style={{ fontSize: font.h2, fontWeight: '700', color: t.text, marginTop: space.lg, marginBottom: space.sm }}>Maintenance history</Text>
      {panel === 'service' ? (
        <Card>
          <Label>Service</Label>
          <Row>{SERVICE_TYPES.map((s) => <Chip key={s} label={s} on={svc === s} onPress={() => setSvc(s)} />)}</Row>
          <Label>Date</Label>
          <DateField value={sDate} onChange={setSDate} allDay />
          <Field label="Mileage" keyboardType="number-pad" value={sMi} onChangeText={setSMi} />
          <Field label="Cost (optional)" keyboardType="decimal-pad" value={sCost} onChangeText={setSCost} />
          <Field label="Notes (optional)" value={sNotes} onChangeText={setSNotes} />
          <Btn title="Save service record" disabled={!sDate} onPress={() => run(() => addServiceRecord(v, { service_type: svc, serviced_on: sDate!, mileage: int(sMi), cost_cents: sCost ? toCents(sCost) : null, notes: sNotes.trim() || null }), () => { setPanel('none'); setSMi(''); setSCost(''); setSNotes(''); })} />
          <Btn title="Cancel" secondary onPress={() => setPanel('none')} />
        </Card>
      ) : <Btn title="Record a service" secondary onPress={() => setPanel('service')} />}
      {hist.map((h) => (
        <Card key={h.id} style={{ marginTop: space.sm }}>
          <Text style={{ fontSize: font.body, fontWeight: '600', color: t.text }}>{h.service_type}</Text>
          <Text style={{ color: t.sub }}>{fmtDate(h.serviced_on)}{h.mileage != null ? ` · ${h.mileage.toLocaleString()} mi` : ''}{h.cost_cents != null ? ` · ${money(h.cost_cents)}` : ''}</Text>
          {h.notes ? <Text style={{ color: t.sub }}>{h.notes}</Text> : null}
        </Card>
      ))}

      <Btn danger title="Delete vehicle" onPress={() => Alert.alert('Delete this vehicle?', 'Its history and reminders are removed too.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => deleteVehicle(v).then(() => router.back()).catch((e) => Alert.alert('Could not delete', e.message)) }])} />
    </Screen>
  );
}
