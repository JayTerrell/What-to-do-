-- Vault: saved knowledge, labeled at save time.
-- Paste into Supabase > SQL Editor > New query, then Run.

alter table public.entries add column if not exists format text;   -- video | social | article | prompt | list | note | code | research
alter table public.entries add column if not exists topic text;    -- AI, Business, Design... (new topics appear as you save)
alter table public.entries add column if not exists purpose text check (purpose in ('use', 'learn', 'explore', 'reflect'));
alter table public.entries add column if not exists key_points text; -- JSON array of 2 or 3 short points
alter table public.entries add column if not exists why text;       -- "Why did you save this?" (optional)
alter table public.entries add column if not exists starred integer not null default 0;
alter table public.entries add column if not exists hidden integer not null default 0;      -- "Not useful"
alter table public.entries add column if not exists pinned_to text;                         -- id of the task or project it is pinned to
alter table public.entries add column if not exists labels_fixed integer not null default 0; -- you corrected a label (used as an example)
