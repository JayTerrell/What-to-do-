// Life's rules as plain functions (tested in rules.test.ts). Days are "YYYY-MM-DD" local.
import { carriedDays, dayOf, PROJECT_ROLLOVER_DAYS } from '../today/rules'

export type Row = {
  id: string
  kind: string
  title: string
  parent: string | null
  due: string | null
  time: string | null
  done: number
  done_at: string | null
  item_type: 'task' | 'idea' | 'note' | null
  opened_at: string | null
  created_at: string
  url?: string | null
}

/** A project with nothing done and not opened for this long is "Resting". */
export const RESTING_DAYS = 14

export type ProjectSummary = {
  name: string
  id: string | null // the project entry, if one exists (projects can start as a parent name only)
  total: number
  done: number
  next: Row | null
  newSince: number
  resting: boolean
}

const isTask = (r: Row) => r.kind === 'project_item' && (r.item_type ?? 'task') === 'task'

export function projects(rows: Row[], now: Date): ProjectSummary[] {
  const names = new Map<string, Row | null>()
  for (const r of rows) {
    if (r.kind === 'project') names.set(r.title, r)
    else if (r.kind === 'project_item' && r.parent && !names.has(r.parent)) names.set(r.parent, null)
  }
  return [...names].map(([name, p]) => projectSummary(name, p, rows.filter((r) => r.kind === 'project_item' && r.parent === name), now))
    .sort((a, b) => Number(a.resting) - Number(b.resting) || a.name.localeCompare(b.name))
}

export function projectSummary(name: string, p: Row | null, items: Row[], now: Date): ProjectSummary {
  const tasks = items.filter(isTask)
  const open = tasks.filter((t) => !t.done).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const seen = p?.opened_at ?? null
  // "Touched" = something you did: opened it, checked a task off, or created it. New captures don't count.
  const touches = [p?.created_at, seen, ...tasks.map((t) => t.done_at)].filter(Boolean) as string[]
  const last = touches.sort().at(-1) ?? items.map((i) => i.created_at).sort()[0]
  const resting = !!last && now.getTime() - new Date(last).getTime() > RESTING_DAYS * 86_400_000
  return {
    name, id: p?.id ?? null, total: tasks.length, done: tasks.length - open.length, next: open[0] ?? null,
    newSince: seen ? items.filter((i) => i.created_at > seen).length : 0, resting,
  }
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

/** "4 of 7 done · next: knife set", "Resting · 1 new item since last visit" */
export function projectLine(s: ProjectSummary) {
  const parts: string[] = []
  if (s.resting) parts.push('Resting')
  if (s.total) parts.push(`${s.done} of ${s.total} done`)
  if (!s.resting && s.next) parts.push(`next: ${s.next.title.charAt(0).toLowerCase()}${s.next.title.slice(1)}`)
  if (s.newSince) parts.push(`${plural(s.newSince, 'new item')} since last visit`)
  return parts.join(' · ')
}

/** "today", "tomorrow", "Thu", "in 12 days", "in 3 weeks" */
export function dueIn(day: string, now: Date) {
  const today = dayOf(now)
  const n = Math.round((new Date(`${day}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86_400_000)
  if (n <= 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n < 7) return new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })
  if (n < 14) return `in ${n} days`
  if (n < 60) return `in ${Math.round(n / 7)} weeks`
  return `in ${Math.round(n / 30)} months`
}

/** An area's one line: the next due thing, or payday for Money, or "Nothing due". */
export function areaLine(actions: Row[], now: Date, payday?: string) {
  const next = actions.filter((a) => !a.done && a.due).sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''))[0]
  if (next && (!payday || next.due! <= payday)) return `${next.title} due ${dueIn(next.due!, now)}`
  if (payday) return `Payday ${dueIn(payday, now) === 'today' ? 'today' : dueIn(payday, now)}`
  return 'Nothing due'
}

/** Money is where payday lives. */
export const isMoney = (area: string) => area.trim().toLowerCase() === 'money'

/** Project tasks carried 1-2 days past their day: "Rolled over 2 days, goes back to Life tomorrow". */
export function rolledOver(r: Row, now: Date) {
  const n = carriedDays(r, now)
  if (!isTask(r) || n < 1 || n >= PROJECT_ROLLOVER_DAYS) return null
  const left = PROJECT_ROLLOVER_DAYS - n
  return `Rolled over ${plural(n, 'day')}, goes back to Life ${left === 1 ? 'tomorrow' : `in ${left} days`}`
}
