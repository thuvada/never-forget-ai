import { useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Btn, Chip, Field, Label, Row, Screen } from '@/components/ui';
import { DateField } from '@/components/DateField';
import { addBill, BILL_KINDS, CURRENCIES } from '@/lib/bills';
import { toCents } from '@/lib/dates';
import type { Freq } from '@/lib/recurrence';

export default function NewBill() {
  const router = useRouter();
  const [kind, setKind] = useState('Credit card');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(() => (Intl.NumberFormat().resolvedOptions().locale.endsWith('GB') ? 'GBP' : 'USD'));
  const [due, setDue] = useState<Date | null>(null);
  const [repeat, setRepeat] = useState<Freq | null>('monthly');
  const [days, setDays] = useState<number[]>([7, 3, 1]);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!due) return;
    setBusy(true);
    try {
      await addBill({ name: name.trim() || kind, kind, amount_cents: amount ? toCents(amount) : null, currency, due, repeat, days });
      router.back();
    } catch (e: any) { Alert.alert('Could not save', e.message); } finally { setBusy(false); }
  };
  const toggle = (d: number) => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d]);

  return (
    <Screen title="Add bill">
      <Label>Type</Label>
      <Row>{BILL_KINDS.map((k) => <Chip key={k} label={k} on={kind === k} onPress={() => setKind(k)} />)}</Row>
      <Field label="Name" placeholder={`${kind} (optional)`} value={name} onChangeText={setName} />
      <Label>Currency</Label>
      <Row>{CURRENCIES.map((c) => <Chip key={c} label={c} on={currency === c} onPress={() => setCurrency(c)} />)}</Row>
      <Field label="Amount (optional)" placeholder="112.40" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
      <Label>Next due date</Label>
      <DateField value={due} onChange={setDue} allDay />
      <Label>Repeats</Label>
      <Row>{([[null, 'Never'], ['monthly', 'Monthly'], ['weekly', 'Weekly'], ['yearly', 'Yearly']] as [Freq | null, string][]).map(([f, l]) => <Chip key={l} label={l} on={repeat === f} onPress={() => setRepeat(f)} />)}</Row>
      <Label>Remind me before the due date</Label>
      <Row>{[7, 3, 1].map((d) => <Chip key={d} label={`${d} day${d > 1 ? 's' : ''}`} on={days.includes(d)} onPress={() => toggle(d)} />)}</Row>
      <Btn title={busy ? 'Saving…' : 'Save bill'} onPress={save} disabled={busy || !due} />
    </Screen>
  );
}
