-- Vault shuffle and Notion import.
-- Paste into Supabase > SQL Editor > New query, then Run.

alter table public.entries add column if not exists shuffled_on text;  -- YYYY-MM-DD the item was last in a shuffle (no repeats for 60 days)
alter table public.profile add column if not exists shuffle_midweek text default '3'; -- Saturday plus this weekday (2 Tue, 3 Wed, 4 Thu), 'off' = no shuffle
