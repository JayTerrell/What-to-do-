import { db } from '../db'
import { supabase } from '../supabase'
import { addDays, localDay, monthly, monthlyPeriod, noticed, noticedPeriod, safeLine, type Fact, type Monthly, type Noticed, type PEntry, type WordRow } from './rules'

// Patterns are made on the device when the app is open and online (tag topics, compute, word), then saved as an
// `insights` row, synced, so they read offline after that. One per period; the newest row wins.

export type Insight = { id: string; created_at: string; kind: 'noticed' | 'monthly'; period_start: string; period_end: string; data: string; seen_at: string | null }
export type WordedFact = Fact & { line: string }
export type NoticedData = Omit<Noticed, 'facts'> & { facts: WordedFact[] }
export type MonthlyData = Omit<Monthly, 'moodFact' | 'resolved' | 'intentions' | 'headlineDraft'> & {
  headline: string; moodFact: WordedFact | null; resolved: WordedFact | null; intentions: WordedFact[]
}

const ENTRY_COLS = "id, kind, created_at, mood, themes, about_intention, body, original, title"

/** Tag topics on journal entries and thoughts that don't have them yet (from `since`). */
async function tagWaiting(since: string) {
  const intentions = (await db.getAll<{ title: string }>("SELECT DISTINCT title FROM entries WHERE kind = 'intention'")).map((r) => r.title)
  for (;;) {
    const rows = await db.getAll<{ id: string; title: string; body: string | null; original: string | null }>(
      "SELECT id, title, body, original FROM entries WHERE kind IN ('journal', 'thought') AND themes IS NULL AND created_at >= ? ORDER BY created_at LIMIT 25", [since])
    if (!rows.length) return
    const topics = (await db.getAll<{ themes: string }>("SELECT themes FROM entries WHERE themes IS NOT NULL AND themes != '[]' ORDER BY created_at DESC LIMIT 300"))
      .flatMap((r) => { try { return JSON.parse(r.themes) as string[] } catch { return [] } })
    const { data, error } = await supabase.functions.invoke<{ tags: { id: string; themes: string[]; intention: string | null }[] }>('patterns', {
      body: { action: 'tag', entries: rows.map((r) => ({ id: r.id, text: [r.title, r.body || r.original].filter(Boolean).join('\n') })), intentions, topics: [...new Set(topics)] },
      timeout: 60_000,
    })
    if (error || !data) throw new Error('Could not read your entries right now.')
    await db.writeTransaction(async (tx) => {
      for (const r of rows) {
        const t = data.tags.find((x) => x.id === r.id)
        await tx.execute('UPDATE entries SET themes = ?, about_intention = ? WHERE id = ?', [JSON.stringify(t?.themes ?? []), t?.intention ?? null, r.id])
      }
    })
  }
}

/** The AI rewords each drafted sentence; a sentence is kept only if every number survived (safeLine). */
async function word(facts: Fact[], headline?: string) {
  if (!facts.length && !headline) return { lines: {} as Record<string, string>, headline: null as string | null }
  const { data } = await supabase.functions.invoke<{ lines: Record<string, string>; headline: string | null }>('patterns', {
    body: { action: 'word', facts: facts.map(({ id, title, draft }) => ({ id, title, draft })), headline }, timeout: 60_000,
  })
  return { lines: data?.lines ?? {}, headline: data?.headline ?? null }
}
const worded = (f: Fact, lines: Record<string, string>): WordedFact => ({ ...f, line: safeLine(f.draft, lines[f.id]) })

const exists = (kind: string, start: string) =>
  db.getOptional('SELECT id FROM insights WHERE kind = ? AND period_start = ?', [kind, start])

async function save(userId: string, kind: 'noticed' | 'monthly', start: string, end: string, data: unknown) {
  await db.execute('INSERT INTO insights (id, user_id, created_at, kind, period_start, period_end, data) VALUES (uuid(), ?, ?, ?, ?, ?, ?)',
    [userId, new Date().toISOString(), kind, start, end, JSON.stringify(data)])
}

let running: Promise<void> | null = null

/** Make any update that is due and not made yet. Safe to call often (app start, opening Mind or You). */
export function ensureInsights(userId: string, today = localDay(new Date().toISOString())) {
  if (!navigator.onLine) return Promise.resolve()
  running ??= (async () => {
    const n = noticedPeriod(today)
    const m = monthlyPeriod(today)
    const needN = n && !(await exists('noticed', n.start))
    const needM = !(await exists('monthly', m.start))
    if (!needN && !needM) return
    const since = addDays(n && n.start < m.start ? n.start : m.start, -35) // the period and the one before it
    const any = await db.getOptional("SELECT id FROM entries WHERE kind IN ('journal', 'thought') AND created_at >= ? LIMIT 1", [since])
    if (!any) return
    await tagWaiting(since)
    const all = await db.getAll<PEntry>(`SELECT ${ENTRY_COLS} FROM entries WHERE kind IN ('journal', 'thought')`)

    if (n && needN) {
      const r = noticed(all, n.start, n.end)
      if (r.entries > 0) {
        const { lines } = await word(r.facts)
        if (!(await exists('noticed', n.start))) await save(userId, 'noticed', n.start, n.end, { ...r, facts: r.facts.map((f) => worded(f, lines)) })
      }
    }
    if (needM) {
      const words = await db.getAll<WordRow>("SELECT id, created_at, done_at, word_status FROM entries WHERE kind = 'word'")
      const intentions = (await db.getAll<{ title: string }>("SELECT DISTINCT title FROM entries WHERE kind = 'intention'")).map((r) => r.title)
      const r = monthly(all, words, intentions, m.start, m.end, m.name)
      if (r.entries > 0 || r.words.added.length) {
        const facts = [r.moodFact, r.resolved, ...r.intentions].filter((f): f is Fact => !!f)
        const w = await word(facts, r.headlineDraft)
        const { headlineDraft: _, ...rest } = r
        const data: MonthlyData = {
          ...rest,
          headline: w.headline ? safeLine('', w.headline) : '', // no headline beats a made-up one
          moodFact: r.moodFact && worded(r.moodFact, w.lines),
          resolved: r.resolved && worded(r.resolved, w.lines),
          intentions: r.intentions.map((f) => worded(f, w.lines)),
        }
        if (!(await exists('monthly', m.start))) await save(userId, 'monthly', m.start, m.end, data)
      }
    }
  })().catch(() => {}).finally(() => { running = null })
  return running
}

export const markSeen = (id: string) => db.execute('UPDATE insights SET seen_at = ? WHERE id = ? AND seen_at IS NULL', [new Date().toISOString(), id])
export const parse = <T,>(i: Insight) => JSON.parse(i.data) as T
