import { db } from '../db'
import { addDays, dayOf, PROJECT_ROLLOVER_DAYS } from '../today/rules'

/** Project tasks left undone on Today for 3 days go back to their project (their day is cleared). */
export function returnRolledOver(now = new Date()) {
  const cutoff = addDays(dayOf(now), -PROJECT_ROLLOVER_DAYS)
  return db.execute(
    "UPDATE entries SET due = NULL, time = NULL WHERE kind = 'project_item' AND done = 0 AND due IS NOT NULL AND due <= ?",
    [cutoff],
  )
}

export const toggleDone = (id: string, done: number) =>
  db.execute('UPDATE entries SET done = ?, done_at = ? WHERE id = ?', done ? [0, null, id] : [1, new Date().toISOString(), id])

/** Make sure a project has its own entry (projects can start as just a name on their items). */
export async function ensureProject(userId: string, name: string) {
  const p = await db.getOptional<{ id: string; opened_at: string | null }>("SELECT id, opened_at FROM entries WHERE kind = 'project' AND title = ?", [name])
  if (p) return p
  const id = crypto.randomUUID()
  await db.execute("INSERT INTO entries (id, user_id, created_at, kind, title, done) VALUES (?, ?, ?, 'project', ?, 0)", [id, userId, new Date().toISOString(), name])
  return { id, opened_at: null }
}
