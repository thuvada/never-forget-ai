import { useCallback, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Btn, Card, Empty, Pill, Screen } from '@/components/ui';
import { deleteBill, listBills, listPayments, markPaid, markUnpaid, type Bill, type Payment } from '@/lib/bills';
import { daysUntil, fmtDate, money } from '@/lib/dates';
import { font, space, useTheme } from '@/lib/theme';

export default function Bills() {
  const t = useTheme();
  const router = useRouter();
  const [bills, setBills] = useState<Bill[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [pay, setPay] = useState<Payment[]>([]);
  const load = useCallback(() => listBills().then(setBills).catch((e) => Alert.alert('Could not load bills', e.message)), []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const run = (fn: () => Promise<unknown>) => fn().then(load).catch((e) => Alert.alert('Something went wrong', e.message));

  const unpaid = bills.filter((b) => b.status === 'unpaid');
  const paid = bills.filter((b) => b.status === 'paid');
  const week = unpaid.filter((b) => daysUntil(b.due_date) <= 7);
  const weekTotal = week.reduce((s, b) => s + (b.amount_cents ?? 0), 0);

  const toggleHistory = async (b: Bill) => { if (open === b.id) return setOpen(null); setPay(await listPayments(b.id)); setOpen(b.id); };

  const card = (b: Bill) => {
    const n = daysUntil(b.due_date);
    const tone = b.status === 'paid' ? 'ok' : n < 0 ? 'bad' : n <= 3 ? 'warn' : 'neutral';
    const label = b.status === 'paid' ? 'Paid' : n < 0 ? `${-n}d overdue` : n === 0 ? 'Due today' : `In ${n}d`;
    return (
      <Card key={b.id}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: font.body, fontWeight: '700', color: t.text }}>{b.name}</Text>
            <Text style={{ color: t.sub }}>{fmtDate(b.due_date)}{b.amount_cents != null ? ` · ${money(b.amount_cents, b.currency)}` : ''}{b.recurring_schedules ? ` · ${b.recurring_schedules.freq}` : ''}</Text>
          </View>
          <Pill label={label} tone={tone as any} />
        </View>
        <View style={{ flexDirection: 'row', gap: 16, marginTop: space.sm, flexWrap: 'wrap' }}>
          {b.status === 'unpaid'
            ? <Pressable onPress={() => run(() => markPaid(b))}><Text style={{ color: t.accent, fontSize: font.body, fontWeight: '600' }}>Mark paid</Text></Pressable>
            : <Pressable onPress={() => run(() => markUnpaid(b))}><Text style={{ color: t.accent, fontSize: font.body }}>Undo</Text></Pressable>}
          <Pressable onPress={() => toggleHistory(b)}><Text style={{ color: t.accent, fontSize: font.body }}>{open === b.id ? 'Hide history' : 'History'}</Text></Pressable>
          <Pressable onPress={() => Alert.alert('Delete this bill?', b.name, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run(() => deleteBill(b)) }])}><Text style={{ color: '#DC2626', fontSize: font.body }}>Delete</Text></Pressable>
        </View>
        {open === b.id && (pay.length === 0 ? <Text style={{ color: t.sub, marginTop: 8 }}>No payments recorded yet.</Text> : pay.map((p) => <Text key={p.id} style={{ color: t.sub, marginTop: 6 }}>Paid {fmtDate(p.paid_on)} for {fmtDate(p.due_date)}{p.amount_cents != null ? ` · ${money(p.amount_cents)}` : ''}</Text>))}
      </Card>
    );
  };

  return (
    <Screen title="Bills" action={{ label: 'Add', onPress: () => router.push('/bills/new') }}>
      {bills.length === 0 && <Empty text="No bills yet. Add one to get reminders 7, 3 and 1 days before it is due." />}
      {week.length > 0 && (
        <Card style={{ backgroundColor: t.soft }}>
          <Text style={{ fontSize: font.body, fontWeight: '700', color: t.text }}>{week.length} due within 7 days{weekTotal ? ` · ${money(weekTotal)}` : ''}</Text>
        </Card>
      )}
      {unpaid.map(card)}
      {paid.length > 0 && <Text style={{ fontSize: font.h2, fontWeight: '700', color: t.text, marginVertical: space.sm }}>Paid</Text>}
      {paid.map(card)}
      {bills.length > 0 && <Text style={{ color: t.sub, fontSize: font.small, marginTop: space.md }}>Never Forget AI only reminds you. It never pays a bill for you.</Text>}
    </Screen>
  );
}
