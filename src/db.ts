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
  status: column.text, // recorded -> transcribed -> filed
  transcript: column.text,
})

export const schema = new Schema({ items, captures })

export type Capture = { id: string; user_id: string; created_at: string; status: 'recorded' | 'transcribed' | 'filed'; transcript: string | null }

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
