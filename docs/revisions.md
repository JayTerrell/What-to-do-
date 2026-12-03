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

## Polish pass: motion, loading and saving states (Jay, Dec 3, not built yet)
- App feels cheap: almost nothing animates (4 transitions in the whole CSS). Everything should feel intentional, like a premium wellness app.
- Scrolling: subtle inertia, never reaching full finger speed; soft start and stop. (Phone scrolling is native, so the phone version is an experiment.)
- Screens and tabs: no instant swaps. Soft transition on every tab change and on opening a project, list, area, chat, settings page. Page-turn style experiments come later.
- Voice flow: visible Transcribing, Sorting and Saving states, then a clear Saved moment before returning. Today should show what was just filed.
- Past voice entries: the list is gone from the app (You only shows unfiled captures). Bring back a Captures history.
- Settings: a Save button on every settings change, with Saving then Saved.
- Rules: no skeleton loaders (design rules); respect reduced motion; nothing breaks offline.

## Later
- Progress tracker: weekly and monthly count of things accomplished (Jay, Dec 1). Do not spec yet.
- Live transcription while talking (send audio chunks to Venice every few seconds, final clean pass at the end).

## Done
- Delete: captures on You (×, confirm), filed items on Today/Life/Mind (×, confirm; groups delete their items) (Nov 19)
- Capture rework: Record screen (nothing records until tapped; Record/Pause/Resume, Start over, That's everything; Cancel discards without asking), Words screen (Add more, Edit, Done; Cancel confirms), sorting in background, Review (Cancel confirms) (Nov 19)
- Mic moved to the middle of the phone nav (Nov 19)
