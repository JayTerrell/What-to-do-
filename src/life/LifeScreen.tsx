import { useEffect } from 'react'
import { useDesktop } from '../shell/useMediaQuery'
import { db, type Entry } from '../db'
import { navigate } from '../router'
import { confirmDelete } from '../shell/confirm'
import { nextPaydays } from '../profile/payday'
import { useProfile } from '../profile/profile'
import { dayOf } from '../today/rules'
import { useNow } from '../today/useNow'
import { useQuery } from '../useQuery'
import { returnRolledOver } from './data'
import { areaLine, isMoney, projectLine, projects, type Row } from './rules'
import { useSeason } from '../season/data'
import { addDays } from '../today/rules'
import { lastDay, pct, seasonName, toDate, weekNumber, WEEKS } from '../season/rules'

export const open = (to: '/project' | '/area' | '/list', name: string) => navigate(to, `?name=${encodeURIComponent(name)}`)

/** Life: projects, intentions, areas, lists. Each opens its own screen. */
export function LifeScreen() {
  const desktop = useDesktop()
  const now = useNow()
  const profile = useProfile()
  useEffect(() => { returnRolledOver() }, [])
  const rows = useQuery<Row>("SELECT * FROM entries WHERE kind IN ('project', 'project_item', 'action', 'list_item', 'intention')")
  const intentions = rows.filter((r) => r.kind === 'intention') as unknown as Entry[]
  const payday = profile ? nextPaydays({ cadence: profile.pay_cadence, next: profile.pay_next, days: profile.pay_days }, dayOf(now), 1)[0] : undefined

  const areaNames = [...new Set(rows.filter((r) => r.kind === 'action' && r.parent).map((r) => r.parent!))].sort()
  const listNames = [...new Set(rows.filter((r) => r.kind === 'list_item' && r.parent).map((r) => r.parent!))].sort()
  const proj = projects(rows, now)
  const { season, goals, tactics, plans, logs } = useSeason()
  const today = dayOf(now)
  const wk = season ? weekNumber(season, today) : 0
  const daysLeft = season ? Math.max(0, Math.round((new Date(`${addDays(lastDay(season), 1)}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86_400_000)) : 0

  const seasonEl = (
    <>
      {season ? (
        <button className="card season-card" onClick={() => navigate('/season')}>
          <div className="row-head">
            <span className="ov" style={{ color: 'var(--sky)' }}>{seasonName(season)} season</span>
            <span className="muted small">{wk > WEEKS ? 'Review week' : `Week ${Math.max(wk, 1)} of ${WEEKS} · ${daysLeft} days left`}</span>
          </div>
          {goals.map((g, i) => {
            const p = toDate(season, tactics.filter((t) => t.goal_id === g.id), plans, logs, today)
            return (
              <div key={g.id} className="season-goal">
                <div className="row-head"><span>{g.title}</span><span className="goal-pct">{pct(p)}</span></div>
                <div className="bar"><div className={i % 2 ? 'alt' : ''} style={{ width: `${(p ?? 0) * 100}%` }} /></div>
              </div>
            )
          })}
        </button>
      ) : (proj.length > 0 || intentions.length > 0) && (
        <button className="card season-card start" onClick={() => navigate('/season', '?start=1')}>
          <span className="ov" style={{ color: 'var(--sky)' }}>Season</span>
          <span className="pickup-title">Start a season: 12 weeks, 1 to 3 goals.</span>
        </button>
      )}
    </>
  )
  const projectsEl = (
    <>
      {proj.length > 0 && (
        <section className="section">
          <h2 className="ov">Projects</h2>
          {proj.map((p) => (
            <button key={p.name} className="card proj" onClick={() => open('/project', p.name)}>
              <span className="rtitle">{p.name}</span>
              {projectLine(p) && <span className="dest">{projectLine(p)}</span>}
              {p.total > 0 && !p.resting && <div className="bar"><div style={{ width: `${(p.done / p.total) * 100}%` }} /></div>}
            </button>
          ))}
        </section>
      )}
    </>
  )
  const intentionsEl = (
    <>
      {intentions.length > 0 && (
        <section className="section">
          <h2 className="ov">Intentions</h2>
          <div className="tiles">
            {intentions.map((i) => (
              <div key={i.id} className="tile">
                <div className="row-head">
                  <span className="tile-title">{i.title}</span>
                  <button className="x" aria-label={`Delete ${i.title}`} onClick={async () => { if (await confirmDelete(`Delete "${i.title}"?`)) await db.execute('DELETE FROM entries WHERE id = ?', [i.id]) }}>×</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  )
  const areasEl = (
    <>
      {areaNames.length > 0 && (
        <section className="section">
          <h2 className="ov">Areas</h2>
          <div className="tiles">
            {areaNames.map((a) => {
              const line = areaLine(rows.filter((r) => r.kind === 'action' && r.parent === a), now, isMoney(a) ? payday : undefined)
              return (
                <button key={a} className="tile" onClick={() => open('/area', a)}>
                  <span className="tile-title">{a}</span>
                  <span className="tile-sub">{line}</span>
                </button>
              )
            })}
          </div>
        </section>
      )}
    </>
  )
  const listsEl = (
    <>
      {listNames.length > 0 && (
        <section className="section">
          <h2 className="ov">Lists</h2>
          <div className="chips">
            {listNames.map((l) => (
              <button key={l} className="lchip" onClick={() => open('/list', l)}>
                {l} · {rows.filter((r) => r.kind === 'list_item' && r.parent === l).length}
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  )

  // On a computer (Life web board): season across the top, then projects and lists | intentions and areas.
  if (desktop) {
    return (
      <div className="screen">
        <h1 className="title">Life</h1>
        {seasonEl}
        <div className="dt-cols">
          <div className="screen">{projectsEl}{listsEl}</div>
          <div className="screen">{intentionsEl}{areasEl}</div>
        </div>
      </div>
    )
  }

  return (
    <div className="screen">
      <h1 className="title">Life</h1>
      {seasonEl}
      {projectsEl}
      {intentionsEl}
      {areasEl}
      {listsEl}
    </div>
  )
}
