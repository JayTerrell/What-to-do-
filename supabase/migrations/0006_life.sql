-- Life: project tasks vs ideas vs notes, and when you last opened a project.
-- Paste into Supabase > SQL Editor > New query, then Run.

alter table public.entries add column if not exists item_type text check (item_type in ('task', 'idea', 'note'));
alter table public.entries add column if not exists opened_at timestamptz;
