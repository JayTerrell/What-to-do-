-- Suggestions: your answers, so "Not now" waits for the next step and "Stop suggesting this" is remembered.
-- Paste into Supabase > SQL Editor > New query, then Run. Safe to run twice.

create table if not exists public.suggestion_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  key text not null,    -- task:<id>:<7|3|1>, project:<name>:<saturday>, tactic:<id>:<week>; or without the last part for "stop"
  answer text not null check (answer in ('done', 'not_now', 'stop'))
);
alter table public.suggestion_answers enable row level security;
drop policy if exists "own suggestion answers" on public.suggestion_answers;
create policy "own suggestion answers" on public.suggestion_answers for all using (user_id = auth.uid()) with check (user_id = auth.uid());

do $$
declare r text;
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'powersync' and tablename = 'suggestion_answers') then
    alter publication powersync add table public.suggestion_answers;
  end if;
  for r in
    select distinct grantee from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'entries' and privilege_type = 'SELECT'
      and grantee not in ('postgres', 'anon', 'authenticated', 'service_role', 'PUBLIC', 'supabase_admin')
  loop
    execute format('grant select on public.suggestion_answers to %I', r);
  end loop;
end $$;
