-- Reminders by web push.
-- Paste into Supabase > SQL Editor > New query, then Run.

-- Your reminder settings live on your profile.
alter table public.profile add column if not exists reminders_on integer not null default 0;
alter table public.profile add column if not exists morning_time text not null default '08:00';
alter table public.profile add column if not exists tz text; -- e.g. America/Chicago, so reminders arrive at your local time

-- Each phone or browser that allowed notifications.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null
);
alter table public.push_subscriptions enable row level security;
create policy "own push subscriptions" on public.push_subscriptions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- What was already sent, so each reminder goes out once. Server only (no policies = no app access).
create table if not exists public.sent_reminders (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.sent_reminders enable row level security;

-- The push keys, created by the push function on first use. Server only.
create table if not exists public.push_config (
  id integer primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null
);
alter table public.push_config enable row level security;

-- Every 5 minutes, ask the push function to send anything that is due.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule(
  'lifeos-reminders',
  '*/5 * * * *',
  $$ select net.http_post(
       url := 'https://udeycwlheefcsnauyewf.supabase.co/functions/v1/push',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{"action": "tick"}'::jsonb
     ) $$
);
