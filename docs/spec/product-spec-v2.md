# Life OS — Product Spec v2

Nov 16, 2026 · @jay

## Overview

Life OS is a voice-first life operating system: one mic for everything on your mind, and an assistant that sorts it, plans it, and brings it back at the right moment. The goal is a personal Jarvis that knows your goals, your time, your money and your thinking, and connects them.

**What changed from the v1 spec (Nov 8).** v1 was a voice task planner with two spaces, Today and Life. v2 keeps that loop and adds:

- A third space, **Mind**: the Vault (saved knowledge), the Journal and Thoughts.
- Four kinds of things in Life (actions, areas, projects, intentions), plus lists.
- **Seasons** built on the 12 Week Year: 1 to 3 goals per 12 weeks, with weekly tactics and an execution score.
- An **in-app calendar** that holds tasks and free time, with a read-only view of the main calendar.
- **Proactive suggestions** that pair a goal with a real opening in your week.
- **Payday countdown**: a countdown to your next payday, from a schedule you enter once.
- **Patterns**: biweekly observations and a monthly status update drawn from the journal.

**Who it is for.** Private first: Jay is user #1 and builds and refines it on his own life before any public launch. The public audience from v1 still stands: people with full personal lives and projects on the side.

**The core problem, now wider.** Task apps make you manage the list. Second brains make you save things you never see again. Journals collect entries no one rereads. Life OS solves all three with the same answer: capture with no effort, organize automatically, and resurface by moment.

## Product principles

The six v1 rules still apply; five new ones cover the Mind space, suggestions and connections.

**Kept from v1**

1. **No required fields.** Anything can be just words; everything else is inferred.
2. **Ask only when the answer changes a reminder.** Answers are remembered.
3. **Ask once per list, never once per item.**
4. **Explain only on change.**
5. **Nothing is ever overdue.** Unfinished items roll forward.
6. **Simple beats clever.** Setup and permissions wait unless the gain is large.

**New in v2**

7. **Organize automatically or not at all.** The Vault shows manual tagging stopping after a few months: 51 of the most recent saves have no Type. The app labels everything at save time.
8. **Suggest only with an opening.** A nudge always pairs a goal with a real free slot and a concrete first step. No abstract reminders.
9. **Your words stay yours.** Journal and Thoughts are cleaned up, never rewritten, summarized or interpreted. The original is always one tap away.
10. **Every insight shows its evidence.** Patterns describe, never diagnose or advise, and link to the entries they came from.
11. **Connections are read-only.** Life OS reads the main calendar; it never writes to it.

## The three spaces: Today, Life, Mind

Life OS has three spaces with three moods: Today is where you act, Life is where you keep what you want over time, and Mind is where you think and remember.

|  | Today | Life | Mind |
| --- | --- | --- | --- |
| Holds | Actions with a time or day, this week's tactics, Focus top 3 | Areas, projects, intentions, lists, seasons | Vault, Journal, Thoughts |
| Question it answers | What am I doing now? | What do I want, and how is it going? | What do I know, and what have I been thinking? |
| Dates | Every item has one | Optional; seasons and projects can have a target date | Timestamps only |
| Pressure | Countdowns, reminders, morning summary | Only the current season's focuses nudge | None; things come back by moment |
| Comes back to you through | Reminders and the morning summary | Suggestions with an opening, the Sunday plan | The four purposes, the evening shuffle, recall, patterns |

**Navigation.** Bottom bar: **Today · Life · Mind · You**, plus the mic, which works the same everywhere. Calendar views (day, week, season) live inside Today. Settings, planning style, connections and privacy live in You.

**Moving between spaces.** Life produces actions: pulling a project item or a weekly tactic into a day puts it in Today, and it stays listed under its project. Mind feeds both: a Vault item can be pinned to a task, and a thought can be linked to a project or intention.

&#91;embedded content: how the spaces connect · 1 mic, 3 spaces, 3 read-only feeds\]

Everything enters through the mic; Life hands actions to Today, Mind adds context to Life, and your main calendar only tells Today when you're busy.

## Capture

One mic sorts everything it hears into seven kinds of item; one brain dump can produce all of them at once.

| What you say | Becomes | Lands in |
| --- | --- | --- |
| "Call NTTA about the toll bill before registration" | Action, filed under the Car area | Today, with a deadline |
| "Add a rug for the living room" | Project item | Life, Refurnish apartment |
| "Japanese jazz I want to check out: …" | List item | Life, the matching list |
| "I want to get out more" | Intention | Life |
| "I keep getting frustrated when meetings run over" | Thought (kind: frustration) | Mind, Thoughts |
| Evening prompt, or "journal:" | Journal entry | Mind, Journal |
| A shared or pasted link, "save this video" | Vault item | Mind, Vault |

**Flow.** Same as v1: press the mic (app, widget, share sheet, or a voice shortcut), talk, review, save. Typing works too. The **share sheet** is a capture path of its own: sharing a link from YouTube, Instagram or a browser saves it straight to the Vault.

**Review screen.** Shows each item, its kind and where it landed, plus at most one or two questions as tap chips. Unsure routing gets a chip: "Thought or journal?", "Wardrobe or Apartment?". Anything unanswered falls back to the best guess.

**Telling them apart.** "I need to…" with a clear finish is an action. "I want to…" with a finish line is a project; without one it is an intention. Reflection about the day is a journal entry; anything else on your mind is a thought. Projects and intentions carry a one-line description, as in v1, so items route correctly even when the name isn't said.

## Life: actions, areas, projects, intentions, lists

Life holds four kinds of things plus lists, and each comes back to you in a different way so none becomes a graveyard.

| Kind | Examples | What it is | How it stays alive |
| --- | --- | --- | --- |
| Action | Call NTTA, renew registration | One step you can do in one sitting and clearly finish | Goes to Today with a deadline and countdown |
| Area | Car, Apartment, Health, Money | An ongoing part of life that never finishes | Holds related actions and history ("registration renewed Nov 2026"), so it reminds you next year before you remember |
| Project | Refurnish apartment, refresh wardrobe, set up kitchen | Has a finish line; usually things to buy, steps and some learning | Optional target date, progress ("4 of 9 bought"), countdown, suggestions with an opening |
| Intention | Be more social, go outside more, date intentionally, be present | A way you want to live; no checklist, no finish line | Measured by behavior: nights out marked done, journal mentions, counts over time |
| List | Books, films, Japanese jazz, design references | A collection to draw from, no pressure | Comes back through the Explore purpose and when you ask ("what should I read next?") |

**The test.** Anything you could do in one sitting and clearly finish is an action. Everything bigger lives in Life, and Life's job is to produce actions.

**Projects keep the v1 detail screen:** Pick up here, Added since your last session, Tasks, Ideas, Notes. A project can also link Vault items (styling videos for the wardrobe) and carry a budget.

**Intentions need no setup.** Say "I want to be more social" and the app starts counting what already shows it: nights out you mark done, nights out mentioned in the journal. A monthly line reads like: "Out 4 times this month, up from 1 in October."

## Seasons (12 Week Year)

A season is 12 weeks with 1 to 3 goals, plus a 13th week to review and rest; only the current season's goals get countdowns and nudges.

**Structure**

- **Starts when you start it**, not on calendar quarters.
- **Goals** have a clear finish line: "Kitchen fully set up and cooking 3 nights a week." A goal can point at a project (kitchen) or an intention (get out more).
- **Weekly tactics** under each goal are the repeating actions that drive it: cook 3 dinners, buy 2 kitchen items, go out one night. The Sunday plan places them in open time on the calendar.
- **Weekly execution score** = tactics done ÷ tactics planned. Target 85%, as in the book. "Week 6: 78%. Kitchen on track, social slipping."
- **Season view** shows each goal's progress, the week number ("Week 6 of 12") and the countdown to the end.

**Rhythm**

1. **Sunday plan** (replaces v1's weekly look-back): score last week, pick this week's tactics, place them in open slots. Five minutes, by voice or taps.
2. **Mid-week nudge** only when a tactic has an opening and is at risk.
3. **Week 13 review**: each goal gets carry it, change it, or let it go; then pick the next season's 1 to 3 goals. Projects and intentions not in the season stay in Life, quiet.

## Life Design

Life Design is a guided flow for redesigning how you spend your time, built on one rule: to add, you have to subtract. People pile new habits on full days and wonder why they do not stick. Time cannot be created, so every new habit has to take its hours from an old one. Everything about it lives in one place, reached from a card on the You page. It is not a tab in the bottom bar.

**The flow**

| Step | What happens |
| --- | --- |
| Desires | Everything you want to change, captured by voice as plain one-line entries ("replace laptop", "fix sleep schedule", "find a new job"). Up to 3 are marked "In season"; the rest wait quietly. |
| Describe your week | You talk through a typical weekday and weekend day, hour by hour, in your own words. The transcript turns into time blocks as you speak, then the app asks only how other days differ. About five minutes. |
| Time map | A 7-column week of waking hours, coloured by category (work, sleep, commute, chores, TV, scrolling, social, exercise, free), with hours per week for each. Descriptive, never judging. |
| Swap | Pick a desire and set its weekly hours. The app asks "Where does this time come from?" and shows the biggest flexible blocks as sources. You move hours from old habits into the new one and see the before and after (TV 14 to 11 hrs, Job search 0 to 3 hrs). A habit with no source is flagged "Unfunded". |
| Your redesigned week | The new week with swapped habits in real slots, with a Before and After toggle. "Make these my season" turns the funded desires into this season's goals (3 at most) and weekly habits. |

**Rules**

1. Voice first, nothing required, every step skippable.
2. Describe, never judge. No warnings about wasted time; the map only shows where the hours go.
3. Every addition is shown paired with what it replaced.
4. Only funded habits become season goals. Unfunded desires stay in the list.
5. Sleep and work are fixed by default; everything else can move.

**How it connects**

- Seasons: "Make these my season" creates the goals and weekly tactics, placed in the swapped slots on the calendar.
- Calendar: the time map refines free time, which suggestions and the Sunday plan fill.
- Offline: the map and swaps work with no connection. Voice descriptions are saved and transcribed when you reconnect.

## Calendar and time

Life OS has its own calendar for tasks, tactics and free time, so the main calendar stays clear for holidays and big events.

**Views**

- **Day:** timed items pinned, Focus top 3, today's tactics, then loose items. This is the v1 Today list.
- **Week:** tactics spread across open time, the execution score, and planned nights out.
- **Season:** the 12-week view with each goal's progress.

**What the calendar shows**

| Source | Shown as | Editable in Life OS |
| --- | --- | --- |
| Life OS actions and tactics | Normal items | Yes |
| Main calendar (Google, Samsung, iCloud) | Faded blocks, so nothing is booked over them | No, read-only |
| Payday | Small markers on the day | No, set in You |

**Main calendar connection.** One-way and read-only through the phone's own calendar access: one permission covers every calendar synced to the phone, on Android and iPhone. Nothing is ever written back.

**Free time** = waking hours outside work hours (from profile setup), minus everything above. It is what suggestions and the Sunday plan fill.

**Time buckets, ordering and reminders** are unchanged from v1: at a time, by a deadline, on a day, this week, whenever; fixed times anchor the day, deadlines rise as they near; reminders get stronger as an item gets closer and more specific. Countdowns escalate the same way (quiet label, then live countdown within 48 hours, then cream under a few hours). Seasons and projects with a target date show a day count.

## Proactive suggestions

Every suggestion combines a goal you set, a real opening in your week, and a concrete first step; without all three, the app stays quiet.

| Goal or item | Opening | Suggestion |
| --- | --- | --- |
| Kitchen project | Free Saturday | "Saturday's open. Target run? Knife set, Dutch oven, cutting boards." |
| Social intention | Free Friday night | "Friday's free. Text someone?" |
| Wardrobe project + 2 Vault videos | Before a planned shopping trip | "You saved two styling videos. Watch one before Sunday?" |
| Car area, registration due | Free lunch hour tomorrow | "Registration is due in 3 weeks and the NTTA call isn't done. Tomorrow at lunch?" |

**Limits**

- Only current-season goals, items with a deadline, and areas with something due can trigger a suggestion.
- Suggestions follow due dates, not a daily quota: they appear around the due time of a task or life list item and get more frequent as the date gets close. Exact timing rules are worked out later.
- Every suggestion has three answers: **Do it** (puts it on the calendar), **Not now**, **Stop suggesting this**. "Stop" is remembered.
- The reason is always visible in one line, so a wrong guess is easy to spot and correct.

## The Vault

The Vault is for knowledge capture only, organized automatically, and it comes back to you in three ways: by purpose, by an evening shuffle, and by asking.

**Three labels, all set at save time**

- **Format**, from the link: YouTube video, social post, article, prompt, list, note, code snippet, research.
- **Topic**: AI, business, design, vibe coding, books, music, money, and so on. New topics are created as you save.
- **Purpose**: Use, Learn, Explore or Reflect. Purpose decides how the item comes back.

You can correct any label with one tap; corrections teach the labeling.

**Get the value out at save time.** Each saved item gets a short summary of its key points (a video's main ideas, an article's argument). One optional tap question: "Why'd you save this?" Coming back becomes a bonus, not homework.

**Way back 1: by purpose**

| Purpose | Examples from the current Vault | Comes back when |
| --- | --- | --- |
| Use | Bug finder prompt, Pre vibe code prompt, Consulting prompts | You start related work: pinned to the matching task or project |
| Learn | UX redesign video, Top 1% marketing strategist, Fine tuning LLMs | You have time to learn: a free Saturday morning, a long gap |
| Explore | Books to read, Films to check out, Japanese jazz | You are in that kind of moment, or you ask ("what should I watch?") |
| Reflect | Green grass theory, Allowing myself to be | In the evening journal: "Two weeks ago you wrote about…" |

**Way back 2: the evening shuffle.** Two or three items, at most twice a week: once on Saturday and once midweek. Delivered with the evening journal prompt (one notification, not two) and shown as a card in Mind that day.

- **Random with rules:** one to learn, one to explore, one wildcard that is truly random.
- **Favors the forgotten:** older saves, never-reopened items and starred items weigh more.
- **No repeats** for about two months.
- **Quick actions** on each card: Open it, Do this weekend (moves it to Life or Today), Not useful anymore, Star. "Not useful" fades an item out of future picks, so the Vault slowly cleans itself.
- **Frequency** set in You: the default of twice a week (Saturday plus one midweek evening), less often, or off.

**Way back 3: recall by asking.** Search by meaning, by voice or text: "What was that video about building a premium brand?", "the prompt I saved for finding bugs." Works even when your words don't match the title.

**Clusters.** When saves pile up on one subject, the app offers to turn them into a study list: "You've saved 9 things about marketing since September. Want a study list?"

**Notion import.** A one-time import of The Vault database. Existing Type and Topics map to Format and Topic; the 51 untyped items get labeled automatically. Personal reflections move to Thoughts, and place lists (bars, restaurants) become Life lists.

**Secrets never go in the Vault.** Passwords and API keys belong in a password manager. The importer flags items like "Stripe secret key" and "Holodeck ENV" and skips them.

## Journal and Thoughts

Both are spoken, timestamped and organized by day; the AI cleans up your words but never rewrites, summarizes or interprets them.

**Faithful cleanup (both)**

| The AI may | The AI may never |
| --- | --- |
| Fix grammar, punctuation, capitalization | Summarize, shorten or reorder ideas |
| Remove filler ("um", "like", "you know"), false starts, accidental repeats | Add anything not said: opinions, advice, "it sounds like you're feeling…" |
| Finish a broken sentence only where the meaning is obvious | Soften or polish tone; slang and voice stay |
| Split a long ramble into paragraphs where the subject changes | Guess an unclear word; it is marked \[?\] instead |

Every entry has **Show original**: the raw transcript, plus the audio if you choose to keep it.

**Journal: about your day**

- Evening prompt ("How'd today go?"), skippable; entries can be added any time.
- Multiple entries per day, each timestamped (8:12 AM, 1:40 PM, 10:05 PM), shown on one scrolling day page.
- No titles, no summaries: only your cleaned-up words.

**Thoughts: anything on your mind**

- Same cleanup, same mic, organized by day and timestamped.
- Each thought gets a **one-line summary** for skimming ("Why I keep putting off the portfolio") and a **kind**: observation, realization, frustration, goal, idea.
- A thought related to a project or intention is linked to it, so the project's Pick up here can show it.
- Ask any time: "What have I been thinking about the portfolio lately?"

## Patterns

Every two weeks the app shares a few observations, and every month a status update, built from Journal, Thoughts and behavior, so you see trends you would not notice yourself.

**Every two weeks: "What I noticed"**

Two or three short observations, for example: "You mentioned work stress in 6 of 9 entries, mostly Monday and Tuesday."

**Monthly status update**

- **Mood trend** across the month, compared with your usual: "Your entries were more negative than usual 40% of the month."
- **What you thought about most**: the top topics, and how much space each took.
- **What started out stressing you and resolved**: "Early in November you worried about the NTTA bill 4 times; by the 20th it was gone."
- **Intention progress**: "You wrote about going out 5 times, up from 1."
- **What changed from last month**.

**Rules**

1. **Evidence for every observation.** Tap it to see the entries it came from. No claim without receipts.
2. **Describe, never diagnose or advise.** "Your entries were more negative than usual," never "you seem depressed" or "try meditating." Advice only when you ask.
3. **Mood is scored per entry at save time**, so trends come from numbers, not the AI's overall impression.
4. **Baseline first.** About a month of entries is needed to learn your normal; the first update says so instead of showing percentages.

## Onboarding and payday

Setup takes about three minutes and every step can be skipped. The app is useful after the first brain dump, so nothing is gated behind it.

1. **Your rhythm:** name, work days and hours, and the evening check-in time. This defines free time.
2. **Payday:** two quick questions (below).
3. **Calendar:** one read-only permission so the app knows when you're busy. Skippable.
4. **First brain dump:** say everything on your mind at once; you review it before anything is saved.
5. **First season:** the app proposes goals from what you said; you pick one to three.

**The payday picker**

- **Question 1, cadence:** weekly, every two weeks, twice a month, monthly, or not on a schedule.
- **Question 2, next payday:** a date picker, shown as a calendar for weekly and every-two-weeks, as two dates for twice a month, and as a day of the month for monthly. A preview of the following paydays confirms the pattern.
- **Result:** Today shows "Payday, Fri Nov 20 · in 4 days", and the date appears as a small marker on the calendar. Both answers can be changed in You.

**Payday rules**

- Life OS stores only the cadence and the next date, never amounts, bills or account data.
- Skipping the question hides the countdown; nothing else changes.

## Ask

Ask is a conversation with your own data: your Vault, Journal, Thoughts and Life. It is separate from the mic, which is for capture (you talk, the app files things); Ask is for questions (you ask, the app answers).

- **Entry point:** a small animated orb in the top right of every main screen. It breathes and drifts quietly, flashes briefly when you change tabs, and opens Ask when tapped.
- **The window:** a near-full-page view that opens from the orb, with a Back button in the top right. On the phone it is full screen; on the computer it is a large window with the chat list on the left. It opens on a greeting, starter questions and your recent chats, and you can start typing at once.
- **Answers cite their sources** as tappable chips (for example Thought, Sun 6:40 PM) and quote your own words exactly. If something is not in your data, Ask says so.
- **Patterns** follow the same rules as everywhere else: descriptions with evidence, no advice unless you ask.
- **Actions** come later: Ask can propose a change (move a task to a free window) as a card with Do it and Not now. Nothing changes without your tap. Until then, answers only.
- **Scope chip:** shows what Ask is searching (Everything, Vault, Journal, and so on) and can be changed.
- **History:** conversations are saved with automatic titles, grouped by day, searchable, renameable and deletable. Deleting a chat deletes its messages for good. Chats are never used for training.
- **Memory:** no hidden memory between chats. The app's own data is the memory and is searched fresh each time, so what Ask knows is always visible and editable.
- **Offline:** chat history is readable offline. A new question needs a connection and is queued, then answered when you are back online.

## You and Settings

The You tab is a profile page: your name, the current season and last week's score, a few numbers (Vault items, Thoughts, journal days), a Life Design card, and ways to look back (past seasons, what I noticed, the monthly update, your chats with Ask). Settings is a separate page opened from You, and holds payday, your rhythm, Mind options, Ask options, calendar connection, privacy and export.

## Privacy and security

Life OS will hold journals, private thoughts and a view of your money, so privacy is decided before launch, not after.

- **Journal lock:** Mind's Journal and Thoughts open with fingerprint or face, separate from unlocking the phone.
- **Encryption at rest** for journal entries, thoughts and audio.
- **Financial data is not stored** in Life OS (only payday dates are kept; see Onboarding and payday).
- **Audio is optional:** off by default; transcripts are kept, recordings only if you choose.
- **Never used for training**, and stated plainly in the app.
- **Full export** of everything (Vault, Journal, Thoughts, Life) as readable files, any time.
- **No secrets in the Vault:** the importer and the share sheet flag passwords and keys.

## Platform and stack

The app ships first as an installable web app (a PWA) that works on a phone and on a computer, with Android as the first device since Jay is user #1 on a Samsung. A native app comes after the web app is refined, rebuilt in React Native and Expo with the same TypeScript logic. The table below lists the features that only a native app can offer; until then the PWA has no home screen widget, no pinned live countdown and no lock screen capture. A web app on a computer is part of the plan, designed as its own wide-screen layout and not a stretched phone screen: a sidebar for Today, Week, Life, Mind and You, a Capture shortcut (Cmd or Ctrl + K), a week planner with the unscheduled list beside it, and a three-pane Vault. The phone stays the default; the web app is for planning and reviewing your life on a larger screen. Both share one account (Supabase sign-in with Google) and one backend.

| Spec feature | iPhone | Android |
| --- | --- | --- |
| Nearest countdown on the lock screen | Live Activity | Pinned ongoing notification |
| Next up + Focus top 3 | Lock screen and home screen widget | Home screen widget |
| Instant capture | Action Button, Siri shortcut | Quick Settings tile, Assistant shortcut, widget |
| Save from other apps | Share sheet | Share sheet |
| Main calendar | Calendar access (iCloud, Google, Outlook) | Calendar provider (Samsung, Google) |

**AI pieces:** speech to text; an LLM step for routing, faithful cleanup, labeling, summaries and mood scores; search by meaning over Vault, Journal and Thoughts; a scheduler for suggestions and the shuffle.

## Offline always works

Life OS must open and be fully usable with no connection, or a bad one. This is a core rule, not a nice-to-have, and every feature is judged against it.

- The app shell is cached by a service worker, so it opens instantly from the home screen with no network.
- Every screen reads from a database stored on the device, never straight from the server.
- Anything you create offline (a capture, a task, a journal entry, a question for Chat) is saved on the device first and queued to sync when a connection returns.
- Chat history, Today, Life, the Vault and the Journal are all readable offline. New Chat questions wait in the queue and are answered once you are back online.
- Offline captures keep the audio and are transcribed and filed when the connection returns.
- If two devices edit the same item, the newest edit wins. That is safe for one user and an append-only journal.
- A small status dot shows synced, syncing or offline. It never blocks you.

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Client | Vite + React single page app, installable PWA | Runs fully on the device, so it opens offline. Server rendering would fight that. |
| Offline data and sync | PowerSync with a local SQLite copy per user, behind a clean interface | Queued writes and automatic sync with Supabase. A custom Dexie outbox stays as the fallback. |
| Backend and auth | Supabase: Postgres, Google sign-in, storage, scheduled jobs | One account across web and phone. Scales well past a single user. |
| Calendar | Google Calendar API, read only | Jay's Samsung calendar syncs from Google, so Google is the source. |
| AI | A provider-agnostic router with two tiers | A cheap model for cleanup and tagging, a stronger one for Chat and Patterns. Models can be swapped per task. |
| Transcription | Hosted speech to text | Most accurate. Audio is kept for the Journal. |
| Search | pgvector embeddings plus keyword search | Finds things by meaning and by exact words. |
| Notifications | Web push plus a morning email digest | Push can arrive late when the phone is offline, so the email backs up anything important. |
| Hosting and health | Vercel, separate dev and production databases, Sentry | Safe to test and refine without touching real data. |
| Native later | React Native and Expo rebuild | Shares TypeScript logic and adds widgets and lock screen capture. |

Google's sign-in stays in testing mode only briefly, because testing mode expires tokens after 7 days. The personal project runs in production, unverified, for Jay only.

## Build plan

Build order follows what Jay uses every day first, with offline working from the first milestone.

| Milestone | Scope | Done when |
| --- | --- | --- |
| Foundations | Project setup, Supabase, Google sign-in, PowerSync, installable PWA shell, offline status dot, dev and production environments | The app installs, opens with no connection, and syncs a test item both ways |
| v1: the loop | Onboarding and payday countdown, one mic with review screen, Today, Life (Actions, Areas, Projects, Intentions, Lists), Seasons and the weekly view, Google Calendar read, Thoughts, reminders by web push, desktop layout | Jay can run a full day from it, on phone and computer, offline |
| v1.5: Mind | Vault with Notion import and the twice a week shuffle, Journal with kept audio, Chat over his own data (read only, cited sources), morning email digest | Jay can capture a thought, find it later and ask Chat about it |
| v2: Jarvis | Patterns and the monthly update, smart suggestions near due dates, Learn, Explore and Reflect resurfacing | Patterns match what Jay's entries actually say |
| Native | Chat actions that change data (always behind a confirm card), native Expo app with widgets and lock screen capture, cost model and pricing for a public launch | Jay uses the native app daily; public launch is a separate decision |

Jay is the only user until the native app is done. Cost modeling and public pricing come last, before any launch.

## Scope

Build in three phases: the capture-plan loop first, then the Mind space, then the Jarvis layer that connects everything.

| Phase | What ships | Why in this order |
| --- | --- | --- |
| v1: the loop | One mic with review screen; Today; Life with actions, areas, projects, intentions, lists; in-app calendar with read-only main calendar; seasons, Sunday plan, execution score; Thoughts with faithful cleanup; reminders and countdowns by web push; installable PWA that works offline | Daily use starts here, and everything later depends on it |
| v1.5: Mind | Vault with Notion import, automatic labels, save-time summaries, recall by asking and read-only Chat with cited sources, Use items pinned to tasks, evening shuffle; Journal with evening prompt; journal lock; mood scored per entry from day one | The Vault is the biggest pain for user #1; scoring early builds the baseline patterns need |
| v2: Jarvis | Proactive suggestions; Learn, Explore and Reflect resurfacing; clusters; biweekly and monthly patterns | Needs a month of data |
| Later | Native Expo app with widgets, pinned countdown and lock screen capture; Chat actions that change data, behind confirm cards; forward-an-email to tasks; GitHub link per project; "leave by" alerts | Useful, not needed for the core loops |
| Not planned | Reading the email inbox; writing to the main calendar; live travel times for everything | Restricted permissions, clutter, or small gain |

## North Star: the trio

Life OS, Assignly and Spotsy could one day be offered as a family of apps that each work alone and work best together; this is parked, not on the build list.

- **Until then** they are marketed as three separate apps solving three different problems. If people ask for them to work together, this plan comes back.
- **When it does:** each app must already win on its own; they need a shared family look (name, logo style, voice); one shared account becomes worth building.
- **Cheap prep now:** make sure every account in Assignly and Spotsy has a verified email, and build connections as "link your account," never shared passwords.
- **Shared sign-in later** is about one to two weeks of work: Spotsy's Supabase sign-in becomes the shared account, Assignly users move across at their next login, and each keeps their existing Assignly ID so encrypted amounts stay readable.

## Decisions and open questions

**Decided**

- **Name:** "Life OS" stays as the codename for now.
- **Suggestions:** smart and tied to due dates, not a daily quota. They show up around the due time of tasks and life list items, more often as the date gets closer. Specifics worked out later.
- **Shuffle:** twice a week at most, once on Saturday and once midweek.
- **Rolled-over project items:** after 3 days they go back to the project's list in Life.
- **Audio:** journal recordings are kept by default, alongside transcripts. Encryption at rest still applies.
- **Durations:** the app quietly estimates how long things take, to warn when a day won't fit.
- **Sign-in:** Supabase sign-in with Google. Cross-device sync comes with the account.
- **Free vs. paid:** the private version is for Jay only. Public pricing waits until just before launch, after modeling AI and voice API costs per user.
- Web app and PWA first, native Expo app later.
- Offline always works: local database on the device, with queued sync.
- Stack: Vite + React, PowerSync + Supabase, Google Calendar API, provider-agnostic AI router, hosted transcription, pgvector search, web push plus email digest, Vercel hosting.
