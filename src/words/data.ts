import { db, type Entry } from '../db'
import { supabase } from '../supabase'
import { expired, todaysWords } from './rules'

/** Save a word. Stored on the device right away; the definition arrives when online. Saying it again adds no copy. */
export async function saveWord(userId: string, input: { word: string; book?: string | null; sentence?: string | null }) {
  const word = input.word.trim()
  const same = await db.getOptional<{ id: string }>("SELECT id FROM entries WHERE kind = 'word' AND lower(title) = lower(?)", [word])
  if (same) return same.id
  const id = crypto.randomUUID()
  await db.execute(
    "INSERT INTO entries (id, user_id, created_at, kind, title, parent, original, purpose, word_status, done, starred, hidden, labels_fixed) VALUES (?, ?, ?, 'word', ?, ?, ?, 'learn', 'queue', 0, 0, 0, 0)",
    [id, userId, new Date().toISOString(), word, input.book?.trim() || null, input.sentence?.trim() || null],
  )
  void defineWaiting()
  return id
}

const defining = new Map<string, Promise<void>>()

/** Definition and one or two example sentences (the vault function, "define"). */
export function defineWord(id: string): Promise<void> {
  let p = defining.get(id)
  if (!p) {
    p = (async () => {
      const e = await db.getOptional<Entry>('SELECT * FROM entries WHERE id = ?', [id])
      if (!e || e.body) return
      const { data, error } = await supabase.functions.invoke<{ definition: string; examples: string[] }>('vault', {
        body: { define: e.title, sentence: e.original }, timeout: 30_000,
      })
      if (error || !data?.definition) throw new Error('Could not look this word up right now. It will try again.')
      await db.execute('UPDATE entries SET body = ?, key_points = ? WHERE id = ? AND body IS NULL',
        [data.definition, JSON.stringify((data.examples ?? []).slice(0, 2)), id])
    })().finally(() => defining.delete(id))
    defining.set(id, p)
  }
  return p
}

/** Look up every word still waiting for its definition. */
export async function defineWaiting() {
  if (!navigator.onLine) return
  const rows = await db.getAll<{ id: string }>("SELECT id FROM entries WHERE kind = 'word' AND body IS NULL ORDER BY created_at LIMIT 10")
  for (const r of rows) await defineWord(r.id).catch(() => {})
}

/** Adds the local day each word was used, for todaysWords. */
export const withUsedOn = <T extends Entry>(rows: T[]) =>
  rows.map((w) => ({ ...w, used_on: w.word_status === 'used' && w.done_at ? new Date(w.done_at).toLocaleDateString('en-CA') : null }))

/** Keep the queue's state current for today: 5-day words move to Still learning; today's two get their first day. */
export async function syncWordQueue(today: string) {
  const words = withUsedOn(await db.getAll<Entry>("SELECT * FROM entries WHERE kind = 'word'"))
  const gone = expired(words, today)
  const fresh = todaysWords(words, today).filter((w) => !w.word_since)
  if (!gone.length && !fresh.length) return
  await db.writeTransaction(async (tx) => {
    for (const w of gone) await tx.execute("UPDATE entries SET word_status = 'learning' WHERE id = ?", [w.id])
    for (const w of fresh) await tx.execute('UPDATE entries SET word_since = ? WHERE id = ?', [today, w.id])
  })
}

export const usedIt = (id: string) =>
  db.execute("UPDATE entries SET word_status = 'used', done = 1, done_at = ? WHERE id = ?", [new Date().toISOString(), id])
export const notYet = (id: string, today: string) => db.execute('UPDATE entries SET word_answered = ? WHERE id = ?', [today, id])
/** Undo either answer for today. */
export const unanswer = (id: string) =>
  db.execute("UPDATE entries SET word_status = 'queue', done = 0, done_at = NULL, word_answered = NULL WHERE id = ?", [id])
/** Still learning -> back in the daily queue for another 5 days. */
export const requeue = (id: string) => db.execute("UPDATE entries SET word_status = 'queue', word_since = NULL, word_answered = NULL WHERE id = ?", [id])
/** "Not going to use this." */
export const dropWord = (id: string) => db.execute("UPDATE entries SET word_status = 'dropped' WHERE id = ?", [id])
export const setBook = (id: string, book: string) => db.execute('UPDATE entries SET parent = ? WHERE id = ?', [book.trim() || null, id])
