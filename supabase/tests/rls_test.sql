-- Row-level security checks. Run against a THROWAWAY database (local `supabase start` or a test project):
--   psql "$DATABASE_URL" -f supabase/tests/rls_test.sql
-- Everything runs in a transaction that is rolled back. Any failed check raises an exception.
-- Not yet run in the environment where this was written: run it once before trusting RLS.
begin;

insert into auth.users (id, email, instance_id, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated');

create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- 1) A can write, B cannot see it
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into reminders (user_id, title) values ('00000000-0000-0000-0000-00000000000a', 'A private reminder');
insert into bills (user_id, name, due_date) values ('00000000-0000-0000-0000-00000000000a', 'A bill', current_date);

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  if (select count(*) from reminders) <> 0 then raise exception 'FAIL: B can read A reminders'; end if;
  if (select count(*) from bills) <> 0 then raise exception 'FAIL: B can read A bills'; end if;
end $$;

-- 2) B cannot insert a row owned by A, nor edit A's row
do $$ begin
  begin
    insert into reminders (user_id, title) values ('00000000-0000-0000-0000-00000000000a', 'spoof');
    raise exception 'FAIL: B inserted a row as A';
  exception when insufficient_privilege or check_violation then null; end;
  update reminders set title = 'hacked' where user_id = '00000000-0000-0000-0000-00000000000a';
  if found then raise exception 'FAIL: B updated A row'; end if;
end $$;

-- 3) A cannot upgrade their own plan
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
update profiles set plan = 'premium' where id = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  if (select plan from profiles where id = '00000000-0000-0000-0000-00000000000a') <> 'free' then raise exception 'FAIL: user changed own plan'; end if;
end $$;

-- 4) A cannot read or write usage counters or write subscriptions
do $$ begin
  begin perform 1 from ai_usage limit 1; if found then raise exception 'FAIL: ai_usage readable'; end if; exception when insufficient_privilege then null; end;
  begin
    insert into subscriptions (user_id, plan, store, status) values ('00000000-0000-0000-0000-00000000000a', 'premium', 'apple', 'active');
    raise exception 'FAIL: user inserted subscription';
  exception when insufficient_privilege or check_violation then null; end;
end $$;

-- 5) Signup trigger created defaults
reset role;
do $$ begin
  if (select count(*) from reminder_categories where user_id = '00000000-0000-0000-0000-00000000000a') <> 10 then raise exception 'FAIL: default categories missing'; end if;
  if not exists (select 1 from notification_preferences where user_id = '00000000-0000-0000-0000-00000000000a') then raise exception 'FAIL: notification_preferences missing'; end if;
end $$;

-- 6) Storage: B cannot read A's folder
insert into storage.objects (bucket_id, name, owner) values ('documents', '00000000-0000-0000-0000-00000000000a/doc1/passport.pdf', '00000000-0000-0000-0000-00000000000a');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  if (select count(*) from storage.objects where bucket_id = 'documents') <> 0 then raise exception 'FAIL: B can list A documents'; end if;
end $$;

rollback;
select 'RLS checks passed' as result;
