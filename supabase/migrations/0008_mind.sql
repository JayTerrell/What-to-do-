-- Thoughts and Journal: the exact words you said, a mood score, a thought kind,
-- and a journal mode for the mic (one recording = one journal entry).
-- Paste into Supabase > SQL Editor > New query, then Run.

alter table public.entries add column if not exists original text;  -- your words for this item, before cleanup
alter table public.entries add column if not exists mood integer check (mood between -2 and 2); -- per entry, at save time
alter table public.entries add column if not exists thought_kind text
  check (thought_kind in ('observation', 'realization', 'frustration', 'worry', 'idea', 'plan'));
alter table public.captures add column if not exists mode text check (mode in ('journal'));
