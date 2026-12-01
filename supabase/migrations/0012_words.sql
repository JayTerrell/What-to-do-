-- Words: vocabulary met while reading. A word is an entry of kind 'word'.
--   title = the word, parent = book tag, original = the sentence you met it in,
--   body = definition, key_points = example sentences (JSON), purpose = 'learn'.
-- Paste into Supabase > SQL Editor > New query, then Run.

alter table public.entries drop constraint if exists entries_kind_check;
alter table public.entries add constraint entries_kind_check
  check (kind in ('action', 'project', 'project_item', 'list_item', 'intention', 'thought', 'journal', 'vault', 'word'));

alter table public.entries add column if not exists word_status text
  check (word_status in ('queue', 'learning', 'used', 'dropped'));     -- used = retired for good (done_at = when)
alter table public.entries add column if not exists word_since text;    -- YYYY-MM-DD it first came up in the daily two
alter table public.entries add column if not exists word_answered text; -- YYYY-MM-DD you last tapped "Not yet"
