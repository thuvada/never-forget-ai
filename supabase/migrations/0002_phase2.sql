-- Phase 2: link generated reminders to their source, bill payment history, private document storage.

-- Lets a bill, document or vehicle find and replace the reminders it generated ("bill:<id>", "doc:<id>", "veh:<id>:registration").
alter table reminders add column if not exists source_ref text;
create index if not exists reminders_source_ref on reminders (user_id, source_ref);

-- Mileage reminders: heads-up distance is user configurable; last_notified_for stops repeat alerts for the same due mileage.
alter table vehicle_reminders add column if not exists lead_miles int not null default 300 check (lead_miles >= 0);
alter table vehicle_reminders add column if not exists last_notified_for int;

-- Payment history
create table if not exists bill_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  bill_id uuid not null references bills(id) on delete cascade,
  due_date date not null,
  paid_on date not null default current_date,
  amount_cents int,
  created_at timestamptz not null default now()
);
alter table bill_payments enable row level security;
create policy "own rows" on bill_payments for all using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table documents add column if not exists file_name text;
alter table documents add column if not exists mime_type text;

-- Private bucket; each user can only touch files under a folder named with their own user id.
insert into storage.buckets (id, name, public) values ('documents', 'documents', false) on conflict (id) do nothing;
create policy "documents read own" on storage.objects for select using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documents insert own" on storage.objects for insert with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documents update own" on storage.objects for update using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documents delete own" on storage.objects for delete using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
