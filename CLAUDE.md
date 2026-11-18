# Life OS: project brief for Claude Code

Owner: Jay Sephus (user #1, private-first). A voice-first "Jarvis"-style life management app and second brain. Codename "Life OS".
Spec (source of truth): Claude Doc "Life OS — Product Spec v2" https://claude.ai/artifact/7a67rb3iKYXL6HFJtZB6Lr
Design boards: https://claude.ai/artifact/HZcgFQvK533FjT46vQdxWd (local copies in docs/design/*.dc.html, open in a browser; phone boards 390x1000, web boards 1440x900).

## Product in one paragraph
Spaces: Today, Life, Mind, You (profile). One mic captures everything; a review screen files each item. Life holds Actions, Areas, Projects, Intentions, Lists. Seasons follow the 12 Week Year (12 weeks + review week, 85% execution target). Mind holds the Vault, Journal and Thoughts (faithful cleanup only, mood per entry, descriptive patterns with evidence). Chat (the "Chat" pill top right of tabs) is conversational Q&A over Jay's own data with cited sources. Phone is default; desktop gets its own wide layout, not a stretched phone.

## Hard rules
- **Offline always works.** App opens and is usable with no connection. Screens read from the on-device database, never straight from the server. Writes are saved locally first and queued. Never ship a feature that breaks this.
- Private first: no hidden memory, chats deletable, never used for training. Journal audio is kept.
- No Spotsy/Assignly connections. Only a payday countdown: store dates only, never amounts. Onboarding picks cadence, then next payday date.
- Calendar: Google Calendar API, read only.
- Suggestions are due-date driven, not daily. Vault shuffle at most twice a week (Saturday plus one midweek). Rolled-over project items return to the Life list after 3 days.
- Chat write actions come later and always need a confirm card.
- Public pricing and AI cost modeling come last, before any launch.

## Stack (decided)
Vite + React + TypeScript SPA, installable PWA (vite-plugin-pwa) · PowerSync (local SQLite per user) + Supabase (Postgres, Google auth, storage, cron, pgvector) behind a clean interface (custom Dexie outbox is the fallback) · Google Calendar API · provider-agnostic AI router, two tiers (cheap for cleanup/tagging, strong for Chat and Patterns) · hosted speech to text · pgvector + keyword search · web push + morning email digest · Vercel, separate dev/prod databases, Sentry · native later: React Native/Expo rebuild sharing TS logic.
Notes: Google OAuth "testing" mode expires tokens in 7 days, so run the personal project in production (unverified). Last-write-wins conflicts are fine (single user, append-only journal). PWA limits until native: no home screen widget, no pinned live countdown, no lock screen capture.

## Build plan
1. **Foundations** (done Nov 18, except separate prod accounts): project, Supabase, Google sign-in, PowerSync, installable PWA shell, offline status dot, dev/prod environments. Done when the app installs, opens offline, and syncs a test item both ways.
2. **v1 the loop:** onboarding + payday countdown, one mic with review screen, Today, Life, Seasons + weekly view, Google Calendar read, Thoughts, reminders by web push, desktop layout.
3. **v1.5 Mind:** Vault (Notion import, shuffle), Journal with kept audio, read-only Chat with cited sources, morning email digest.
4. **v2 Jarvis:** Patterns + monthly update, smart suggestions near due dates, resurfacing.
5. **Native:** Expo app with widgets, pinned countdown, lock screen capture; Chat actions behind confirm cards; cost model and pricing.

## Current state of the code
- `src/db.ts`: PowerSync database, synced `items` test table (matches `supabase/migrations/0001_items.sql`).
- `src/supabase.ts`, `src/connector.ts`: Supabase client, Google sign-in, PowerSync connector (fetchCredentials, uploadData).
- `src/App.tsx`: Google sign-in screen, then the test list with live query + status dot (synced / syncing / offline).
- `powersync/sync-streams.yaml`: copy of the deployed sync streams (edition 3).
- Accounts done: Supabase dev project, Google provider (Google app still in Testing; publish needs a real domain + privacy page), PowerSync instance.
- `vite.config.ts`: PWA manifest, workbox precache incl. wasm, PowerSync worker/optimizeDeps settings.
- Verified: built app opens and works offline after reload (headless Chromium).
- `.env.example` lists VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_POWERSYNC_URL. Jay creates these accounts; never ask for secret/service keys.

## Next steps
1. Live at what-to-do-one-tau.vercel.app (Vercel deploys this branch). Two-way sync verified Nov 18 (PowerSync Client Auth needed JWT audience `authenticated`). Installed on Jay's Android phone from the short URL. Separate prod Supabase/PowerSync later, before real data matters.
2. v1: app shell (tabs + Chat pill), then port the Today, Life, Capture screens from docs/design into React, phone first, then the desktop layout.

## Working style
Jay values organization and productivity. Keep replies short, plain words, no jargon. Ask before irreversible or account-level actions. Check designs against the boards before building a screen.
