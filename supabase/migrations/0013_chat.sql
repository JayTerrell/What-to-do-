-- Chat: conversations over your own data, with search by meaning.
-- Paste into Supabase > SQL Editor > New query, then Run.

-- 1. Chats and messages (synced to the phone, so history reads offline and questions can wait in a queue).
create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null,
  titled integer not null default 0 -- 1 once titled automatically or renamed
);
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chat_id uuid not null references public.chats (id) on delete cascade,
  created_at timestamptz not null default now(),
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  scope text,          -- user messages: everything | vault | journal | thoughts | life | words
  status text check (status in ('pending', 'answered', 'error')), -- user messages
  error text,
  sources text         -- assistant messages: JSON [{id, kind, label}]
);
alter table public.chats enable row level security;
alter table public.chat_messages enable row level security;
drop policy if exists "own chats" on public.chats;
create policy "own chats" on public.chats for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own chat messages" on public.chat_messages;
create policy "own chat messages" on public.chat_messages for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Sync them to the phone (PowerSync), like entries: add to the publication and let its database role read them.
do $$
declare r text;
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'powersync' and tablename = 'chats') then
    alter publication powersync add table public.chats;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'powersync' and tablename = 'chat_messages') then
    alter publication powersync add table public.chat_messages;
  end if;
  for r in
    select distinct grantee from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'entries' and privilege_type = 'SELECT'
      and grantee not in ('postgres', 'anon', 'authenticated', 'service_role', 'PUBLIC', 'supabase_admin')
  loop
    execute format('grant select on public.chats, public.chat_messages to %I', r);
  end loop;
end $$;

-- 2. Search by meaning: one vector per entry, kept on the server only (never synced).
create extension if not exists vector;
create table if not exists public.entry_embeddings (
  entry_id uuid primary key references public.entries (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  hash text not null,            -- of the text that was embedded; a change means embed again
  embedding vector(1024) not null, -- Venice text-embedding-bge-m3 (Private)
  updated_at timestamptz not null default now()
);
alter table public.entry_embeddings enable row level security;
drop policy if exists "own embeddings" on public.entry_embeddings;
create policy "own embeddings" on public.entry_embeddings for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Meaning + exact words, merged (reciprocal rank fusion). Runs as the signed-in person, so it only sees their rows.
create or replace function public.search_entries(query_embedding vector(1024), query_text text, kinds text[], match_count int default 12)
returns table (id uuid, score float)
language sql stable security invoker
as $$
  with meaning as (
    select e.entry_id as id, row_number() over (order by e.embedding <=> query_embedding) as r
    from public.entry_embeddings e join public.entries x on x.id = e.entry_id
    where e.user_id = auth.uid() and (kinds is null or x.kind = any (kinds)) and coalesce(x.hidden, 0) = 0
    order by e.embedding <=> query_embedding
    limit 40
  ),
  words as (
    select x.id, row_number() over (order by count(*) desc, max(x.created_at) desc) as r
    from public.entries x
    join unnest(regexp_split_to_array(lower(query_text), '[^a-z0-9]+')) w on length(w) > 3
      and lower(coalesce(x.title, '') || ' ' || coalesce(x.body, '') || ' ' || coalesce(x.original, '') || ' ' || coalesce(x.topic, '') || ' ' || coalesce(x.parent, '')) like '%' || w || '%'
    where x.user_id = auth.uid() and (kinds is null or x.kind = any (kinds)) and coalesce(x.hidden, 0) = 0
    group by x.id
    order by count(*) desc, max(x.created_at) desc
    limit 40
  )
  select id, sum(1.0 / (60 + r)) as score
  from (select * from meaning union all select * from words) both_lists
  group by id
  order by score desc
  limit match_count;
$$;
