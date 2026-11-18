-- Filed items from the review screen, plus the review proposal stored on each capture.
-- Paste into Supabase > SQL Editor > New query, then Run.

alter table public.captures add column if not exists proposal text;
alter table public.captures drop constraint if exists captures_status_check;
alter table public.captures add constraint captures_status_check
  check (status in ('recorded', 'transcribed', 'routed', 'filed'));

create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  capture_id uuid references public.captures (id) on delete set null,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('action', 'project', 'project_item', 'list_item', 'intention', 'thought', 'journal', 'vault')),
  title text not null,
  body text,
  parent text,
  due date,
  url text,
  done integer not null default 0
);

alter table public.entries enable row level security;

create policy "own entries" on public.entries
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

alter publication powersync add table public.entries;

do $$
declare r text;
begin
  for r in
    select distinct grantee from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'items' and privilege_type = 'SELECT'
      and grantee not in ('postgres', 'anon', 'authenticated', 'service_role', 'PUBLIC', 'supabase_admin')
  loop
    execute format('grant select on public.entries to %I', r);
  end loop;
end $$;
