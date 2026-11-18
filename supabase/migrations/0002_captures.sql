-- Every mic capture lands here first, then gets transcribed and filed.
-- Paste into Supabase > SQL Editor > New query, then Run.

create table if not exists public.captures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  status text not null default 'recorded' check (status in ('recorded', 'transcribed', 'filed')),
  transcript text
);

alter table public.captures enable row level security;

create policy "own captures" on public.captures
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

alter publication powersync add table public.captures;

-- PowerSync's replication role needs to read the new table.
-- Grant to whichever role PowerSync's setup gave read access on items.
do $$
declare r text;
begin
  for r in
    select distinct grantee from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'items' and privilege_type = 'SELECT'
      and grantee not in ('postgres', 'anon', 'authenticated', 'service_role', 'PUBLIC', 'supabase_admin')
  loop
    execute format('grant select on public.captures to %I', r);
  end loop;
end $$;
