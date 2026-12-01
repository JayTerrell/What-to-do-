-- Seasons (12 Week Year): a season has 1 to 3 goals; each goal has weekly tactics ("cook dinner x 3").
-- Weeks run Monday to Sunday; a season starts on a Monday. 12 weeks, then a review week.
-- Paste into Supabase > SQL Editor > New query, then Run.

create table if not exists public.seasons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  start date not null check (extract(isodow from start) = 1), -- a Monday
  ended_at timestamptz                                       -- set when the review is done
);

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  season_id uuid not null references public.seasons (id) on delete cascade,
  created_at timestamptz not null default now(),
  title text not null,      -- with a finish line: "Kitchen set up, cooking 3 nights a week"
  short text,               -- one or two words for status lines: "Kitchen"
  link_kind text check (link_kind in ('project', 'intention')),
  link_name text,
  position integer not null default 0
);

create table if not exists public.tactics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null references public.goals (id) on delete cascade,
  created_at timestamptz not null default now(),
  title text not null,      -- "Cook dinner at home"
  per_week integer not null default 1 check (per_week between 1 and 14),
  start_week date not null, -- the Monday it began counting
  end_week date             -- the Monday it stopped counting (removed in a weekly plan)
);

-- A weekly plan can change how many times a tactic is planned from that week on.
create table if not exists public.tactic_weeks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tactic_id uuid not null references public.tactics (id) on delete cascade,
  week date not null,       -- a Monday
  planned integer not null check (planned between 0 and 14)
);

-- One row each time a tactic is done.
create table if not exists public.tactic_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tactic_id uuid not null references public.tactics (id) on delete cascade,
  week date not null,       -- the Monday of the week it counts toward
  done_at timestamptz not null default now()
);

do $$
declare t text; r text;
begin
  foreach t in array array['seasons', 'goals', 'tactics', 'tactic_weeks', 'tactic_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own %s" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t, t);
    execute format('alter publication powersync add table public.%I', t);
    for r in
      select distinct grantee from information_schema.role_table_grants
      where table_schema = 'public' and table_name = 'items' and privilege_type = 'SELECT'
        and grantee not in ('postgres', 'anon', 'authenticated', 'service_role', 'PUBLIC', 'supabase_admin')
    loop
      execute format('grant select on public.%I to %I', t, r);
    end loop;
  end loop;
end $$;
