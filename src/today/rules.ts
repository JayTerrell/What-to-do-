// Today's rules, as plain functions so they can be tested without a screen.
// Dates are local calendar days ("YYYY-MM-DD"); times are "HH:MM" (24h).

export type TodayItem = {
  id: string
  kind?: 'action' | 'project_item' // project tasks show on Today once you choose Do today
  title: string
  parent: string | null
  due: string | null
  time: string | null
  done: number
  done_at: string | null
  created_at: string
  url?: string | null // e.g. a Vault item you put on "This weekend"
}

export const dayOf = (d: Date) => d.toLocaleDateString('en-CA') // YYYY-MM-DD in local time

export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00`)
  d.setDate(d.getDate() + n)
  return dayOf(d)
}

/**
 * On Today: open actions due within the next 7 days (anything earlier rolls forward; nothing
 * is ever overdue), plus actions checked off today, which stay crossed out until tomorrow.
 * Actions with no date ("whenever") live in Life only.
 */
export function onToday(e: TodayItem, now: Date) {
  const today = dayOf(now)
  // Checked off today stays crossed out until tomorrow, if it was on Today (it had a day).
  if (e.done) return !!e.done_at && dayOf(new Date(e.done_at)) === today && !!e.due
  if (e.kind === 'project_item' && carriedDays(e, now) >= PROJECT_ROLLOVER_DAYS) return false
  return !!e.due && e.due <= addDays(today, 7)
}

/** A project task left undone on Today this many days goes back to its project. */
export const PROJECT_ROLLOVER_DAYS = 3

/** How many days an undone item has been carried past its day (0 if not carried). */
export function carriedDays(e: Pick<TodayItem, 'due' | 'done'>, now: Date) {
  if (e.done || !e.due) return 0
  const ms = new Date(`${dayOf(now)}T12:00:00`).getTime() - new Date(`${e.due}T12:00:00`).getTime()
  return Math.max(0, Math.round(ms / 86_400_000))
}

/** Carried over from an earlier day: it rolls forward to today, without its old clock time. */
export const carried = (e: Pick<TodayItem, 'due'>, now: Date) => !!e.due && e.due < dayOf(now)

/** The moment an item is due: its time, or the end of its day. Carried-over items are due by the end of today. */
export function deadline(e: Pick<TodayItem, 'due' | 'time'>, now: Date) {
  if (!e.due) return null
  if (carried(e, now)) return new Date(`${dayOf(now)}T23:59:00`)
  return new Date(`${e.due}T${e.time ?? '23:59'}:00`)
}

/** The clock time to show, if any (not for carried-over items: that time has passed). */
export const shownTime = (e: Pick<TodayItem, 'due' | 'time'>, now: Date) => (carried(e, now) ? null : e.time)

/** Nearest deadline first; timed before untimed on the same moment; then oldest first. Done items keep their place. */
export function rank(items: TodayItem[], now: Date) {
  const key = (e: TodayItem) => deadline(e, now)?.getTime() ?? Number.MAX_SAFE_INTEGER
  return [...items].sort((a, b) => key(a) - key(b) || a.created_at.localeCompare(b.created_at))
}

/** Focus is the top 3; the rest of the week follows. */
export function split(items: TodayItem[], now: Date) {
  const ranked = rank(items.filter((e) => onToday(e, now)), now)
  return { focus: ranked.slice(0, 3), week: ranked.slice(3) }
}

/** Items with a time today, in clock order (the "Later today" timeline). */
export function timeline(items: TodayItem[], now: Date) {
  const today = dayOf(now)
  return items
    .filter((e) => onToday(e, now) && e.time && e.due === today)
    .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
}

export type Countdown = { text: string; tone: 'quiet' | 'live' | 'final' }

const FINAL_HOURS = 3

/**
 * Countdowns get stronger as a deadline nears: a quiet day label, then a live countdown
 * within 48 hours, then the final hours highlighted. Done items show nothing.
 */
export function countdown(e: TodayItem, now: Date): Countdown | null {
  if (e.done) return null
  const at = deadline(e, now)
  if (!at) return null
  const ms = at.getTime() - now.getTime()
  if (ms <= 0) return { text: 'Today', tone: 'final' }
  const hours = ms / 3_600_000
  if (hours > 48) {
    const sameWeek = (e.due ?? '') <= addDays(dayOf(now), 6)
    const label = sameWeek
      ? at.toLocaleDateString('en-US', { weekday: 'short' })
      : at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    return { text: label, tone: 'quiet' }
  }
  const d = Math.floor(hours / 24)
  const h = Math.floor(hours % 24)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  const text = d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`
  return { text, tone: hours <= FINAL_HOURS ? 'final' : 'live' }
}

export const clock = (time: string) =>
  new Date(`2000-01-01T${time}:00`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

/** The line at the top of Today, written by rule (works offline). Gemma will write it later. */
export function summary(items: TodayItem[], now: Date) {
  const today = dayOf(now)
  const mine = items.filter((e) => onToday(e, now))
  if (!mine.length) return null
  const open = mine.filter((e) => !e.done)
  if (!open.length) return 'All done for today.'
  const dueToday = open.filter((e) => (e.due ?? '') <= today).length
  const first = dueToday === 0 ? 'Nothing due today.' : dueToday === 1 ? 'One thing today.' : `${dueToday} things today.`
  const nowTime = now.toTimeString().slice(0, 5)
  const next = open
    .filter((e) => e.time && e.due === today && e.time >= nowTime)
    .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))[0]
  if (next) return `${first} Next: ${next.title} at ${clock(next.time!)}.`
  const nearest = rank(open, now)[0]
  const when = (nearest.due ?? '') <= today ? 'today' : new Date(`${nearest.due}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })
  return `${first} Nearest: ${nearest.title}, due ${when}.`
}
