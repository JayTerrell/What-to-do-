import { db } from '../db'
import { supabase } from '../supabase'
import { useQuery } from '../useQuery'
import { activeSeason, mondayOf, type Goal, type Log, type Season, type Tactic, type TacticWeek } from './rules'

export type SeasonData = { season: Season | null; goals: Goal[]; tactics: Tactic[]; plans: TacticWeek[]; logs: Log[] }

/** The current season and everything under it, live from the on-device database. */
export function useSeason(): SeasonData {
  const seasons = useQuery<Season>('SELECT * FROM seasons')
  const season = activeSeason(seasons)
  const id = season?.id ?? ''
  const goals = useQuery<Goal>('SELECT * FROM goals WHERE season_id = ? ORDER BY position, created_at', [id])
  const tactics = useQuery<Tactic>('SELECT t.* FROM tactics t JOIN goals g ON g.id = t.goal_id WHERE g.season_id = ? ORDER BY t.created_at', [id])
  const plans = useQuery<TacticWeek>('SELECT w.* FROM tactic_weeks w JOIN tactics t ON t.id = w.tactic_id JOIN goals g ON g.id = t.goal_id WHERE g.season_id = ?', [id])
  const logs = useQuery<Log>('SELECT l.* FROM tactic_logs l JOIN tactics t ON t.id = l.tactic_id JOIN goals g ON g.id = t.goal_id WHERE g.season_id = ?', [id])
  return { season, goals, tactics, plans, logs }
}

/** Log one time a tactic was done, counting toward this week. */
export const logTactic = (userId: string, tacticId: string, day: string) =>
  db.execute('INSERT INTO tactic_logs (id, user_id, tactic_id, week, done_at) VALUES (uuid(), ?, ?, ?, ?)', [userId, tacticId, mondayOf(day), new Date().toISOString()])

/** Undo the latest log of a tactic this week. */
export async function unlogTactic(tacticId: string, day: string) {
  const last = await db.getOptional<{ id: string }>('SELECT id FROM tactic_logs WHERE tactic_id = ? AND week = ? ORDER BY done_at DESC LIMIT 1', [tacticId, mondayOf(day)])
  if (last) await db.execute('DELETE FROM tactic_logs WHERE id = ?', [last.id])
}

export type DraftGoal = {
  key: string
  title: string
  short: string
  link_kind: 'project' | 'intention' | null
  link_name: string | null
  tactics: { key: string; title: string; per_week: number }[]
  picked: boolean
}

const key = () => crypto.randomUUID()

/** Ask Gemma for goal ideas from what is already in Life. */
export async function proposeGoals(): Promise<DraftGoal[]> {
  const rows = await db.getAll<{ kind: string; title: string; parent: string | null; due: string | null; done: number; item_type: string | null }>(
    "SELECT kind, title, parent, due, done, item_type FROM entries WHERE kind IN ('project', 'project_item', 'intention', 'action')")
  const projects = [...new Set(rows.filter((r) => r.kind === 'project' || r.kind === 'project_item').map((r) => (r.kind === 'project' ? r.title : r.parent!)))]
    .filter(Boolean)
    .map((name) => ({ name, open_tasks: rows.filter((r) => r.kind === 'project_item' && r.parent === name && !r.done && (r.item_type ?? 'task') === 'task').map((r) => r.title).slice(0, 8) }))
  const intentions = rows.filter((r) => r.kind === 'intention').map((r) => r.title)
  const areas = [...new Set(rows.filter((r) => r.kind === 'action' && r.parent && r.due && !r.done).map((r) => r.parent!))]
  if (!projects.length && !intentions.length) return []
  const { data, error } = await supabase.functions.invoke<{ goals: Omit<DraftGoal, 'key' | 'picked'>[] }>('plan', { body: { projects, intentions, areas }, timeout: 80_000 })
  if (error || !data) throw new Error('Could not get suggestions right now. Add your own goals below.')
  return data.goals.map((g, i) => ({ ...g, key: key(), picked: i < 2, tactics: g.tactics.map((t) => ({ ...t, key: key() })) }))
}

export const blankGoal = (): DraftGoal => ({ key: key(), title: '', short: '', link_kind: null, link_name: null, picked: true, tactics: [{ key: key(), title: '', per_week: 1 }] })

/** Start a season this week (its Monday) with the picked goals and their tactics. */
export async function startSeason(userId: string, drafts: DraftGoal[], today: string) {
  const start = mondayOf(today)
  const now = new Date().toISOString()
  const seasonId = crypto.randomUUID()
  await db.writeTransaction(async (tx) => {
    await tx.execute('INSERT INTO seasons (id, user_id, created_at, start) VALUES (?, ?, ?, ?)', [seasonId, userId, now, start])
    let pos = 0
    for (const g of drafts.filter((d) => d.picked && d.title.trim())) {
      const goalId = crypto.randomUUID()
      await tx.execute(
        'INSERT INTO goals (id, user_id, season_id, created_at, title, short, link_kind, link_name, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [goalId, userId, seasonId, now, g.title.trim(), (g.short || g.title).trim(), g.link_kind, g.link_name, pos++],
      )
      for (const t of g.tactics.filter((x) => x.title.trim())) {
        await tx.execute('INSERT INTO tactics (id, user_id, goal_id, created_at, title, per_week, start_week) VALUES (uuid(), ?, ?, ?, ?, ?, ?)',
          [userId, goalId, now, t.title.trim(), t.per_week, start])
      }
    }
  })
}

export type PlanRow = { tacticId: string | null; goalId: string; title: string; planned: number; remove?: boolean }

/** Save a weekly plan: new counts for `week`, new tactics, removed tactics. */
export async function savePlan(userId: string, week: string, rows: PlanRow[]) {
  const now = new Date().toISOString()
  await db.writeTransaction(async (tx) => {
    for (const r of rows) {
      if (!r.tacticId) {
        if (r.title.trim() && !r.remove) {
          await tx.execute('INSERT INTO tactics (id, user_id, goal_id, created_at, title, per_week, start_week) VALUES (uuid(), ?, ?, ?, ?, ?, ?)',
            [userId, r.goalId, now, r.title.trim(), Math.max(1, r.planned), week])
        }
        continue
      }
      if (r.remove) {
        await tx.execute('UPDATE tactics SET end_week = ? WHERE id = ?', [week, r.tacticId])
        continue
      }
      await tx.execute('DELETE FROM tactic_weeks WHERE tactic_id = ? AND week = ?', [r.tacticId, week])
      await tx.execute('INSERT INTO tactic_weeks (id, user_id, tactic_id, week, planned) VALUES (uuid(), ?, ?, ?, ?)', [userId, r.tacticId, week, r.planned])
      await tx.execute('UPDATE tactics SET title = ? WHERE id = ?', [r.title.trim(), r.tacticId])
    }
  })
}

/** Delete the season and everything in it (goals, tactics, plans, logs). */
export async function deleteSeason(seasonId: string) {
  await db.writeTransaction(async (tx) => {
    const goalIds = (await tx.getAll<{ id: string }>('SELECT id FROM goals WHERE season_id = ?', [seasonId])).map((g) => g.id)
    for (const g of goalIds) {
      const tacticIds = (await tx.getAll<{ id: string }>('SELECT id FROM tactics WHERE goal_id = ?', [g])).map((t) => t.id)
      for (const t of tacticIds) {
        await tx.execute('DELETE FROM tactic_logs WHERE tactic_id = ?', [t])
        await tx.execute('DELETE FROM tactic_weeks WHERE tactic_id = ?', [t])
      }
      await tx.execute('DELETE FROM tactics WHERE goal_id = ?', [g])
    }
    await tx.execute('DELETE FROM goals WHERE season_id = ?', [seasonId])
    await tx.execute('DELETE FROM seasons WHERE id = ?', [seasonId])
  })
}
