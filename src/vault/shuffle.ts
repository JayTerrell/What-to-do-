// The Vault shuffle (pure rules, tested in shuffle.test.ts).
// Two or three items, on Saturday and one midweek evening: one to learn, one to explore, one wildcard.
// Older, never-opened and starred items weigh more. Nothing repeats for 60 days.

export type ShuffleItem = {
  id: string
  created_at: string
  purpose: string | null
  opened_at: string | null
  starred: number | null
  shuffled_on: string | null
}

export const NO_REPEAT_DAYS = 60
export const SLOTS = ['learn', 'explore', 'wildcard'] as const

/** Saturday, plus the midweek day you chose ('2' Tue, '3' Wed, '4' Thu; 'off' = no shuffle). */
export const isShuffleDay = (weekday: number, midweek: string | null) =>
  midweek !== 'off' && (weekday === 6 || String(weekday) === (midweek || '3'))

const dayMs = 86_400_000
const toDay = (s: string) => Date.parse(`${s.slice(0, 10)}T12:00:00Z`)

export function weight(i: ShuffleItem, day: string) {
  const age = Math.max(0, (toDay(day) - toDay(i.created_at)) / dayMs)
  return 1 + Math.min(age, 365) / 60 + (i.opened_at ? 0 : 2) + (i.starred ? 3 : 0)
}

/** Same day, same pick (a small seeded random). */
export function seeded(seed: string) {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Which slot an item fills on the card. */
export const slotOf = (purpose: string | null) => (purpose === 'learn' || purpose === 'explore' ? purpose : 'wildcard')

export function pickShuffle(items: ShuffleItem[], day: string, rng = seeded(day)): string[] {
  const cutoff = toDay(day) - NO_REPEAT_DAYS * dayMs
  let pool = items.filter((i) => !i.shuffled_on || toDay(i.shuffled_on) <= cutoff)
  const take = (from: ShuffleItem[]) => {
    if (!from.length) return null
    const total = from.reduce((s, i) => s + weight(i, day), 0)
    let r = rng() * total
    const hit = from.find((i) => (r -= weight(i, day)) < 0) ?? from[from.length - 1]
    pool = pool.filter((i) => i.id !== hit.id)
    return hit.id
  }
  const out: string[] = []
  for (const slot of SLOTS) {
    const id = take(slot === 'wildcard' ? pool : pool.filter((i) => i.purpose === slot))
    if (id) out.push(id)
  }
  // A missing Learn or Explore is filled with another wildcard, so there are three when the Vault has three.
  while (out.length < 3 && pool.length) out.push(take(pool)!)
  return out
}
