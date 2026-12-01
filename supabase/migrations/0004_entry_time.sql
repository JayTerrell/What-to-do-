-- Today v1: a clock time for actions, and when each item was checked off.
-- Paste into Supabase > SQL Editor > New query, then Run.

alter table public.entries add column if not exists time text check (time ~ '^\d{2}:\d{2}$');
alter table public.entries add column if not exists done_at timestamptz;
