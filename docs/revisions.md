# Revisions queue

Jay lists revisions; nothing is built until he says go, then all are done in one batch.

## Pending
1. **Today v1** (decided Dec 1)
   - What shows: things timed today, due today, or with a deadline within 7 days. "Whenever" items stay in Life under their area.
   - Focus top 3: picked by the app (ranked by deadline and time). No manual swap.
   - Summary line: built-in rule for now, works offline (e.g. "3 things today. Nearest: Call NTTA, due Thu."). Gemma-written later.
   - Checked-off items stay crossed out until tomorrow, then leave Today.
   - Countdowns: quiet date label, live countdown within 48 hours, cream highlight in the final few hours.
   - Tap an item: edit sheet (title, date, time, area, delete).
   - Later today: your own timed items (work hours and calendar events arrive with onboarding and Google Calendar).
   - Capture learns times ("at 12:15", "Friday morning"), not just dates. Needs a `route` redeploy.
   - Unfinished items roll forward; nothing is ever overdue.
   - Not now: season chips (Seasons), payday card (onboarding), suggestion card (v2).
2. **Something changed + What moved** (from the Life OS v3 prototype, Dec 11)
   - Say or type what changed ("the dealership can't fit me until 11, groceries tonight"). Same mic, a new capture mode (`captures.mode = 'change'`, like journal mode), so transcribe and the capture queue are reused.
   - A new mode in the `route` fn (or a small new fn) gets the open Today and this-week items (id, title, day, time) plus the words. It returns only proposed changes: move to a day or time, push by an amount, mark done, drop. It never invents items (new things still go through normal capture).
   - A pure, tested function (`src/today/changes.ts`) checks each proposal, works out the before and after, and which items changed. Same pattern as Patterns' `safeLine`: the AI proposes, rules decide.
   - "What moved" screen (v3 board 12): one card per item, `9:00 AM -> 11:00 AM`, plus a reason. Reasons are the user's own words quoted back, not AI-written. "Focus #2 -> #1" only shows if the Focus top 3 really changed (computed by the Today rules). The reminder note ("alert moved to 10:45") is computed from the 10-minute reminder rule.
   - Nothing is saved until "Looks right" (this is the confirm card Chat actions also need). "Not quite, let me explain" goes back to the words to edit and re-run. Dropping an item uses the normal delete confirm.
   - Needs a connection (AI call). Offline: it says so and keeps the words, same as capture.
   - Open question for Jay: where the entry point lives (a "Something changed" link on Today, or a toggle on the mic screen).
   - Needs Jay to redeploy the edge fn from the Supabase dashboard. No new table in v1.
   - Left out from v3: the Dial view, the three planning styles, the lock screen countdown, review-step questions.

## Later
- Progress tracker: weekly and monthly count of things accomplished (Jay, Dec 1). Do not spec yet.
- Live transcription while talking (send audio chunks to Venice every few seconds, final clean pass at the end).

## Done
- Delete: captures on You (×, confirm), filed items on Today/Life/Mind (×, confirm; groups delete their items) (Nov 19)
- Capture rework: Record screen (nothing records until tapped; Record/Pause/Resume, Start over, That's everything; Cancel discards without asking), Words screen (Add more, Edit, Done; Cancel confirms), sorting in background, Review (Cancel confirms) (Nov 19)
- Mic moved to the middle of the phone nav (Nov 19)
- Polish pass (Dec 3): motion system with screen transitions, visible Transcribing/Sorting/Saving/Saved states, Captures history, Save button on every setting. Scrolling left as is (Jay's call). Page-turn transition experiments are still open.
