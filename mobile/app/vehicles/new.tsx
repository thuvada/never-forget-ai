import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Btn, Field, Label, Screen } from '@/components/ui';
import { DateField } from '@/components/DateField';
import { saveVehicle } from '@/lib/vehicles';
import { ymd } from '@/lib/dates';
import { useTheme } from '@/lib/theme';

const Optional = ({ label, value, onChange }: { label: string; value: Date | null; onChange: (d: Date | null) => void }) => {
  const t = useTheme();
  return (
    <View>
      <Label>{label}</Label>
      <DateField value={value} onChange={onChange} allDay />
      {value && <Text onPress={() => onChange(null)} style={{ color: t.accent, marginTop: 6 }}>Clear</Text>}
    </View>
  );
};

export default function NewVehicle() {
  const router = useRouter();
  const [f, setF] = useState({ make: '', model: '', year: '', plate: '', vin: '', miles: '', insurer: '' });
  const [purchase, setPurchase] = useState<Date | null>(null);
  const [reg, setReg] = useState<Date | null>(null);
  const [insp, setInsp] = useState<Date | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const num = (s: string) => (s.trim() === '' ? null : parseInt(s.replace(/[^0-9]/g, ''), 10));

  const save = async () => {
    setBusy(true);
    try {
      const v = await saveVehicle({
        make: f.make.trim(), model: f.model.trim(), year: num(f.year), license_plate: f.plate.trim() || null, vin: f.vin.trim() || null,
        current_mileage: num(f.miles), purchase_date: purchase ? ymd(purchase) : null, insurance_provider: f.insurer.trim() || null,
        registration_expires: reg ? ymd(reg) : null, inspection_expires: insp ? ymd(insp) : null,
      });
      router.replace(`/vehicles/${v.id}`);
    } catch (e: any) { Alert.alert('Could not save', e.message); } finally { setBusy(false); }
  };

  return (
    <Screen title="Add vehicle">
      <Field label="Make" placeholder="Honda" value={f.make} onChangeText={set('make')} />
      <Field label="Model" placeholder="CR-V" value={f.model} onChangeText={set('model')} />
      <Field label="Year" placeholder="2021" keyboardType="number-pad" value={f.year} onChangeText={set('year')} />
      <Field label="License plate" autoCapitalize="characters" value={f.plate} onChangeText={set('plate')} />
      <Field label="Current mileage" placeholder="43900" keyboardType="number-pad" value={f.miles} onChangeText={set('miles')} />
      <Field label="VIN (optional)" autoCapitalize="characters" value={f.vin} onChangeText={set('vin')} />
      <Field label="Insurance provider" value={f.insurer} onChangeText={set('insurer')} />
      <Optional label="Purchase date" value={purchase} onChange={setPurchase} />
      <Optional label="Registration expires" value={reg} onChange={setReg} />
      <Optional label="Inspection expires" value={insp} onChange={setInsp} />
      <Btn title={busy ? 'Saving…' : 'Save vehicle'} onPress={save} disabled={busy || !f.make.trim() || !f.model.trim()} />
    </Screen>
  );
}
