-- Onboarding: your rhythm and payday schedule. One row per person (id = user id).
-- Only payday dates are stored, never amounts.
-- Paste into Supabase > SQL Editor > New query, then Run.

create table if not exists public.profile (
  id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text,
  work_days text not null default '12345',          -- days of the week, 0 = Sunday
  work_start text not null default '09:00',
  work_end text not null default '17:00',
  checkin text default '21:00',                     -- evening check-in time, null = off
  pay_cadence text check (pay_cadence in ('weekly', 'biweekly', 'twice_monthly', 'monthly', 'none')),
  pay_next date,                                    -- weekly / biweekly: one payday, the rest follow
  pay_days text,                                    -- twice_monthly "13,29", monthly "29"
  onboarded_at timestamptz
);

alter table public.profile enable row level security;

create policy "own profile" on public.profile
  for all using (id = auth.uid()) with check (id = auth.uid());

alter publication powersync add table public.profile;

do $$
declare r text;
begin
  for r in
    select distinct grantee from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'items' and privilege_type = 'SELECT'
      and grantee not in ('postgres', 'anon', 'authenticated', 'service_role', 'PUBLIC', 'supabase_admin')
  loop
    execute format('grant select on public.profile to %I', r);
  end loop;
end $$;
