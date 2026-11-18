-- Foundations: the test table that syncs both ways.
-- Paste into Supabase > SQL Editor > New query, then Run.

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  text text not null,
  done integer not null default 0,
  created_at timestamptz not null default now()
);

-- Each person can only see and change their own rows.
alter table public.items enable row level security;

create policy "own items" on public.items
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Lets PowerSync read changes from this table.
create publication powersync for table public.items;
