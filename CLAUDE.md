# Life OS: project brief for Claude Code

Owner: Jay Sephus (user #1, private-first). A voice-first "Jarvis"-style life management app and second brain. Codename "Life OS".
Spec (source of truth): `docs/spec/product-spec-v2.md` and `docs/spec/platform-brief.md` (Nov 20 copies, include Life Design). Also `docs/spec/update-brief-words-books.md` (Dec 1: adds Words and Books, lists what is NOT adopted). Original Claude Doc: https://claude.ai/artifact/7a67rb3iKYXL6HFJtZB6Lr
Design boards: https://claude.ai/artifact/HZcgFQvK533FjT46vQdxWd (local copies in docs/design/*.dc.html, open in a browser; phone boards 390x1000, web boards 1440x900). The v4 bundle (Nov 20) adds Life Design boards: Life Design (from You), Describe your week, Your time map, Swap, Your redesigned week, plus web time map and swap; not yet copied locally.

## Product in one paragraph
Spaces: Today, Life, Mind, You (profile). One mic captures everything; a review screen files each item. Life holds Actions, Areas, Projects, Intentions, Lists. Seasons follow the 12 Week Year (12 weeks + review week, 85% execution target). Mind holds the Vault, Journal and Thoughts (faithful cleanup only, mood per entry, descriptive patterns with evidence). Chat (the "Chat" pill top right of tabs) is conversational Q&A over Jay's own data with cited sources. Phone is default; desktop gets its own wide layout, not a stretched phone.

## Hard rules
- **Offline always works.** App opens and is usable with no connection. Screens read from the on-device database, never straight from the server. Writes are saved locally first and queued. Never ship a feature that breaks this.
- Private first: no hidden memory, chats deletable, never used for training. Audio is NOT kept (Jay, Dec 1): recordings are deleted from the device once transcribed; the transcript is the record.
- No Spotsy/Assignly connections. Only a payday countdown: store dates only, never amounts. Onboarding picks cadence, then next payday date.
- Calendar: Google Calendar API, read only.
- Suggestions are due-date driven, not daily. Vault shuffle at most twice a week (Saturday plus one midweek). Rolled-over project items return to the Life list after 3 days.
- Chat write actions come later and always need a confirm card.
- Public pricing and AI cost modeling come last, before any launch.

## Stack (decided)
Vite + React + TypeScript SPA, installable PWA (vite-plugin-pwa) · PowerSync (local SQLite per user) + Supabase (Postgres, Google auth, storage, cron, pgvector) behind a clean interface (custom Dexie outbox is the fallback) · Google Calendar API · provider-agnostic AI router, two tiers (cheap for cleanup/tagging, strong for Chat and Patterns) · hosted speech to text · pgvector + keyword search · web push + morning email digest · Vercel, separate dev/prod databases, Sentry · native later: React Native/Expo rebuild sharing TS logic.
Notes: Google OAuth "testing" mode expires tokens in 7 days, so run the personal project in production (unverified). Last-write-wins conflicts are fine (single user, append-only journal). PWA limits until native: no home screen widget, no pinned live countdown, no lock screen capture.

## Build plan
Life Design is built LAST, after everything else is in place (Jay, Dec 1).
1. **Foundations** (done Nov 18, except separate prod accounts): project, Supabase, Google sign-in, PowerSync, installable PWA shell, offline status dot, dev/prod environments. Done when the app installs, opens offline, and syncs a test item both ways.
2. **v1 the loop:** onboarding + payday countdown, one mic with review screen, Today, Life (incl. Books list), Seasons + weekly view, Google Calendar read, Thoughts, reminders by web push, desktop layout.
3. **v1.5 Mind:** Vault (Notion import, shuffle), Words (vocabulary queue), Journal (no audio kept), read-only Chat with cited sources, morning email digest.
4. **v2 Jarvis:** Patterns + monthly update (with the words footnote), smart suggestions near due dates, resurfacing.
5. **Native:** Expo app with widgets, pinned countdown, lock screen capture; Chat actions behind confirm cards; cost model and pricing.

## Current state of the code
- `src/db.ts`: PowerSync database, synced `items` test table (matches `supabase/migrations/0001_items.sql`).
- `src/supabase.ts`, `src/connector.ts`: Supabase client, Google sign-in, PowerSync connector (fetchCredentials, uploadData).
- `src/App.tsx`: auth gate (Google sign-in) then routes. `src/router.tsx`: tiny history router (/, /week, /life, /mind, /you, /capture, /review, /chat, /settings); query params via `param()`, and `useRoute` re-renders on query changes too.
- `src/shell/`: app shell from the boards. Phone: top logo + sync dot + Chat pill, bottom pill nav with mic. Desktop (>=1024px): sidebar with Capture ⌘K, Week tab, Chat ⌘J. One-time Chat hint.
- `src/screens/`: Today/Week/Life/Mind are empty shells (sections appear when data exists). You holds the name, unfiled captures and Sign out. Today/Life/Mind rows have × delete (groups delete their items). Chat is full-page with Back.
- `src/styles.css`: design tokens + all styles. Fonts self-hosted via @fontsource (Sora, Manrope) so they work offline.
- `src/capture/`: three screens. `Recorder.tsx` (/capture): nothing records until tapped; Record/Pause/Resume, Start over, "That's everything"; Cancel discards silently; nothing saved before That's everything. Then `CaptureFlow.tsx` (/review?id=): words screen (Add more = record + append, Edit = textarea, Done) and `Review.tsx` ("Here's what I got.", Save all). Cancel on words/review confirms and deletes. Audio waits in IndexedDB (key = capture id) only until transcribed, then is deleted; Add more audio is never stored (it needs a connection); `sweepAudio` on start removes any recording not still waiting. Queue (`queue.ts`) is per-capture jobs, deduped by key (`text:<id>`, `sort:<id>:<words>`): the capture on screen is driven directly by `CaptureFlow` (transcribeNow -> sortNow), never behind older ones; `processQueue` sweeps leftovers 2 at a time (app start, reconnect, opening You). Steps: recorded -> `transcribe` fn -> transcribed -> `route` fn (Gemma) -> routed (proposal JSON; only kept if the words didn't change meanwhile) -> Save all -> filed (rows in `entries`). Errors show on the capture they belong to, with Try again. `kinds.ts` holds kinds, labels, colors, destination text. Unfiled captures are listed on You (tap to finish, × to delete).
- `src/shell/confirm.tsx`: app-wide "Are you sure?" dialog (`confirmDelete`). Every delete goes through it.
- `src/today/`: Today v1. `rules.ts` holds every Today rule as plain functions (what shows: open actions due within 7 days + checked off today; Focus = top 3 by deadline; Later today = today's timed items; countdowns quiet > 48h, live, final <= 3h; carried-over items roll to today without their old time; rule-written summary line), tested in `rules.test.ts` (`npm test`, vitest). `TodayScreen.tsx` renders it; `EditSheet.tsx` edits title/day/time/area or deletes; `useNow.ts` ticks every minute.
- `src/profile/`: onboarding + payday + settings. `profile` table (0005, one row, id = user id: name, work_days "12345" 0=Sun, work_start/end, checkin (null = off), pay_cadence weekly|biweekly|twice_monthly|monthly|none, pay_next (weekly/biweekly anchor), pay_days ("13,29" / "29"), onboarded_at). `payday.ts` = pure schedule math (tested). `Onboarding.tsx`: Welcome -> Your rhythm -> Payday -> first brain dump (/capture?first=1); shown once, after this device's first sync, when onboarded_at is empty. Calendar access and First season steps are hidden until those features exist. `Settings.tsx` (/settings, from You): payday, rhythm, sign out. Today shows the payday card and a Work hours row in Later today on work days. Dev builds: localStorage `lifeos.test.synced=1` lets tests skip the first-sync wait.
- `src/life/`: Life. `rules.ts` (tested): project summaries (tasks vs ideas/notes, next task, new since last visit, Resting after 14 days untouched), area line (next due, or payday for Money, or Nothing due), roll-over labels. `LifeScreen.tsx` overview; `Detail.tsx`: /project?name= (Pick up here, Tasks, Added since your last visit, Ideas, Notes, delete), /area?name= (all actions incl. undated), /list?name= (check off; Books = Reading/Read). `data.ts`: `returnRolledOver` (project tasks undone 3 days after their day lose the day and go back to the project), `ensureProject`. EditSheet has Do today and a Project/Area field. Mic: project_item has item_type task|idea|note; list items can arrive done ("finished Dune") and update an existing same-title item instead of duplicating.
- `entries` (0003, + 0004 adds `time` HH:MM and `done_at`, + 0006 adds `item_type` and `opened_at`): one table for everything filed. kind = action | project | project_item | list_item | intention | thought | journal | vault; parent = area/project/list name; due date; done. Today shows open actions (Focus), Life groups projects/intentions/areas/lists, Mind shows today's journal, thoughts, vault.
- `src/useQuery.ts`: live query hook. Non-production builds expose `window.lifeos.db` for tests/agents (`vite build --mode development`).
- `supabase/functions/transcribe` and `route`: deployed by Jay via dashboard editor; `VENICE_API_KEY` secret set. `route` tries 3 Venice settings in order (structured+no thinking, structured, plain+no thinking), 20s cap each, logs `{attempt,status,ms}` per try and returns `timing`. Test it offline with a mocked fetch (see git history, Nov 19).
- `powersync/sync-streams.yaml`: copy of the deployed sync streams (edition 3).
- Accounts done: Supabase dev project, Google provider (Google app still in Testing; publish needs a real domain + privacy page), PowerSync instance.
- `vite.config.ts`: PWA manifest, workbox precache incl. wasm, PowerSync worker/optimizeDeps settings.
- Verified: built app opens and works offline after reload (headless Chromium).
- `.env.example` lists VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_POWERSYNC_URL. Jay creates these accounts; never ask for secret/service keys.

## Next steps
1. Live at what-to-do-one-tau.vercel.app (Vercel production = `main`). Two-way sync verified Nov 18 (PowerSync Client Auth needed JWT audience `authenticated`). Installed on Jay's Android phone from the short URL. Separate prod Supabase/PowerSync later, before real data matters.
2. v1 shell + mic done (voice to text verified on Jay's phone Nov 18; Venice needs prepaid credits, errors show on You). Review screen verified on Jay's phone Nov 18 (route fn answers in ~3-6s; transcribe and sort run as separate lanes in queue.ts so words never wait on Gemma). Jay (end of Nov 18): capture still feels slow and buggy and doesn't work how he wants; he has a list of revisions. Start next session by getting that list and fixing capture before new features.

## AI provider (decided Nov 18)
Venice AI (api.venice.ai, OpenAI-compatible) for privacy. Only models marked **Private** on Venice, never "Anon".
- Main AI: `google-gemma-4-31b-it` (Gemma 4 31B Instruct, $0.12 / $0.36 per 1M tokens in/out).
- Speech to text: `stt-xai-v1` (xAI Speech to Text v1, $0.00003/s, word timestamps, language hint).
- Key lives only in Supabase secret `VENICE_API_KEY`; the app calls Supabase Edge Functions (`supabase/functions/*`), never Venice directly. Jay deploys functions by pasting into the Supabase dashboard editor (no CLI).

## Design rules (Jay, Nov 18)
"I want this to be as perfect as Linear's website or Apple Notes: simple purpose, simple architecture, simple design, simple implementation. Cut taglines, helper text and secondary labels. If a screen needs them to make sense, fix the layout. Every decision should elevate the user experience (UX), developer experience (DX) and agent experience (AX) at once, without breaking anything."

Avoid, **unless it is in the design pack (docs/design)**: Lucide icons, pure white background, rainbow coloring, drop shadows, 3 feature cards in a row, emojis, liquid glass, em dashes, Inter/Geist/Space Grotesk, colored left stripe, fake testimonials, bento grids, terminal window, "It's not X, it's Y", checkmark bullets, 3 pricing tiers, no real product demos, soft corner radius, purple and black, skeleton loaders, radial orbs, dot grids, sparkle icons, animated arrows, missing TOS, missing privacy policy, hover animations, neon colors, basic pastel colors.
Deliberate exception: the phone nav keeps the mic in the middle (Today, Life, mic, Mind, You), even though the boards show it on the right.
In practice: the boards are the spec. Copy what they show; add nothing decorative or explanatory they don't. Empty sections are hidden, not explained.

## Working style
- Git workflow (Jay, Dec 1, updated): ONE working branch, `claude/new-session-wo2ccv`. PRs go from it into `main` (`gh api` REST: POST repos/JayTerrell/What-to-do-/pulls). Before every push, check that branch's PR: if one is OPEN (not merged yet), push and the fixes join it; if the last one is MERGED or there is none, first bring the branch up to `origin/main`, push, then open a NEW PR. Never push to a branch whose PR already merged without opening a new PR (Jay merges almost instantly and can't re-merge). Vercel deploys production from `main`.
- Revisions are batched (Jay, Nov 19): when Jay lists changes, add them to `docs/revisions.md` and do not build them until he says go; then do them all at once.
Jay values organization and productivity. Keep replies short, plain words, no jargon. Ask before irreversible or account-level actions. Check designs against the boards before building a screen.
