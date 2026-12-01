import { db } from '../db'
import { looksSecret } from './data'

// One-time import of the Notion "Vault" database (Settings > Import from Notion).
// The file is made once from Notion: Vault items keep their Notion type as format and purpose, topics, favourites as stars and
// the date you saved them; notes without a link point back to their Notion page. Reflections arrive as Thoughts and places
// as a Life list. Items without a Notion type are labeled by the vault function like anything saved today.
// Every value must also pass the server's checks (supabase/migrations): one rejected row drops its whole batch.
// Each item keeps an id made from its Notion page, so importing the same file twice adds nothing.

type Item = {
  id: string; kind: 'vault' | 'thought' | 'list_item'; created_at: string; title: string
  url?: string | null; format?: string | null; topic?: string | null; purpose?: string | null; starred?: number
  original?: string; thought_kind?: string; parent?: string
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const PURPOSES = ['use', 'learn', 'explore', 'reflect']

export function readImport(text: string): Item[] {
  let data: { source?: string; items?: Item[] }
  try { data = JSON.parse(text) } catch { throw new Error("That file isn't a Notion import.") }
  if (data?.source !== 'notion-vault' || !Array.isArray(data.items)) throw new Error("That file isn't a Notion import.")
  return data.items.filter((i) =>
    ID.test(i.id) && typeof i.title === 'string' && i.title.trim() && ['vault', 'thought', 'list_item'].includes(i.kind)
    && !Number.isNaN(Date.parse(i.created_at)) && (!i.purpose || PURPOSES.includes(i.purpose))
    && !looksSecret(`${i.title} ${i.url ?? ''} ${i.original ?? ''}`))
}

/** Adds what is not already on the device. Returns how many were added. */
export async function importNotion(userId: string, items: Item[]) {
  let added = 0
  // Small batches: each one uploads as one transaction, so a row the server refuses can only cost its own batch.
  for (let n = 0; n < items.length; n += 20) await db.writeTransaction(async (tx) => {
    for (const i of items.slice(n, n + 20)) {
      if (await tx.getOptional('SELECT id FROM entries WHERE id = ?', [i.id])) continue
      await tx.execute(
        `INSERT INTO entries (id, user_id, created_at, kind, title, url, parent, original, thought_kind, format, topic, purpose, key_points, done, starred, hidden, labels_fixed)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, 0)`,
        [i.id, userId, i.created_at, i.kind, i.title.trim(), i.url ?? null, i.kind === 'list_item' ? i.parent ?? 'From Notion' : null,
          i.kind === 'thought' ? i.original ?? i.title : null, i.kind === 'thought' ? i.thought_kind ?? 'observation' : null,
          i.kind === 'vault' ? i.format ?? null : null, i.kind === 'vault' ? i.topic ?? null : null, i.kind === 'vault' ? i.purpose ?? null : null,
          i.kind === 'vault' && i.format ? '[]' : null, i.starred ? 1 : 0],
      )
      added++
    }
  })
  return added
}
