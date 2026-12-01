import { db, type Entry } from '../db'
import { supabase } from '../supabase'
import { pickShuffle, type ShuffleItem } from './shuffle'

export const PURPOSES = [
  { value: 'use', label: 'Use', color: '#8fd3e8' },
  { value: 'learn', label: 'Learn', color: '#c9b8e8' },
  { value: 'explore', label: 'Explore', color: '#62c2a4' },
  { value: 'reflect', label: 'Reflect', color: '#e8e2d4' },
] as const
export const FORMATS = ['video', 'social', 'article', 'prompt', 'list', 'note', 'code', 'research'] as const
export const purposeOf = (v: string | null) => PURPOSES.find((p) => p.value === v)
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** The first web address in some text, if any. */
export function firstUrl(text: string) {
  const m = text.match(/https?:\/\/[^\s<>"']+/i)
  return m ? m[0].replace(/[).,;!?]+$/, '') : null
}

/** Text that is only a link (what you paste or share). */
export const isJustUrl = (text: string) => { const u = firstUrl(text); return !!u && text.trim().replace(u, '').trim().length === 0 }

/** Looks like a password, token or API key? (Same check as the vault function.) Those never go in the Vault. */
export function looksSecret(text: string) {
  const t = text.trim()
  return /\b(password|passwd|api[_ -]?key|secret[_ -]?key|private[_ -]?key|access[_ -]?token|bearer)\b\s*[:=]/i.test(t)
    || /\b(sk|pk|rk)_(live|test)_[A-Za-z0-9]{12,}/.test(t)
    || /\b(ghp|gho|github_pat|xox[abp])_[A-Za-z0-9_]{12,}/.test(t)
    || /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(t)
    || /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/.test(t)
}

export class SecretError extends Error {
  constructor() { super('That looks like a password or key. Those belong in a password manager, not the Vault.') }
}

/** Save something to the Vault. It is stored on the device right away; labels arrive when online. */
export async function saveToVault(userId: string, input: { url: string | null; title?: string | null; why?: string | null }) {
  if (looksSecret(`${input.url ?? ''} ${input.title ?? ''} ${input.why ?? ''}`)) throw new SecretError()
  const id = crypto.randomUUID()
  await db.execute(
    "INSERT INTO entries (id, user_id, created_at, kind, title, url, why, done, starred, hidden, labels_fixed) VALUES (?, ?, ?, 'vault', ?, ?, ?, 0, 0, 0, 0)",
    [id, userId, new Date().toISOString(), input.title?.trim() || input.url || 'Saved item', input.url, input.why?.trim() || null],
  )
  return id
}

const labeling = new Map<string, Promise<void>>()

/** Ask the vault function for labels and key points. Safe to call often; one run per item at a time. */
export function labelVault(id: string): Promise<void> {
  let p = labeling.get(id)
  if (!p) {
    p = (async () => {
      const e = await db.getOptional<Entry>('SELECT * FROM entries WHERE id = ?', [id])
      if (!e || e.format) return
      const topics = (await db.getAll<{ topic: string }>("SELECT DISTINCT topic FROM entries WHERE kind = 'vault' AND topic IS NOT NULL")).map((r) => r.topic)
      // Your corrections teach the labeling: send the last few as examples.
      const examples = await db.getAll("SELECT title, format, topic, purpose FROM entries WHERE kind = 'vault' AND labels_fixed = 1 ORDER BY created_at DESC LIMIT 12")
      const { data, error } = await supabase.functions.invoke<{
        secret?: boolean; title: string; format: string; topic: string; purpose: string; key_points: string[]; source: string | null
      }>('vault', { body: { url: isNotionPage(e.url) ? null : e.url, text: e.url && !isNotionPage(e.url) ? null : e.title, why: e.why, topics, examples }, timeout: 60_000 })
      if (error || !data) throw new Error('Could not label this right now. It will try again.')
      if (data.secret) {
        await db.execute('DELETE FROM entries WHERE id = ?', [id])
        throw new SecretError()
      }
      await db.execute('UPDATE entries SET title = ?, format = ?, topic = ?, purpose = ?, key_points = ? WHERE id = ? AND format IS NULL',
        [(isPlaceholderTitle(e) && data.title) || e.title, data.format, data.topic, data.purpose, JSON.stringify(data.key_points ?? []), id])
    })().finally(() => labeling.delete(id))
    labeling.set(id, p)
  }
  return p
}

/** Titles you gave are kept; only a bare link or "Saved item" gets the page's title. */
const isPlaceholderTitle = (e: Entry) => !e.title || e.title === e.url || e.title === 'Saved item'

/** Label everything still waiting (offline saves, spoken saves). */
export async function labelWaiting() {
  if (!navigator.onLine) return
  const rows = await db.getAll<{ id: string }>("SELECT id FROM entries WHERE kind = 'vault' AND format IS NULL ORDER BY created_at DESC LIMIT 10")
  for (const r of rows) await labelVault(r.id).catch(() => {})
}

/** Change one label; remembered as an example for future labeling. */
export const setLabel = (id: string, field: 'format' | 'topic' | 'purpose', value: string) =>
  db.execute(`UPDATE entries SET ${field} = ?, labels_fixed = 1 WHERE id = ?`, [value, id])

/** "This weekend": an action for Saturday that points back to the item. */
export async function doThisWeekend(userId: string, e: Entry) {
  const d = new Date()
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7))
  const verb = e.format === 'video' ? 'Watch' : e.format === 'article' || e.format === 'research' ? 'Read' : 'Look at'
  await db.execute(
    "INSERT INTO entries (id, user_id, created_at, kind, title, url, due, done) VALUES (uuid(), ?, ?, 'action', ?, ?, ?, 0)",
    [userId, new Date().toISOString(), `${verb}: ${e.title}`, e.url, d.toLocaleDateString('en-CA')],
  )
}

const shuffling = new Set<string>()

/** On a shuffle day, pick tonight's items once (stored as shuffled_on, so every device shows the same ones). */
export async function ensureShuffle(day: string) {
  if (shuffling.has(day)) return
  shuffling.add(day)
  const picked = await db.getOptional("SELECT id FROM entries WHERE kind = 'vault' AND shuffled_on = ? LIMIT 1", [day])
  if (picked) return
  const items = await db.getAll<ShuffleItem>("SELECT id, created_at, purpose, opened_at, starred, shuffled_on FROM entries WHERE kind = 'vault' AND hidden = 0")
  const ids = pickShuffle(items, day)
  if (ids.length) await db.execute(`UPDATE entries SET shuffled_on = ? WHERE id IN (${ids.map(() => '?').join(', ')})`, [day, ...ids])
}

/** Notes imported from Notion keep their Notion page as the link; the labeler reads the title instead of the page. */
export const isNotionPage = (url: string | null) => !!url && /^https:\/\/(www\.|app\.)?notion\.(so|com)\//.test(url)
