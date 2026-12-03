import { useState } from 'react'
import { SuggestionCard } from '../suggest/Suggestion'
import { isFresh } from '../shell/fresh'
import { db } from '../db'
import { Link } from '../router'
import { today as dateLabel } from '../shell/date'
import { useDesktop } from '../shell/useMediaQuery'
import { useQuery } from '../useQuery'
import { EditSheet } from './EditSheet'
import { addDays, clock, countdown, dayOf, shownTime, split, summary, timeline, type TodayItem } from './rules'
import { useNow } from './useNow'
import { inDays, nextPaydays, shortDate } from '../profile/payday'
import { isWorkDay, useProfile } from '../profile/profile'
import { navigate } from '../router'
import { useSeason } from '../season/data'
import { TacticRow } from '../season/SeasonScreens'
import { dueIn } from '../life/rules'
import { done as doneCount, mondayOf, needsSundayPlan, pct, planned, seasonName, weekNumber, weekScore, WEEKS } from '../season/rules'

// "9 – 5", "8:30 – 5" (the Main board's work-hours row)
const hourShort = (t: string) => { const [h, m] = t.split(':').map(Number); const h12 = h % 12 || 12; return m ? `${h12}:${String(m).padStart(2, '0')}` : String(h12) }

const toggle = (e: TodayItem) =>
  db.execute('UPDATE entries SET done = ?, done_at = ? WHERE id = ?', e.done ? [0, null, e.id] : [1, new Date().toISOString(), e.id])

function Card({ e, now, onEdit }: { e: TodayItem; now: Date; onEdit: (e: TodayItem) => void }) {
  const c = countdown(e, now)
  const time = shownTime(e, now)
  const meta = [time && clock(time), e.kind === 'project_item' ? `Project · ${e.parent}` : e.parent].filter(Boolean).join(' · ')
  return (
    <div className={`card task${e.done ? ' is-done' : ''}${c?.tone === 'final' ? ' is-final' : ''}${isFresh(e.id) ? ' fresh' : ''}`}>
      <button className={`check${e.done ? ' on' : ''}`} aria-label={e.done ? `Mark ${e.title} not done` : `Mark ${e.title} done`} aria-pressed={!!e.done} onClick={() => toggle(e)}>
        {!!e.done && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>}
      </button>
      <div className="task-col">
        <button className="task-text" onClick={() => onEdit(e)}>
          <span className="task-head">
            <span className="rtitle">{e.title}</span>
            {c && <span className={`count ${c.tone}`}>{c.text}</span>}
          </span>
          {meta && <span className="dest">{meta}</span>}
        </button>
        {e.url && <a className="vault-chip" href={e.url} target="_blank" rel="noreferrer">Open link</a>}
        <VaultChip id={e.id} />
      </div>
    </div>
  )
}

export function TodayScreen({ userId }: { userId: string }) {
  const desktop = useDesktop()
  const now = useNow()
  const [editing, setEditing] = useState<TodayItem | null>(null)
  // Candidates: dated open actions, plus anything checked off since yesterday. rules.ts decides the rest.
  const items = useQuery<TodayItem>(
    "SELECT id, kind, title, parent, due, time, done, done_at, created_at, url FROM entries WHERE (kind = 'action' OR (kind = 'project_item' AND IFNULL(item_type, 'task') = 'task')) AND ((done = 0 AND (due IS NOT NULL OR time IS NOT NULL)) OR done_at >= ?)",
    [addDays(dayOf(now), -1)],
  )
  const profile = useProfile()
  const { season, goals, tactics, plans, logs } = useSeason()
  const week = season ? weekNumber(season, dayOf(now)) : 0
  const lastScore = season && week > 1 && week <= WEEKS + 1 ? weekScore(tactics, mondayOf(addDays(dayOf(now), -7)), plans, logs) : null
  // This week's tactics still to do (met ones leave Today; they stay on the Season screen).
  const openTactics = season && week >= 1 && week <= WEEKS
    ? tactics.filter((t) => { const p = planned(t, mondayOf(dayOf(now)), plans); return p > 0 && doneCount(t, mondayOf(dayOf(now)), logs) < p })
    : []
  const goalShort = (id: string) => { const g = goals.find((x) => x.id === id); return g?.short || g?.title || '' }
  const { focus, week: weekItems } = split(items, now)
  const later = timeline(items, now)
  const day = dayOf(now)
  const payday = profile ? nextPaydays({ cadence: profile.pay_cadence, next: profile.pay_next, days: profile.pay_days }, day, 1)[0] : undefined
  const work = profile && isWorkDay(profile, now) ? profile : null
  // Later today: your timed items, plus work hours on work days, in clock order.
  const rows = [
    ...later.map((e) => ({ key: e.id, time: e.time!, item: e as TodayItem | null })),
    ...(work ? [{ key: 'work', time: work.work_start, item: null }] : []),
  ].sort((a, b) => a.time.localeCompare(b.time))
  const line = summary(items, now)
  const chips = season && week >= 1 && (
    <div className="chips">
      <button className="chip-s sky" onClick={() => navigate('/season')}>{week > WEEKS ? `${seasonName(season)} season · Review week` : `${seasonName(season)} season · Week ${week} of ${WEEKS}`}</button>
      {lastScore !== null && <span className="chip-s green">{pct(lastScore)} last week</span>}
    </div>
  )
  const sunday = needsSundayPlan(dayOf(now), plans, season) && (
    <button className="card plan-card" onClick={() => navigate('/season', '?plan=1')}>
      <span className="ov" style={{ color: 'var(--sand)' }}>Sunday plan</span>
      <span className="pickup-title">Score this week and pick next week's tactics.</span>
    </button>
  )

  if (desktop) {
    const w = mondayOf(day)
    const tPlanned = tactics.reduce((a, t) => a + planned(t, w, plans), 0)
    const tDone = tactics.reduce((a, t) => a + Math.min(doneCount(t, w, logs), planned(t, w, plans)), 0)
    const all = [...focus, ...weekItems]
    return (
      <div className="dt-today">
        <div className="dt-main">
          {chips}
          {line && <h1 className="lead xl">{line}</h1>}
          <div className="stat-row">
            {payday && (
              <div className="card stat">
                <span className="ov">Payday</span>
                <span className="stat-big">{shortDate(payday)}</span>
                <span className="green small">{inDays(payday, day)}</span>
              </div>
            )}
            {season && week >= 1 && week <= WEEKS && tPlanned > 0 && (
              <button className="card stat" onClick={() => navigate('/season')}>
                <span className="ov">This week's tactics</span>
                <span className="stat-big">{tDone} of {tPlanned} done</span>
                <div className="bar"><div className="alt" style={{ width: `${(tDone / tPlanned) * 100}%` }} /></div>
              </button>
            )}
            <DueSoon now={now} />
          </div>
          {sunday}
          {(all.length > 0 || openTactics.length > 0) && (
            <div className="card dt-list">
              <div className="row-head dt-list-head"><span className="ov">Today</span><span className="muted small">{all.filter((e) => !e.done).length + openTactics.length} items</span></div>
              {all.map((e) => {
                const c = countdown(e, now)
                const time = shownTime(e, now)
                return (
                  <div key={e.id} className={`lrow${e.done ? ' is-done' : ''}${isFresh(e.id) ? ' fresh' : ''}`}>
                    <button className={`check round${e.done ? ' on' : ''}`} aria-label={e.done ? `Mark ${e.title} not done` : `Mark ${e.title} done`} aria-pressed={!!e.done} onClick={() => toggle(e)}>
                      {!!e.done && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>}
                    </button>
                    <button className="lrow-text" onClick={() => setEditing(e)}>
                      <span className="lrow-title">{e.title}</span>
                      {e.parent && <span className="dest">{e.kind === 'project_item' ? `${e.parent} project` : e.parent}</span>}
                    </button>
                    <span className={`count ${time ? 'live' : c?.tone ?? 'quiet'}`}>{time ? clock(time) : c?.text}</span>
                  </div>
                )
              })}
              {openTactics.map((t) => <TacticRow key={t.id} t={t} userId={userId} plans={plans} logs={logs} day={day} sub={`Season tactic · ${goalShort(t.goal_id)}`} />)}
            </div>
          )}
          <SuggestionCard userId={userId} now={now} />
        </div>
        <aside className="card dt-day">
          <span className="ov">Your day</span>
          <DayTimeline items={later} work={work} now={now} onEdit={setEditing} />
        </aside>
        {editing && <EditSheet key={editing.id} item={editing} parentLabel={editing.kind === 'project_item' ? 'Project' : 'Area'} onClose={() => setEditing(null)} />}
      </div>
    )
  }

  return (
    <div className="screen">
      <Link to="/week" className="week-link">{dateLabel()} <span aria-hidden="true">▸ Week</span></Link>
      {chips}
      {line && <h1 className="lead">{line}</h1>}
      {sunday}

      {payday && (
        <div className="card payday">
          <div className="payday-text">
            <span className="ov">Payday</span>
            <span className="payday-date">{shortDate(payday)}</span>
          </div>
          <span className="payday-in">{inDays(payday, day)}</span>
        </div>
      )}

      {focus.length > 0 && (
        <section className="section">
          <h2 className="ov">Focus</h2>
          {focus.map((e) => <Card key={e.id} e={e} now={now} onEdit={setEditing} />)}
        </section>
      )}

      <SuggestionCard userId={userId} now={now} />

      {rows.length > 0 && (
        <section className="section">
          <h2 className="ov">Later today</h2>
          <div className="timeline">
            {rows.map(({ key, time, item }) =>
              item ? (
                <button key={key} className={`tl-row${item.done ? ' is-done' : ''}`} onClick={() => setEditing(item)}>
                  <span className="tl-time">{clock(time)}</span>
                  <span>{item.title}</span>
                </button>
              ) : (
                <div key={key} className="tl-row quiet">
                  <span className="tl-time">{hourShort(work!.work_start)} – {hourShort(work!.work_end)}</span>
                  <span>Work hours</span>
                </div>
              ),
            )}
          </div>
        </section>
      )}

      {openTactics.length > 0 && (
        <section className="section">
          <h2 className="ov">This week's tactics</h2>
          <div className="card rows">
            {openTactics.map((t) => <TacticRow key={t.id} t={t} userId={userId} plans={plans} logs={logs} day={dayOf(now)} sub={goalShort(t.goal_id)} />)}
          </div>
        </section>
      )}

      {weekItems.length > 0 && (
        <section className="section">
          <h2 className="ov">This week</h2>
          {weekItems.map((e) => <Card key={e.id} e={e} now={now} onEdit={setEditing} />)}
        </section>
      )}

      {editing && <EditSheet key={editing.id} item={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

const HOUR = 44 // px per hour in the day timeline

/** "Your day" (desktop): an hour grid with your timed items and work hours. Calendar blocks come later. */
export function DayTimeline({ items, work, now, onEdit, from = 7, to = 22 }: {
  items: TodayItem[]; work: { work_start: string; work_end: string } | null; now: Date; onEdit: (e: TodayItem) => void; from?: number; to?: number
}) {
  const top = (t: string) => ((Number(t.slice(0, 2)) + Number(t.slice(3, 5)) / 60 - from) * HOUR)
  const nowTop = top(now.toTimeString().slice(0, 5))
  return (
    <div className="day-grid" style={{ height: (to - from) * HOUR }}>
      {Array.from({ length: to - from }, (_, i) => (
        <div key={i} className="hour" style={{ top: i * HOUR }}><span>{clock(`${String(from + i).padStart(2, '0')}:00`).replace(':00', '')}</span></div>
      ))}
      {work && <div className="block work" style={{ top: top(work.work_start), height: Math.max(top(work.work_end) - top(work.work_start), 12) }}><span>Work hours</span></div>}
      {items.filter((e) => e.time).map((e) => (
        <button key={e.id} className={`block mine${e.done ? ' is-done' : ''}`} style={{ top: top(e.time!), height: HOUR - 6 }} onClick={() => onEdit(e)}>
          <span className="block-title">{e.title}</span>
          {e.parent && <span className="block-sub">{e.parent}</span>}
        </button>
      ))}
      {nowTop > 0 && nowTop < (to - from) * HOUR && <div className="now-line" style={{ top: nowTop }} aria-hidden="true" />}
    </div>
  )
}

/** Desktop "Due soon": the nearest open dated thing beyond today. */
function DueSoon({ now }: { now: Date }) {
  const today = dayOf(now)
  const [next] = useQuery<{ title: string; due: string }>(
    "SELECT title, due FROM entries WHERE (kind = 'action' OR kind = 'project_item') AND done = 0 AND due > ? ORDER BY due, time LIMIT 1", [today])
  if (!next) return null
  return (
    <div className="card stat">
      <span className="ov">Due soon</span>
      <span className="stat-big">{next.title}</span>
      <span className="muted small">{dueIn(next.due, now)}</span>
    </div>
  )
}

/** Board: "From your Vault: Testing login security" on a task with something pinned to it. */
function VaultChip({ id }: { id: string }) {
  const [v] = useQuery<{ id: string; title: string }>("SELECT id, title FROM entries WHERE kind = 'vault' AND hidden = 0 AND pinned_to = ? LIMIT 1", [id])
  if (!v) return null
  return <button className="vault-chip" onClick={() => navigate('/vault', `?id=${v.id}`)}>From your Vault: {v.title}</button>
}
