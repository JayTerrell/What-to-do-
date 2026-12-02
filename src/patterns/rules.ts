// Patterns (pure rules, tested in rules.test.ts). Every number comes from here, never from the AI:
// the AI only tags topics (before) and rewords the drafted sentences (after), keeping every number.
// Rules from the spec: evidence for every observation, describe never advise, mood from per-entry scores,
// and baseline first (about a month of entries before comparing with "your usual").

export type PEntry = {
  id: string
  kind: string // journal | thought
  created_at: string
  mood: number | null // -2..2, scored at save
  themes: string | null // JSON array of topics
  about_intention: string | null
}

export type Fact = {
  id: string
  title: string
  tag: string | null // "Up from 3", "4 thoughts"
  draft: string // the sentence the rules wrote; the AI may reword it, keeping every number
  evidence: string[] // entry ids
}

export type MoodPoint = { at: string; v: number }

export type Noticed = {
  learning: boolean
  entries: number
  mood: { points: MoodPoint[]; avg: number | null; usual: number | null; lowestDay: string | null }
  facts: Fact[]
}

export type Monthly = {
  learning: boolean
  entries: number
  month: string // "October"
  moodFact: Fact | null
  topics: { name: string; pct: number; evidence: string[] }[]
  resolved: Fact | null
  intentions: Fact[]
  words: { added: string[]; used: string[] }
  headlineDraft: string
}

// --- Time -------------------------------------------------------------------------------------

const DAY = 86_400_000
export const ANCHOR = '2026-11-02' // a Monday; "What I noticed" covers two weeks, Monday to Sunday
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const at = (day: string) => Date.parse(`${day}T12:00:00Z`)
export const addDays = (day: string, n: number) => new Date(at(day) + n * DAY).toISOString().slice(0, 10)
const between = (day: string, a: string, b: string) => day >= a && day <= b
/** Local calendar day and hour of a stored time. */
export const localDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA')
const localHour = (iso: string) => new Date(iso).getHours()
const weekday = (iso: string) => new Date(iso).getDay()
export const shortDate = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** The last finished two-week window ("Nov 16 to 29"), or null before the first one ends. */
export function noticedPeriod(today: string) {
  const idx = Math.floor((at(today) - at(ANCHOR)) / (14 * DAY))
  if (idx < 1) return null
  const start = addDays(ANCHOR, (idx - 1) * 14)
  return { start, end: addDays(start, 13) }
}

/** Last month, e.g. on Dec 2: Nov 1 to Nov 30. */
export function monthlyPeriod(today: string) {
  const [y, m] = today.split('-').map(Number)
  const start = new Date(Date.UTC(m === 1 ? y - 1 : y, m === 1 ? 11 : m - 2, 1)).toISOString().slice(0, 10)
  const end = addDays(`${today.slice(0, 7)}-01`, -1)
  return { start, end, name: MONTHS[Number(start.slice(5, 7)) - 1] }
}

/** "Nov 16 to 29", "Nov 30 to Dec 13" */
export function periodLabel(start: string, end: string) {
  const s = shortDate(start)
  return start.slice(0, 7) === end.slice(0, 7) ? `${s} to ${Number(end.slice(8))}` : `${s} to ${shortDate(end)}`
}

// --- Numbers ----------------------------------------------------------------------------------

/** Mood on the boards' 0 to 10 scale (entries are scored -2..2). */
export const score = (mood: number) => (mood + 2) * 2.5
const one = (n: number) => Math.round(n * 10) / 10
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
export const themesOf = (e: PEntry): string[] => { try { const t = JSON.parse(e.themes ?? '[]'); return Array.isArray(t) ? t : [] } catch { return [] } }
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const plural = (n: number, word: string) => `${n} ${n === 1 ? word : word === 'entry' ? 'entries' : `${word}s`}`

/** Baseline first: about a month of history and 20 scored entries before comparing with "your usual". */
export function isLearning(all: PEntry[], start: string) {
  const before = all.filter((e) => localDay(e.created_at) < start)
  const first = before.map((e) => localDay(e.created_at)).sort()[0]
  return before.filter((e) => e.mood !== null).length < 20 || !first || first > addDays(start, -28)
}

function usual(all: PEntry[], start: string) {
  return mean(all.filter((e) => e.mood !== null && between(localDay(e.created_at), addDays(start, -120), addDays(start, -1))).map((e) => score(e.mood!)))
}

// --- What I noticed (two weeks) ----------------------------------------------------------------

export function noticed(all: PEntry[], start: string, end: string): Noticed {
  const inP = all.filter((e) => between(localDay(e.created_at), start, end)).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const prev = all.filter((e) => between(localDay(e.created_at), addDays(start, -14), addDays(start, -1)))
  const learning = isLearning(all, start)
  const scored = inP.filter((e) => e.mood !== null)

  // Mood by entry, average against your usual, lowest weekday.
  const byDay = new Map<number, number[]>()
  for (const e of scored) byDay.set(weekday(e.created_at), [...(byDay.get(weekday(e.created_at)) ?? []), score(e.mood!)])
  const days = [...byDay].filter(([, v]) => v.length >= 2)
  const lowest = days.length >= 2 ? days.sort((a, b) => mean(a[1])! - mean(b[1])!)[0][0] : null
  const avg = mean(scored.map((e) => score(e.mood!)))
  const mood = {
    points: scored.map((e) => ({ at: e.created_at, v: score(e.mood!) })),
    avg: avg === null ? null : one(avg),
    usual: learning ? null : (() => { const u = usual(all, start); return u === null ? null : one(u) })(),
    lowestDay: lowest === null ? null : WEEKDAYS[lowest],
  }

  // Topics that came up at least 3 times.
  const counts = (list: PEntry[]) => {
    const m = new Map<string, PEntry[]>()
    for (const e of list) for (const t of themesOf(e)) m.set(t, [...(m.get(t) ?? []), e])
    return m
  }
  const now = counts(inP)
  const before = counts(prev)
  const themed: (Fact & { salience: number })[] = []
  for (const [theme, es] of now) {
    const c = es.length
    if (c < 3) continue
    const pc = before.get(theme)?.length ?? 0
    const thoughts = es.filter((e) => e.kind === 'thought').length
    const where = thoughts === c ? `Came up in ${plural(c, 'thought')}` : `Mentioned in ${c} of ${inP.length} entries`
    const wd = new Map<number, number>()
    for (const e of es) wd.set(weekday(e.created_at), (wd.get(weekday(e.created_at)) ?? 0) + 1)
    const top = [...wd].sort((a, b) => b[1] - a[1]).slice(0, 2)
    const monFirst = (a: number, b: number) => ((a + 6) % 7) - ((b + 6) % 7)
    const pair = top.map(([d]) => d).sort(monFirst)
    const mostly = c >= 4 && top.length === 2 && top[0][1] + top[1][1] >= 0.6 * c ? `, mostly ${WEEKDAYS[pair[0]]} and ${WEEKDAYS[pair[1]]}` : ''
    const afternoons = es.filter((e) => localHour(e.created_at) >= 12 && localHour(e.created_at) < 18).length
    const pm = afternoons >= 0.6 * c ? ` ${afternoons === c ? 'All' : afternoons} of them are from afternoons.` : ''
    const last = prev.length ? ` Last two weeks: ${pc} of ${prev.length}.` : ''
    const tag = prev.length && c - pc >= 2 ? `Up from ${pc}` : prev.length && pc - c >= 2 ? `Down from ${pc}` : thoughts === c ? plural(c, 'thought') : plural(c, 'entry')
    themed.push({ id: `theme:${theme}`, title: cap(theme), tag, draft: `${where}${mostly}.${pm}${last}`, evidence: es.map((e) => e.id), salience: Math.abs(c - pc) + c / 2 })
  }
  themed.sort((a, b) => b.salience - a.salience)

  // Late nights: entries after 11 PM scored differently from the rest.
  const facts: Fact[] = themed.slice(0, 3).map(({ salience: _, ...f }) => f)
  const late = scored.filter((e) => localHour(e.created_at) >= 23 || localHour(e.created_at) < 4)
  const rest = scored.filter((e) => !late.includes(e))
  const lm = mean(late.map((e) => score(e.mood!)))
  const rm = mean(rest.map((e) => score(e.mood!)))
  if (late.length >= 3 && rest.length >= 3 && lm !== null && rm !== null && Math.abs(lm - rm) >= 1) {
    const f: Fact = { id: 'late', title: 'Late nights', tag: plural(late.length, 'entry'),
      draft: `Entries after 11 PM were scored ${lm < rm ? 'lower' : 'higher'} on average (${one(lm)} vs ${one(rm)}).`, evidence: late.map((e) => e.id) }
    if (facts.length >= 3) facts[2] = f
    else facts.push(f)
  }
  return { learning, entries: inP.length, mood, facts }
}


// --- Monthly update --------------------------------------------------------------------------

export type WordRow = { id: string; created_at: string; done_at: string | null; word_status: string | null }

export function monthly(all: PEntry[], words: WordRow[], intentions: string[], start: string, end: string, name: string): Monthly {
  const inM = all.filter((e) => between(localDay(e.created_at), start, end))
  const prevStart = monthlyPeriod(start).start
  const prevM = all.filter((e) => between(localDay(e.created_at), prevStart, addDays(start, -1)))
  const learning = isLearning(all, start)
  const u = learning ? null : usual(all, start)
  const daysInMonth = Number(end.slice(8))

  // Mood: days more negative than usual (or below neutral while learning).
  const byDay = new Map<string, PEntry[]>()
  for (const e of inM.filter((x) => x.mood !== null)) byDay.set(localDay(e.created_at), [...(byDay.get(localDay(e.created_at)) ?? []), e])
  const low = [...byDay].filter(([, es]) => mean(es.map((e) => score(e.mood!)))! < (u === null ? 4 : u - 1.5)).map(([d]) => d).sort()
  let moodFact: Fact | null = null
  if (low.length) {
    const span = at(low.at(-1)!) - at(low[0]) <= 10 * DAY && low.length >= 3 ? `, all between ${shortDate(low[0])} and ${shortDate(low.at(-1)!)}` : ''
    moodFact = {
      id: 'mood', title: 'Mood', tag: null,
      draft: u === null ? `Below neutral on ${low.length} of ${daysInMonth} days${span}.` : `More negative than usual on ${low.length} of ${daysInMonth} days${span}.`,
      evidence: low.flatMap((d) => byDay.get(d)!.map((e) => e.id)),
    }
  }

  // What you thought about most: share of topic mentions.
  const mentions = new Map<string, string[]>()
  for (const e of inM) for (const t of themesOf(e)) mentions.set(t, [...(mentions.get(t) ?? []), e.id])
  const total = [...mentions.values()].reduce((n, ids) => n + ids.length, 0)
  const topics = [...mentions].sort((a, b) => b[1].length - a[1].length).slice(0, 4)
    .map(([t, ids]) => ({ name: cap(t), pct: Math.round((ids.length / total) * 100), evidence: ids }))

  // Started stressful, then resolved: negative early, then better or gone in the last third.
  const mid = addDays(start, 14)
  const lastThird = addDays(end, -9)
  let resolved: Fact | null = null
  let best = 0
  for (const [t] of mentions) {
    const es = inM.filter((e) => themesOf(e).includes(t))
    const early = es.filter((e) => localDay(e.created_at) <= mid && e.mood !== null && e.mood <= -1)
    if (early.length < 2 || early.length <= best) continue
    const late = es.filter((e) => localDay(e.created_at) >= lastThird)
    if (late.some((e) => e.mood !== null && e.mood <= -1)) continue
    const better = late.find((e) => e.mood !== null && e.mood >= 0)
    const lastBad = early.map((e) => localDay(e.created_at)).sort().at(-1)!
    best = early.length
    resolved = {
      id: 'resolved', title: 'Started stressful, then resolved', tag: null,
      draft: better
        ? `${cap(t)} came up as stressful ${early.length} times in the first half of the month. By ${shortDate(localDay(better.created_at))} you wrote about it more calmly.`
        : `${cap(t)} came up as stressful ${early.length} times in the first half of the month, and not after ${shortDate(lastBad)}.`,
      evidence: [...early, ...(better ? [better] : [])].map((e) => e.id),
    }
  }

  // Intentions: how often each came up, against last month.
  const prevName = MONTHS[Number(prevStart.slice(5, 7)) - 1]
  const intentionFacts: Fact[] = intentions.flatMap((title) => {
    const c = inM.filter((e) => e.about_intention === title)
    const p = prevM.filter((e) => e.about_intention === title).length
    if (!c.length && !p) return []
    const vs = c.length === p ? `the same as ${prevName}` : c.length > p ? `up from ${p}` : `down from ${p}`
    return [{ id: `intention:${title}`, title, tag: null, draft: `${title}: came up ${c.length === 1 ? 'once' : `${c.length} times`} in ${name}, ${vs}.`, evidence: c.map((e) => e.id) }]
  })

  // Words footnote.
  const added = words.filter((w) => between(localDay(w.created_at), start, end)).map((w) => w.id)
  const used = words.filter((w) => w.word_status === 'used' && w.done_at && between(localDay(w.done_at), start, end)).map((w) => w.id)

  return {
    learning, entries: inM.length, month: name, moodFact, topics, resolved, intentions: intentionFacts,
    words: { added, used },
    headlineDraft: `${name} in review: ${plural(inM.length, 'entry')}.`,
  }
}

// --- Wording guard ----------------------------------------------------------------------------

/** Keep the AI's sentence only if it kept every number and gives no advice; otherwise the rules' draft. */
export function safeLine(draft: string, worded: string | null | undefined) {
  const w = (worded ?? '').trim()
  if (!w) return draft
  const nums: string[] = draft.match(/\d+(?:\.\d+)?/g) ?? []
  const have: string[] = w.match(/\d+(?:\.\d+)?/g) ?? []
  const kept = nums.every((n) => have.includes(n))
  const advice = /\b(should|try|consider|recommend|might want|make sure|remember to|you need)\b/i.test(w)
  const diagnosis = /\b(depress|anxiety disorder|burnout|you seem|you are feeling)\b/i.test(w)
  return kept && !advice && !diagnosis && w.length <= 260 ? w : draft
}
