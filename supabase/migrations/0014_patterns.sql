-- Patterns: "What I noticed" every two weeks and the monthly update.
-- Paste into Supabase > SQL Editor > New query, then Run. Safe to run twice.

-- Topics per journal entry and thought (set by the patterns function), and the intention it is about, if any.
alter table public.entries add column if not exists themes text;          -- JSON array, e.g. ["work", "sleep"]; null = not tagged yet
alter table public.entries add column if not exists about_intention text; -- title of the intention it is about, if any

-- One row per update. data = the observations, each with the ids of the entries behind it (JSON).
create table if not exists public.insights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('noticed', 'monthly')),
  period_start text not null, -- YYYY-MM-DD
  period_end text not null,   -- YYYY-MM-DD, inclusive
  data text not null,
  seen_at text
);
alter table public.insights enable row level security;
drop policy if exists "own insights" on public.insights;
create policy "own insights" on public.insights for all using (user_id = auth.uid()) with check (user_id = auth.uid());

do $$
declare r text;
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'powersync' and tablename = 'insights') then
    alter publication powersync add table public.insights;
  end if;
  for r in
    select distinct grantee from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'entries' and privilege_type = 'SELECT'
      and grantee not in ('postgres', 'anon', 'authenticated', 'service_role', 'PUBLIC', 'supabase_admin')
  loop
    execute format('grant select on public.insights to %I', r);
  end loop;
end $$;
