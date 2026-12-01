// Season rules (12 Week Year), as plain functions. Tested in rules.test.ts.
// Days are "YYYY-MM-DD" local; weeks are named by their Monday.
import { addDays, dayOf } from '../today/rules'

export type Season = { id: string; start: string; ended_at: string | null; created_at: string }
export type Goal = { id: string; season_id: string; title: string; short: string | null; link_kind: string | null; link_name: string | null; position: number }
export type Tactic = { id: string; goal_id: string; title: string; per_week: number; start_week: string; end_week: string | null }
export type TacticWeek = { tactic_id: string; week: string; planned: number }
export type Log = { id: string; tactic_id: string; week: string; done_at: string }

export const WEEKS = 12
export const TARGET = 0.85

/** The Monday of the week `day` is in. */
export function mondayOf(day: string) {
  const d = new Date(`${day}T12:00:00`)
  return addDays(day, -((d.getDay() + 6) % 7))
}

/** Week number in the season: 1..12, 13 = review week, 14+ = over, 0 or less = not started. */
export const weekNumber = (s: Pick<Season, 'start'>, day: string) =>
  Math.floor((new Date(`${mondayOf(day)}T12:00:00`).getTime() - new Date(`${s.start}T12:00:00`).getTime()) / (7 * 86_400_000)) + 1

export const weekStart = (s: Pick<Season, 'start'>, n: number) => addDays(s.start, (n - 1) * 7)
export const lastDay = (s: Pick<Season, 'start'>) => addDays(s.start, WEEKS * 7 - 1) // Sunday of week 12
export const reviewDay = (s: Pick<Season, 'start'>) => addDays(s.start, WEEKS * 7) // Monday of week 13

/** The season that is still going (started, not ended). Review week counts as going. */
export const activeSeason = (seasons: Season[]) =>
  seasons.filter((s) => !s.ended_at).sort((a, b) => b.start.localeCompare(a.start))[0] ?? null

/** "Q4": the quarter the season starts in. */
export const seasonName = (s: Pick<Season, 'start'>) => `Q${Math.ceil(Number(s.start.slice(5, 7)) / 3)}`

const fmt = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
/** "Oct 5 – Dec 27" */
export const seasonRange = (s: Pick<Season, 'start'>) => `${fmt(s.start)} – ${fmt(lastDay(s))}`

/** Does this tactic count in `week`? */
export const activeIn = (t: Tactic, week: string) => t.start_week <= week && (!t.end_week || week < t.end_week)

/** Times planned for `week`: the latest weekly plan at or before it, else the tactic's own number. */
export function planned(t: Tactic, week: string, plans: TacticWeek[]) {
  if (!activeIn(t, week)) return 0
  const p = plans.filter((x) => x.tactic_id === t.id && x.week <= week).sort((a, b) => b.week.localeCompare(a.week))[0]
  return p ? p.planned : t.per_week
}

export const done = (t: Tactic, week: string, logs: Log[]) => logs.filter((l) => l.tactic_id === t.id && l.week === week).length

/** Execution for a set of tactics in one week: done ÷ planned (extra beyond the plan doesn't count). Null if nothing planned. */
export function weekScore(ts: Tactic[], week: string, plans: TacticWeek[], logs: Log[]) {
  let p = 0
  let d = 0
  for (const t of ts) {
    const n = planned(t, week, plans)
    p += n
    d += Math.min(done(t, week, logs), n)
  }
  return p ? d / p : null
}

/** Weekly scores for weeks 1..12 (null for weeks not reached yet or with nothing planned). */
export function seasonScores(s: Season, ts: Tactic[], plans: TacticWeek[], logs: Log[], today: string) {
  const now = weekNumber(s, today)
  return Array.from({ length: WEEKS }, (_, i) => (i + 1 <= now ? weekScore(ts, weekStart(s, i + 1), plans, logs) : null))
}

/** Season-to-date execution for some tactics (weeks 1..now, current week included). */
export function toDate(s: Season, ts: Tactic[], plans: TacticWeek[], logs: Log[], today: string) {
  const now = Math.min(weekNumber(s, today), WEEKS)
  let p = 0
  let d = 0
  for (let n = 1; n <= now; n++) {
    const w = weekStart(s, n)
    for (const t of ts) {
      const k = planned(t, w, plans)
      p += k
      d += Math.min(done(t, w, logs), k)
    }
  }
  return p ? d / p : null
}

/** How many of the last 3 finished weeks missed 85% for these tactics. */
export function recentMisses(s: Season, ts: Tactic[], plans: TacticWeek[], logs: Log[], today: string) {
  const now = weekNumber(s, today)
  let misses = 0
  let weeks = 0
  for (let n = Math.max(1, now - 3); n < now && n <= WEEKS; n++) {
    const sc = weekScore(ts, weekStart(s, n), plans, logs)
    if (sc === null) continue
    weeks++
    if (sc < TARGET) misses++
  }
  return { misses, weeks }
}

/** Slipping = missed 85% last week, or behind pace this week with no finished week yet. */
export function slipping(s: Season, ts: Tactic[], plans: TacticWeek[], logs: Log[], today: string) {
  const now = weekNumber(s, today)
  if (now > 1 && now <= WEEKS + 1) {
    const last = weekScore(ts, weekStart(s, now - 1), plans, logs)
    if (last !== null) return last < TARGET
  }
  // First week: behind pace = fewer done than the share of the week that has passed.
  const w = mondayOf(today)
  const dayIndex = (new Date(`${today}T12:00:00`).getDay() + 6) % 7 // Mon 0 .. Sun 6
  let p = 0
  let d = 0
  for (const t of ts) { p += planned(t, w, plans); d += Math.min(done(t, w, logs), planned(t, w, plans)) }
  return p > 0 && d < Math.floor((p * dayIndex) / 7)
}

const listWords = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)

/** "Week 7 of 12. Kitchen is on track, social is slipping." */
export function statusLine(s: Season, goals: Goal[], ts: Tactic[], plans: TacticWeek[], logs: Log[], today: string) {
  const n = weekNumber(s, today)
  if (n > WEEKS) return 'Review week. Carry it, change it, or let it go.'
  const head = `Week ${Math.max(n, 1)} of ${WEEKS}.`
  if (!goals.length) return head
  const name = (g: Goal) => g.short || g.title
  const slip = goals.filter((g) => slipping(s, ts.filter((t) => t.goal_id === g.id), plans, logs, today))
  const ok = goals.filter((g) => !slip.includes(g))
  if (!slip.length) return `${head} ${goals.length === 1 ? `${name(goals[0])} is` : 'Everything is'} on track.`
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1)
  const lower = (x: string) => x.charAt(0).toLowerCase() + x.slice(1)
  if (!ok.length) return `${head} ${cap(listWords(slip.map(name)))} ${slip.length === 1 ? 'is' : 'are'} slipping.`
  return `${head} ${cap(listWords(ok.map(name)))} ${ok.length === 1 ? 'is' : 'are'} on track, ${lower(listWords(slip.map(name)))} ${slip.length === 1 ? 'is' : 'are'} slipping.`
}

/** The week the plan screen edits: on Sunday, the coming week; otherwise this week. */
export const planWeek = (today: string) => (new Date(`${today}T12:00:00`).getDay() === 0 ? addDays(today, 1) : mondayOf(today))

/** Sunday: is there a plan for the coming week yet? (Any tactic_weeks row for it.) */
export const needsSundayPlan = (today: string, plans: TacticWeek[], season: Season | null) =>
  !!season && new Date(`${today}T12:00:00`).getDay() === 0 && weekNumber(season, addDays(today, 1)) <= WEEKS &&
  !plans.some((p) => p.week === addDays(today, 1))

export const pct = (x: number | null) => (x === null ? '' : `${Math.round(x * 100)}%`)
export { dayOf }
