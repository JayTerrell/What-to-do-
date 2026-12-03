import { db } from '../db'
import { useProfile } from '../profile/profile'
import { useSeason } from '../season/data'
import { weekNumber, WEEKS } from '../season/rules'
import { dayOf } from '../today/rules'
import { useQuery } from '../useQuery'
import { suggestions, type Answer, type Suggestion, type Task } from './rules'

const answer = (userId: string, key: string, a: 'done' | 'not_now' | 'stop') =>
  db.execute('INSERT INTO suggestion_answers (id, user_id, created_at, key, answer) VALUES (uuid(), ?, ?, ?, ?)', [userId, new Date().toISOString(), key, a])

/** Do it: put the task(s) on the opening, or add the tactic as an action there. Saved on the device first. */
async function doIt(userId: string, s: Suggestion) {
  await db.writeTransaction(async (tx) => {
    if (s.act.kind === 'schedule') {
      for (const [n, id] of s.act.ids.entries()) await tx.execute('UPDATE entries SET due = ?, time = ? WHERE id = ?', [s.opening.day, n === 0 ? s.opening.start : null, id])
    } else {
      await tx.execute("INSERT INTO entries (id, user_id, created_at, kind, title, parent, due, time, done) VALUES (uuid(), ?, ?, 'action', ?, ?, ?, ?, 0)",
        [userId, new Date().toISOString(), s.act.title, s.act.parent, s.opening.day, s.opening.start])
    }
    await tx.execute('INSERT INTO suggestion_answers (id, user_id, created_at, key, answer) VALUES (uuid(), ?, ?, ?, ?)', [userId, new Date().toISOString(), s.key, 'done'])
  })
}

/** The most urgent suggestion, or nothing. */
export function useSuggestion(now: Date): Suggestion | null {
  const profile = useProfile()
  const tasks = useQuery<Task>("SELECT id, kind, title, parent, due, time, done, item_type FROM entries WHERE kind IN ('action', 'project_item') AND done = 0")
  const answers = useQuery<Answer>('SELECT key, answer FROM suggestion_answers')
  const { season, goals, tactics, plans, logs } = useSeason()
  if (!profile) return null
  const w = season ? weekNumber(season, dayOf(now)) : 0
  const current = season && w >= 1 && w <= WEEKS ? season : null // current season's goals only (not the review week)
  return suggestions({
    today: dayOf(now), nowMin: now.getHours() * 60 + now.getMinutes(),
    rhythm: { work_days: profile.work_days, work_start: profile.work_start, work_end: profile.work_end },
    tasks, answers, goals: current ? goals : [], tactics: current ? tactics : [], plans, logs,
  })[0] ?? null
}

/** "Suggestion · why: Kitchen goal, free Saturday" with Do it, Not now, Stop suggesting this (WToday board). */
export function SuggestionCard({ userId, now }: { userId: string; now: Date }) {
  const s = useSuggestion(now)
  if (!s) return null
  return (
    <section className="card suggest">
      <div className="suggest-text">
        <span className="ov suggest-why">Suggestion · why: {s.why}</span>
        <span className="suggest-line">{s.text}</span>
      </div>
      <div className="suggest-acts">
        <button className="primary" onClick={() => doIt(userId, s)}>Do it</button>
        <button className="ghost" onClick={() => answer(userId, s.key, 'not_now')}>Not now</button>
        <button className="link-btn quiet-link" onClick={() => answer(userId, s.stopKey, 'stop')}>Stop suggesting this</button>
      </div>
    </section>
  )
}
