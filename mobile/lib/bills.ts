import { supabase } from './supabase';
import { createReminder, deleteBySourceRef } from './reminders';
import { nextOccurrence, type Freq } from './recurrence';
import { atHour, parseYmd, ymd, money } from './dates';

export const BILL_KINDS = ['Credit card', 'Electricity', 'Water', 'Gas', 'Internet', 'Phone', 'Rent', 'Mortgage', 'Insurance', 'Loan', 'Subscription', 'Other'];

export type Bill = {
  id: string; name: string; kind: string; amount_cents: number | null; currency: string; due_date: string;
  recurrence_id: string | null; remind_days_before: number[]; status: 'unpaid' | 'paid'; paid_at: string | null;
  recurring_schedules?: { freq: Freq; interval_n: number; by_month_day: number | null } | null;
};
export type Payment = { id: string; due_date: string; paid_on: string; amount_cents: number | null };

const SELECT = '*, recurring_schedules(freq,interval_n,by_month_day)';

async function uid() {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error('Not signed in');
  return data.user.id;
}

export async function listBills(): Promise<Bill[]> {
  const { data, error } = await supabase.from('bills').select(SELECT).order('due_date');
  if (error) throw error;
  return (data ?? []) as Bill[];
}
export async function listPayments(billId: string): Promise<Payment[]> {
  const { data } = await supabase.from('bill_payments').select('id,due_date,paid_on,amount_cents').eq('bill_id', billId).order('paid_on', { ascending: false });
  return (data ?? []) as Payment[];
}

// 7, 3 and 1 days before by default (user can change per bill), plus the due day itself. Never pays anything.
export async function syncBillReminders(b: Bill) {
  const ref = `bill:${b.id}`;
  await deleteBySourceRef(ref);
  if (b.status === 'paid') return;
  const offsets = [...new Set([...b.remind_days_before, 0])].sort((a, c) => c - a);
  for (const d of offsets) {
    const when = atHour(b.due_date, d);
    if (when.getTime() <= Date.now()) continue;
    const amt = b.amount_cents != null ? ` (${money(b.amount_cents, b.currency)})` : '';
    await createReminder({ title: d === 0 ? `${b.name} is due today${amt}` : `${b.name} due in ${d} day${d === 1 ? '' : 's'}${amt}`, due: when, categoryName: 'Bills', priority: d <= 1 ? 'high' : 'normal', sourceRef: ref });
  }
}

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR', 'LKR'];

export async function addBill(i: { name: string; kind: string; amount_cents: number | null; currency: string; due: Date; repeat: Freq | null; days: number[] }) {
  const user_id = await uid();
  let recurrence_id: string | null = null;
  if (i.repeat) {
    const { data, error } = await supabase.from('recurring_schedules').insert({ user_id, freq: i.repeat, interval_n: 1, by_month_day: i.repeat === 'monthly' ? i.due.getDate() : null }).select('id').single();
    if (error) throw error;
    recurrence_id = data.id;
  }
  const { data, error } = await supabase.from('bills').insert({
    user_id, name: i.name.trim(), kind: i.kind, amount_cents: i.amount_cents, currency: i.currency, due_date: ymd(i.due), recurrence_id, remind_days_before: i.days,
  }).select(SELECT).single();
  if (error) throw error;
  await syncBillReminders(data as Bill);
  return data as Bill;
}

// Marking paid only records it. It never moves money. Recurring bills roll to the next due date.
export async function markPaid(b: Bill) {
  const user_id = await uid();
  await supabase.from('bill_payments').insert({ user_id, bill_id: b.id, due_date: b.due_date, amount_cents: b.amount_cents });
  const s = b.recurring_schedules;
  let patch: Record<string, unknown> = { status: 'paid', paid_at: new Date().toISOString() };
  if (s) {
    const cur = parseYmd(b.due_date);
    const next = nextOccurrence({ freq: s.freq, interval: s.interval_n, byMonthDay: s.freq === 'monthly' ? s.by_month_day ?? cur.getDate() : null }, cur); // keeps the original day (31st stays 31st after a short month)
    if (next) patch = { status: 'unpaid', paid_at: null, due_date: ymd(next) };
  }
  const { data, error } = await supabase.from('bills').update(patch).eq('id', b.id).select(SELECT).single();
  if (error) throw error;
  await syncBillReminders(data as Bill);
}

export async function markUnpaid(b: Bill) {
  const { data, error } = await supabase.from('bills').update({ status: 'unpaid', paid_at: null }).eq('id', b.id).select(SELECT).single();
  if (error) throw error;
  await syncBillReminders(data as Bill);
}

export async function deleteBill(b: Bill) {
  await deleteBySourceRef(`bill:${b.id}`);
  const { error } = await supabase.from('bills').delete().eq('id', b.id);
  if (error) throw error;
}
