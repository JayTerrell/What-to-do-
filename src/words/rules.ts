// Words: the daily queue (pure rules, tested in rules.test.ts). The push function keeps a copy of todaysWords.
// Two words a day, oldest first. "Used it" retires a word; "Not yet" (or no answer) carries it to the next day.
// After 5 days in the daily two without being used, a word moves to Still learning. Empty queue: nothing shows.

export type WordRow = {
  id: string; created_at: string; word_status: string | null; word_since: string | null
  used_on?: string | null // local day it was marked "Used it" (a word used today keeps its place in today's two)
}

export const PER_DAY = 2
export const DAYS_BEFORE_LEARNING = 5

const days = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000)

const queued = (w: WordRow) => (w.word_status ?? 'queue') === 'queue'

/** Words that have had their 5 days in the daily two and move to Still learning. */
export const expired = <T extends WordRow>(words: T[], today: string) =>
  words.filter((w) => queued(w) && w.word_since && days(w.word_since, today) >= DAYS_BEFORE_LEARNING)

/** Today's words: the oldest queued words still within their 5 days. A word you used today keeps its place. */
export function todaysWords<T extends WordRow>(words: T[], today: string): T[] {
  const gone = new Set(expired(words, today).map((w) => w.id))
  return words
    .filter((w) => (queued(w) && !gone.has(w.id)) || (w.word_status === 'used' && w.used_on === today))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .slice(0, PER_DAY)
}

/** "Day 3 of 5" style count for a word in the daily two. */
export const dayOfFive = (w: WordRow, today: string) => (w.word_since ? days(w.word_since, today) + 1 : 1)

/** "word: reticent", "Word reticent", "new word laconic, from Dune" typed on its own. Anything longer goes to the sorter. */
export function typedWord(text: string) {
  const m = text.trim().match(/^(?:new\s+)?word\s*[:\-]?\s+(.+)$/i)
  if (!m) return null
  const rest = m[1].trim().replace(/[.!?]+$/, '')
  const words = (s: string) => s.trim().split(/\s+/).length
  const from = rest.match(/^(.+?)(?:\s*,\s*|\s+)from\s+(.+)$/i)
  if (from) {
    const [, word, book] = from
    return words(word) <= 4 && words(book) <= 6 && !/[,;]/.test(book) ? { word: word.trim(), book: book.trim() } : null
  }
  return words(rest) <= 4 && !/[,;]/.test(rest) ? { word: rest, book: null } : null
}
