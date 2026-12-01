import { useEffect } from 'react'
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

export const open = (to: '/project' | '/area' | '/list', name: string) => navigate(to, `?name=${encodeURIComponent(name)}`)

/** Life: projects, intentions, areas, lists. Each opens its own screen. */
export function LifeScreen() {
  const now = useNow()
  const profile = useProfile()
  useEffect(() => { returnRolledOver() }, [])
  const rows = useQuery<Row>("SELECT * FROM entries WHERE kind IN ('project', 'project_item', 'action', 'list_item', 'intention')")
  const intentions = rows.filter((r) => r.kind === 'intention') as unknown as Entry[]
  const payday = profile ? nextPaydays({ cadence: profile.pay_cadence, next: profile.pay_next, days: profile.pay_days }, dayOf(now), 1)[0] : undefined

  const areaNames = [...new Set(rows.filter((r) => r.kind === 'action' && r.parent).map((r) => r.parent!))].sort()
  const listNames = [...new Set(rows.filter((r) => r.kind === 'list_item' && r.parent).map((r) => r.parent!))].sort()
  const proj = projects(rows, now)

  return (
    <div className="screen">
      <h1 className="title">Life</h1>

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
    </div>
  )
}
