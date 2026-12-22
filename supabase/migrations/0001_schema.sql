-- NEVER FORGET AI: core schema. Every table carries user_id and is protected by RLS.
-- "users" is Supabase's auth.users. Family-shared access policies arrive in Phase 3.

create extension if not exists pgcrypto;

create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------- identity ----------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  user_id uuid generated always as (id) stored,
  display_name text,
  time_zone text not null default 'America/New_York',
  locale text not null default 'en',
  plan text not null default 'free' check (plan in ('free','premium','family')),
  location_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- auto-create profile on signup
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1)));
  insert into notification_preferences (user_id) values (new.id);
  insert into reminder_categories (user_id, name, color, icon, is_system)
  select new.id, n, c, i, true from (values
    ('General','#3B82F6','bell'),('Health','#EF4444','heart'),('Bills','#F59E0B','card'),
    ('Vehicle','#6366F1','car'),('Family','#EC4899','people'),('Home','#10B981','home'),
    ('Work','#0EA5E9','briefcase'),('Shopping','#8B5CF6','cart'),('Travel','#14B8A6','airplane'),
    ('Documents','#64748B','document')) as t(n,c,i);
  return new;
end $$;

-- ---------- reminders core ----------
create table reminder_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, color text not null default '#3B82F6', icon text,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table recurring_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  freq text not null check (freq in ('daily','weekly','monthly','yearly')),
  interval_n int not null default 1 check (interval_n >= 1),
  by_weekday int[],            -- 0=Sunday..6=Saturday
  by_month_day int check (by_month_day between 1 and 31),
  until_date date,
  created_at timestamptz not null default now()
);

create table reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(title) between 1 and 300),
  notes text,
  category_id uuid references reminder_categories(id) on delete set null,
  trigger_type text not null default 'time' check (trigger_type in ('time','location','mileage','expiration')),
  due_at timestamptz,
  all_day boolean not null default false,
  time_zone text,
  priority text not null default 'normal' check (priority in ('low','normal','high')),
  status text not null default 'pending' check (status in ('pending','completed','dismissed')),
  snoozed_until timestamptz,
  recurrence_id uuid references recurring_schedules(id) on delete set null,
  source text not null default 'manual' check (source in ('manual','ai')),
  original_text text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reminders_user_due on reminders (user_id, status, due_at);

-- ---------- places ----------
create table locations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, address text, latitude double precision not null, longitude double precision not null,
  is_favorite boolean not null default false, kind text check (kind in ('home','work','store','other')),
  created_at timestamptz not null default now()
);
create table geofences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reminder_id uuid not null references reminders(id) on delete cascade,
  location_id uuid not null references locations(id) on delete cascade,
  radius_m int not null default 150 check (radius_m between 50 and 2000),
  trigger_on text not null default 'arrive' check (trigger_on in ('arrive','leave')),
  active_days int[], active_from time, active_to time,
  paused boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- vehicles ----------
create table vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  make text not null, model text not null, year int, license_plate text, vin text,
  current_mileage int, purchase_date date, insurance_provider text,
  registration_expires date, inspection_expires date,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table vehicle_service_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  vehicle_id uuid not null references vehicles(id) on delete cascade,
  service_type text not null, serviced_on date not null, mileage int, cost_cents int, notes text,
  created_at timestamptz not null default now()
);
create table vehicle_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  vehicle_id uuid not null references vehicles(id) on delete cascade,
  reminder_id uuid references reminders(id) on delete cascade,
  service_type text not null,
  interval_miles int,          -- user configured, never assumed
  interval_months int,
  last_service_mileage int, last_service_date date,
  created_at timestamptz not null default now()
);

-- ---------- bills ----------
create table bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, kind text not null default 'other',
  amount_cents int, currency text not null default 'USD',
  due_date date not null, recurrence_id uuid references recurring_schedules(id) on delete set null,
  remind_days_before int[] not null default '{7,3,1}',
  status text not null default 'unpaid' check (status in ('unpaid','paid')),
  paid_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table payment_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  bill_id uuid not null references bills(id) on delete cascade,
  reminder_id uuid references reminders(id) on delete cascade,
  days_before int not null,
  created_at timestamptz not null default now()
);

-- ---------- family ----------
create table family_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade, -- owner
  name text not null, created_at timestamptz not null default now()
);
create table family_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade, -- inviter/owner
  group_id uuid not null references family_groups(id) on delete cascade,
  member_user_id uuid references auth.users(id) on delete cascade,
  invite_email text,
  role text not null default 'adult' check (role in ('admin','adult','child')),
  status text not null default 'invited' check (status in ('invited','active','removed')),
  created_at timestamptz not null default now()
);
create table shared_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  group_id uuid not null references family_groups(id) on delete cascade,
  reminder_id uuid references reminders(id) on delete cascade,
  assigned_to uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- health ----------
create table medications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, instructions text, schedule_times time[] , recurrence_id uuid references recurring_schedules(id) on delete set null,
  created_at timestamptz not null default now()
);
create table health_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('medication','doctor','dental','eye','checkup','exercise','walking','water','sleep','routine')),
  medication_id uuid references medications(id) on delete cascade,
  reminder_id uuid references reminders(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------- documents ----------
create table documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, kind text not null default 'other',
  issued_on date, storage_path text,   -- private bucket, path prefixed with user_id
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table document_expirations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references documents(id) on delete cascade,
  expires_on date not null, remind_days_before int[] not null default '{180,30,7}',
  reminder_id uuid references reminders(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- home / shopping / work / calendar ----------
create table home_maintenance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task text not null, last_done_on date, recurrence_id uuid references recurring_schedules(id) on delete set null,
  reminder_id uuid references reminders(id) on delete set null, notes text,
  created_at timestamptz not null default now()
);
create table shopping_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, store_location_id uuid references locations(id) on delete set null,
  shared_group_id uuid references family_groups(id) on delete set null,
  created_at timestamptz not null default now()
);
create table shopping_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  list_id uuid not null references shopping_lists(id) on delete cascade,
  name text not null, category text, checked boolean not null default false, recurring boolean not null default false,
  created_at timestamptz not null default now()
);
create table work_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, starts_at timestamptz not null, ends_at timestamptz not null,
  recurrence_id uuid references recurring_schedules(id) on delete set null,
  created_at timestamptz not null default now()
);
create table calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, starts_at timestamptz not null, ends_at timestamptz, all_day boolean not null default false,
  external_provider text, external_id text,   -- dedupe key for Apple/Google sync
  created_at timestamptz not null default now(),
  unique (user_id, external_provider, external_id)
);

-- ---------- notifications / billing / audit ----------
create table notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  sound text not null default 'default',
  quiet_hours_start time, quiet_hours_end time,
  snooze_minutes int[] not null default '{5,15,60}',
  follow_up_minutes int not null default 30,
  max_follow_ups int not null default 2,
  updated_at timestamptz not null default now()
);
create table notification_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reminder_id uuid references reminders(id) on delete set null,
  channel text not null default 'local', status text not null default 'scheduled',
  scheduled_for timestamptz, created_at timestamptz not null default now()
);
create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('premium','family')), store text not null check (store in ('apple','google')),
  store_transaction_id text, status text not null, current_period_end timestamptz,
  verified_at timestamptz, created_at timestamptz not null default now()
);
create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  action text not null, entity text, entity_id uuid, created_at timestamptz not null default now()
);

-- triggers, RLS ------------------------------------------------------------
do $$
declare t text;
begin
  for t in select unnest(array['profiles','reminders','vehicles','bills','documents','notification_preferences']) loop
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;

  for t in select unnest(array[
    'profiles','reminder_categories','recurring_schedules','reminders','locations','geofences','vehicles',
    'vehicle_service_records','vehicle_reminders','bills','payment_reminders','family_groups','family_members',
    'shared_tasks','medications','health_reminders','documents','document_expirations','home_maintenance',
    'shopping_lists','shopping_items','work_schedules','calendar_events','notification_preferences',
    'notification_logs','audit_logs']) loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "own rows" on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- subscriptions: users can read their own; only the server (service role) writes after receipt verification
alter table subscriptions enable row level security;
create policy "read own subscription" on subscriptions for select using (user_id = auth.uid());

-- a user must not be able to upgrade their own plan from the client
create or replace function lock_plan() returns trigger language plpgsql as $$
begin
  if new.plan is distinct from old.plan and coalesce(auth.role(),'') <> 'service_role' then
    new.plan := old.plan;
  end if;
  return new;
end $$;
create trigger profiles_lock_plan before update on profiles for each row execute function lock_plan();

create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();
