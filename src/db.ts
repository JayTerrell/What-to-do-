import { PowerSyncDatabase, Schema, Table, column } from '@powersync/web'

// Synced with Supabase table public.items (see supabase/migrations/0001_items.sql).
const items = new Table({
  user_id: column.text,
  text: column.text,
  done: column.integer,
  created_at: column.text,
})

// Mic captures (supabase/migrations/0002_captures.sql). Audio stays on the device (src/capture/audioStore.ts).
const captures = new Table({
  user_id: column.text,
  created_at: column.text,
  status: column.text, // recorded -> transcribed -> routed -> filed
  transcript: column.text,
  proposal: column.text, // JSON Proposed[] from the route function, shown on the review screen
})

// Everything filed from the review screen (supabase/migrations/0003_entries.sql). See src/capture/kinds.ts.
const entries = new Table(
  {
    user_id: column.text,
    capture_id: column.text,
    created_at: column.text,
    kind: column.text,
    title: column.text,
    body: column.text,
    parent: column.text,
    due: column.text,
    url: column.text,
    done: column.integer,
  },
  { indexes: { kind: ['kind'] } },
)

export const schema = new Schema({ items, captures, entries })

export type Capture = {
  id: string
  user_id: string
  created_at: string
  status: 'recorded' | 'transcribed' | 'routed' | 'filed'
  transcript: string | null
  proposal: string | null
}

export type Entry = {
  id: string
  capture_id: string | null
  created_at: string
  kind: import('./capture/kinds').Kind
  title: string
  body: string | null
  parent: string | null
  due: string | null
  url: string | null
  done: number
}

export const db = new PowerSyncDatabase({
  schema,
  database: { dbFilename: 'life-os.db' },
})

export type Item = { id: string; user_id: string; text: string; done: number; created_at: string }

export const ITEMS_QUERY = 'SELECT * FROM items ORDER BY created_at DESC'

export const addItem = (text: string, userId: string) =>
  db.execute('INSERT INTO items (id, user_id, text, done, created_at) VALUES (uuid(), ?, ?, 0, ?)', [
    userId,
    text,
    new Date().toISOString(),
  ])

export const toggleItem = (id: string, done: boolean) =>
  db.execute('UPDATE items SET done = ? WHERE id = ?', [done ? 1 : 0, id])

export const removeItem = (id: string) => db.execute('DELETE FROM items WHERE id = ?', [id])
