-- Hardening: AI consent, per-user AI usage limits.

-- The user must opt in before reminder text is sent to the AI provider. Default is off.
alter table profiles add column if not exists ai_consent boolean not null default false;

-- Daily call counter. No policies on purpose: only the service role (edge function) can read or write it.
create table if not exists ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  calls int not null default 0,
  primary key (user_id, day)
);
alter table ai_usage enable row level security;

create or replace function bump_ai_usage(p_user uuid) returns int
language plpgsql security definer set search_path = public as $$
declare c int;
begin
  insert into ai_usage (user_id, day, calls) values (p_user, current_date, 1)
  on conflict (user_id, day) do update set calls = ai_usage.calls + 1
  returning calls into c;
  return c;
end $$;
revoke all on function bump_ai_usage(uuid) from public, anon, authenticated;
grant execute on function bump_ai_usage(uuid) to service_role;
