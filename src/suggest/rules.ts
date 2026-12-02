// Suggestions (pure rules, tested in rules.test.ts). Spec: every suggestion pairs a goal you set with a real
// opening in your week and a concrete first step; without all three the app stays quiet. Only items with a
// deadline, current-season goals and their tactics can trigger one. Due-date driven, not a daily quota.

import { activeIn, done as doneCount, mondayOf, planned, type Goal, type Log, type Tactic, type TacticWeek } from '../season/rules'

export type Rhythm = { work_days: string; work_start: string; work_end: string }
export type Task = { id: string; kind: string; title: string; parent: string | null; due: string | null; time: string | null; done: number; item_type: string | null }
export type Answer = { key: string; answer: string } // not_now | stop | done

export type Opening = { day: string; start: string; end: string }
export type Suggestion = {
  key: string // answered "Not now" / "Do it" by this key
  stopKey: string // "Stop suggesting this" by this key
  why: string // the reason, one line
  text: string
  opening: Opening
  /** What Do it changes: tasks to put on the opening, or a new action to add. */
  act: { kind: 'schedule'; ids: string[] } | { kind: 'add'; title: string; parent: string | null }
  urgency: number // lower = more urgent
}

const DAY = 86_400_000
const WAKE = '08:00'
const SLEEP = '22:00'
const MIN = 60 // an opening is at least an hour
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const at = (day: string) => Date.parse(`${day}T12:00:00Z`)
export const addDays = (day: string, n: number) => new Date(at(day) + n * DAY).toISOString().slice(0, 10)
const daysBetween = (a: string, b: string) => Math.round((at(b) - at(a)) / DAY)
const wd = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay()
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const clock = (t: string) => { const h = Number(t.slice(0, 2)); const m = t.slice(3, 5); return `${h % 12 || 12}${m === '00' ? '' : `:${m}`} ${h < 12 ? 'AM' : 'PM'}` }

/**
 * Free stretches of an hour or more on one day: waking hours (8 AM to 10 PM) outside work hours (on work days, after work),
 * minus anything already at a set time (each taken as an hour). On today, only from 30 minutes from now.
 */
export function openings(day: string, rhythm: Rhythm, timed: { due: string; time: string }[], today: string, nowMin: number): Opening[] {
  if (day < today) return []
  const busy: [number, number][] = []
  // Work days: the time before work isn't offered; evenings are.
  if (rhythm.work_days.includes(String(wd(day)))) busy.push([0, mins(rhythm.work_end)])
  for (const t of timed) if (t.due === day) busy.push([mins(t.time), mins(t.time) + 60])
  if (day === today) busy.push([0, Math.ceil((nowMin + 30) / 30) * 30])
  busy.sort((a, b) => a[0] - b[0])
  const out: Opening[] = []
  let from = mins(WAKE)
  for (const [s, e] of [...busy, [mins(SLEEP), 24 * 60] as [number, number]]) {
    if (s - from >= MIN) out.push({ day, start: hhmm(from), end: hhmm(Math.min(s, mins(SLEEP))) })
    from = Math.max(from, e)
  }
  return out
}

/** "tonight at 6 PM", "tomorrow at 9 AM", "Saturday at 9 AM" */
export function slotLabel(o: Opening, today: string) {
  const d = daysBetween(today, o.day)
  const day = d === 0 ? (mins(o.start) >= 17 * 60 ? 'Tonight' : 'Today') : d === 1 ? 'Tomorrow' : WEEKDAYS[wd(o.day)]
  return `${day} at ${clock(o.start)}`
}

/** "tomorrow", "Friday", "in 2 weeks" */
export function dueLabel(due: string, today: string) {
  const d = daysBetween(today, due)
  if (d === 1) return 'tomorrow'
  if (d < 7) return WEEKDAYS[wd(due)]
  return `in ${Math.round(d / 7)} week${Math.round(d / 7) === 1 ? '' : 's'}`
}

/** The free part of a day the opening sits in, for the reason line: "free Wednesday evening". */
function freeLabel(o: Opening, today: string) {
  const d = daysBetween(today, o.day)
  const part = mins(o.start) >= 17 * 60 ? 'evening' : mins(o.start) >= 12 * 60 ? 'afternoon' : 'morning'
  return d === 0 ? (part === 'evening' ? 'free tonight' : `free this ${part}`) : d === 1 ? `free tomorrow ${part}` : `free ${WEEKDAYS[wd(o.day)]} ${part}`
}

/** A task comes up 7 days before its due date, then 3, then 1: more often as the date gets close. */
export const stage = (daysLeft: number) => (daysLeft <= 1 ? 1 : daysLeft <= 3 ? 3 : daysLeft <= 7 ? 7 : null)

export type Input = {
  today: string
  nowMin: number
  rhythm: Rhythm
  tasks: Task[] // open actions and project items
  goals: Goal[] // current season's goals
  tactics: Tactic[]
  plans: TacticWeek[]
  logs: Log[]
  answers: Answer[]
}

export function suggestions(x: Input): Suggestion[] {
  const timed = x.tasks.filter((t): t is Task & { due: string; time: string } => !!t.due && !!t.time && !t.done)
  const answered = new Set(x.answers.map((a) => a.key))
  const open = (day: string) => openings(day, x.rhythm, timed, x.today, x.nowMin)
  const first = (days: string[], pick: (o: Opening) => boolean = () => true) => days.flatMap(open).find(pick) ?? null
  const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => addDays(x.today, from + i))
  const out: Suggestion[] = []

  // 1. Tasks with a due date and no time yet.
  for (const t of x.tasks) {
    if (t.done || !t.due || t.time || (t.kind === 'project_item' && (t.item_type ?? 'task') !== 'task')) continue
    const left = daysBetween(x.today, t.due)
    const s = left >= 1 ? stage(left) : null
    if (!s) continue
    const key = `task:${t.id}:${s}`
    if (answered.has(key) || answered.has(`task:${t.id}`)) continue
    const o = first(range(0, left - 1))
    if (!o) continue
    out.push({
      key, stopKey: `task:${t.id}`, opening: o, urgency: left,
      why: [t.parent ?? (t.kind === 'project_item' ? 'Project' : 'Task'), `due ${dueLabel(t.due, x.today)}`, freeLabel(o, x.today)].join(', '),
      text: `${t.title} is due ${dueLabel(t.due, x.today)}. ${slotLabel(o, x.today)}?`,
      act: { kind: 'schedule', ids: [t.id] },
    })
  }

  // 2. Season goals linked to a project: before a free weekend (Thursday or Friday), batch up to 3 of its tasks.
  const weekday = wd(x.today)
  if (weekday === 4 || weekday === 5) {
    const sat = addDays(x.today, 6 - weekday)
    for (const g of x.goals.filter((g) => g.link_kind === 'project' && g.link_name)) {
      const items = x.tasks.filter((t) => t.kind === 'project_item' && t.parent === g.link_name && !t.done && !t.due && (t.item_type ?? 'task') === 'task').slice(0, 3)
      if (!items.length) continue
      const key = `project:${g.link_name}:${sat}`
      if (answered.has(key) || answered.has(`project:${g.link_name}`)) continue
      const o = first([sat, addDays(sat, 1)], (o) => mins(o.end) - mins(o.start) >= 120)
      if (!o) continue
      out.push({
        key, stopKey: `project:${g.link_name}`, opening: o, urgency: 5,
        why: `${g.short || g.title} goal, ${freeLabel(o, x.today).replace(/ (morning|afternoon|evening)$/, '')}`,
        text: `${WEEKDAYS[wd(o.day)]}'s open. Time for ${g.link_name}? ${items.map((i) => i.title).join(', ')}.`,
        act: { kind: 'schedule', ids: items.map((i) => i.id) },
      })
    }
  }

  // 3. A tactic falling behind mid-week (Wednesday or Thursday), with a free evening tonight or tomorrow.
  if (weekday === 3 || weekday === 4) {
    const week = mondayOf(x.today)
    const elapsed = daysBetween(week, x.today) + 1 // Mon = 1 ... Thu = 4
    for (const t of x.tactics.filter((t) => activeIn(t, week))) {
      const p = planned(t, week, x.plans)
      const d = doneCount(t, week, x.logs)
      if (!p || d >= p || d >= Math.floor((p * elapsed) / 7)) continue // on pace
      const key = `tactic:${t.id}:${week}`
      if (answered.has(key) || answered.has(`tactic:${t.id}`)) continue
      const o = first([x.today, addDays(x.today, 1)], (o) => mins(o.start) >= 17 * 60 || !x.rhythm.work_days.includes(String(wd(o.day))))
      if (!o) continue
      const goal = x.goals.find((g) => g.id === t.goal_id)
      out.push({
        key, stopKey: `tactic:${t.id}`, opening: o, urgency: 2,
        why: `${goal?.short || goal?.title || 'Season'} tactic, ${d} of ${p} this week`,
        text: `${t.title}: ${d} of ${p} this week. ${slotLabel(o, x.today)}?`,
        act: { kind: 'add', title: t.title, parent: goal?.link_kind === 'project' ? goal.link_name : null },
      })
    }
  }

  return out.sort((a, b) => a.urgency - b.urgency)
}
