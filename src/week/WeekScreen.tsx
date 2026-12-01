import { useState } from 'react'
import { navigate } from '../router'
import { inDays, nextPaydays } from '../profile/payday'
import { isWorkDay, useProfile } from '../profile/profile'
import { useSeason } from '../season/data'
import { mondayOf } from '../season/rules'
import { EditSheet } from '../today/EditSheet'
import { addDays, clock, dayOf, type TodayItem } from '../today/rules'
import { useNow } from '../today/useNow'
import { useQuery } from '../useQuery'

const at = (day: string) => new Date(`${day}T12:00:00`)
const hourShort = (t: string) => { const [h, m] = t.split(':').map(Number); const h12 = h % 12 || 12; return m ? `${h12}:${String(m).padStart(2, '0')}` : String(h12) }

/** Week view: the 7 days, payday, and the chosen day's plan. Calendar blocks arrive with Google Calendar. */
export function WeekScreen() {
  const now = useNow()
  const today = dayOf(now)
  const monday = mondayOf(today)
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const [picked, setPicked] = useState(today)
  const [editing, setEditing] = useState<TodayItem | null>(null)
  const profile = useProfile()
  const { tactics } = useSeason()
  const items = useQuery<TodayItem>(
    "SELECT id, kind, title, parent, due, time, done, done_at, created_at FROM entries WHERE (kind = 'action' OR (kind = 'project_item' AND IFNULL(item_type, 'task') = 'task')) AND due BETWEEN ? AND ? ORDER BY time IS NULL, time, created_at",
    [monday, days[6]],
  )
  const payday = profile ? nextPaydays({ cadence: profile.pay_cadence, next: profile.pay_next, days: profile.pay_days }, monday, 2).find((d) => d <= days[6]) : undefined
  const dayItems = items.filter((e) => e.due === picked)
  const timed = dayItems.filter((e) => e.time)
  const loose = dayItems.filter((e) => !e.time)
  const work = profile && isWorkDay(profile, at(picked)) ? profile : null
  const range = `${at(monday).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} to ${at(days[6]).getMonth() === at(monday).getMonth() ? at(days[6]).getDate() : at(days[6]).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`

  const rows = [
    ...(work ? [{ key: 'work', time: work.work_start, label: `${hourShort(work.work_start)} – ${hourShort(work.work_end)}`, title: 'Work hours', item: null as TodayItem | null }] : []),
    ...timed.map((e) => ({ key: e.id, time: e.time!, label: clock(e.time!), title: e.title, item: e })),
  ].sort((a, b) => a.time.localeCompare(b.time))

  return (
    <div className="screen">
      <h1 className="title">{range}</h1>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected="false" className="tab" onClick={() => navigate('/')}>Day</button>
        <button role="tab" aria-selected="true" className="tab on">Week</button>
        {tactics.length > 0 && <button role="tab" aria-selected="false" className="tab" onClick={() => navigate('/season')}>Season</button>}
      </div>

      <div className="week-strip">
        {days.map((d) => {
          const n = items.filter((e) => e.due === d && !e.done).length
          return (
            <button key={d} className={`wday${d === picked ? ' on' : ''}${d === today ? ' today' : ''}`} aria-pressed={d === picked} onClick={() => setPicked(d)}
              aria-label={`${at(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}, ${n} thing${n === 1 ? '' : 's'}`}>
              <span className="wday-name">{at(d).toLocaleDateString('en-US', { weekday: 'narrow' })}</span>
              <span className="wday-num">{at(d).getDate()}</span>
              <span className="wday-dots" aria-hidden="true">{Array.from({ length: Math.min(n, 3) }, (_, i) => <i key={i} />)}</span>
            </button>
          )
        })}
      </div>

      {payday && (
        <div className="card payline">
          <span><strong>{at(payday).toLocaleDateString('en-US', { weekday: 'short' })} {at(payday).getDate()}</strong> · Payday</span>
          <span className="green">{inDays(payday, today)}</span>
        </div>
      )}

      <section className="section">
        <h2 className="ov">{at(picked).toLocaleDateString('en-US', { weekday: 'long' })} {at(picked).getDate()}</h2>
        {rows.length > 0 && (
          <div className="timeline">
            {rows.map((r) => r.item ? (
              <button key={r.key} className={`tl-row${r.item.done ? ' is-done' : ''}`} onClick={() => setEditing(r.item)}>
                <span className="tl-time">{r.label}</span><span>{r.title}</span>
              </button>
            ) : (
              <div key={r.key} className="tl-row quiet"><span className="tl-time">{r.label}</span><span>{r.title}</span></div>
            ))}
          </div>
        )}
        {loose.map((e) => (
          <button key={e.id} className={`card task-lite${e.done ? ' is-done' : ''}`} onClick={() => setEditing(e)}>
            <span className="rtitle">{e.title}</span>
            {e.parent && <span className="dest">{e.kind === 'project_item' ? `Project · ${e.parent}` : e.parent}</span>}
          </button>
        ))}
      </section>

      {editing && <EditSheet key={editing.id} item={editing} parentLabel={editing.kind === 'project_item' ? 'Project' : 'Area'} onClose={() => setEditing(null)} />}
    </div>
  )
}
