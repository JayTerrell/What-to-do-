import { useState } from 'react'
import { db } from '../db'
import { Link } from '../router'
import { today as dateLabel } from '../shell/date'
import { useDesktop } from '../shell/useMediaQuery'
import { useQuery } from '../useQuery'
import { EditSheet } from './EditSheet'
import { addDays, clock, countdown, dayOf, shownTime, split, summary, timeline, type TodayItem } from './rules'
import { useNow } from './useNow'

const toggle = (e: TodayItem) =>
  db.execute('UPDATE entries SET done = ?, done_at = ? WHERE id = ?', e.done ? [0, null, e.id] : [1, new Date().toISOString(), e.id])

function Card({ e, now, onEdit }: { e: TodayItem; now: Date; onEdit: (e: TodayItem) => void }) {
  const c = countdown(e, now)
  const time = shownTime(e, now)
  const meta = [time && clock(time), e.parent].filter(Boolean).join(' · ')
  return (
    <div className={`card task${e.done ? ' is-done' : ''}${c?.tone === 'final' ? ' is-final' : ''}`}>
      <button className={`check${e.done ? ' on' : ''}`} aria-label={e.done ? `Mark ${e.title} not done` : `Mark ${e.title} done`} aria-pressed={!!e.done} onClick={() => toggle(e)}>
        {!!e.done && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>}
      </button>
      <button className="task-text" onClick={() => onEdit(e)}>
        <span className="task-head">
          <span className="rtitle">{e.title}</span>
          {c && <span className={`count ${c.tone}`}>{c.text}</span>}
        </span>
        {meta && <span className="dest">{meta}</span>}
      </button>
    </div>
  )
}

export function TodayScreen() {
  const desktop = useDesktop()
  const now = useNow()
  const [editing, setEditing] = useState<TodayItem | null>(null)
  // Candidates: dated open actions, plus anything checked off since yesterday. rules.ts decides the rest.
  const items = useQuery<TodayItem>(
    "SELECT id, title, parent, due, time, done, done_at, created_at FROM entries WHERE kind = 'action' AND ((done = 0 AND (due IS NOT NULL OR time IS NOT NULL)) OR done_at >= ?)",
    [addDays(dayOf(now), -1)],
  )
  const { focus, week } = split(items, now)
  const later = timeline(items, now)
  const line = summary(items, now)

  return (
    <div className="screen">
      {!desktop && <Link to="/week" className="week-link">{dateLabel()} <span aria-hidden="true">▸ Week</span></Link>}
      {line && <h1 className="lead">{line}</h1>}

      {focus.length > 0 && (
        <section className="section">
          <h2 className="ov">Focus</h2>
          {focus.map((e) => <Card key={e.id} e={e} now={now} onEdit={setEditing} />)}
        </section>
      )}

      {later.length > 0 && (
        <section className="section">
          <h2 className="ov">Later today</h2>
          <div className="timeline">
            {later.map((e) => (
              <button key={e.id} className={`tl-row${e.done ? ' is-done' : ''}`} onClick={() => setEditing(e)}>
                <span className="tl-time">{clock(e.time!)}</span>
                <span>{e.title}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {week.length > 0 && (
        <section className="section">
          <h2 className="ov">This week</h2>
          {week.map((e) => <Card key={e.id} e={e} now={now} onEdit={setEditing} />)}
        </section>
      )}

      {editing && <EditSheet key={editing.id} item={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
