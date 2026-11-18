import type { ReactNode } from 'react'
import { db, type Entry } from '../db'
import { back, Link } from '../router'
import { useDesktop } from '../shell/useMediaQuery'
import { today } from '../shell/date'
import { useQuery } from '../useQuery'

const weekday = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="section">
      <h2 className="ov">{title}</h2>
      {children}
    </section>
  )
}

const toggle = (e: Entry) => db.execute('UPDATE entries SET done = ? WHERE id = ?', [e.done ? 0 : 1, e.id])

export function Today() {
  const desktop = useDesktop()
  const focus = useQuery<Entry>(
    "SELECT * FROM entries WHERE kind = 'action' AND done = 0 ORDER BY due IS NULL, due, created_at",
  )
  return (
    <div className="screen">
      {!desktop && <Link to="/week" className="week-link">{today()} <span aria-hidden="true">▸ Week</span></Link>}
      {focus.length > 0 && (
        <Section title="Focus">
          {focus.map((e) => (
            <div key={e.id} className="card task">
              <button className="check" aria-label={`Mark ${e.title} done`} onClick={() => toggle(e)} />
              <div className="task-text">
                <span className="rtitle">{e.title}</span>
                {(e.parent || e.due) && (
                  <span className="dest">{[e.due && `due ${weekday(e.due)}`, e.parent].filter(Boolean).join(' · ')}</span>
                )}
              </div>
            </div>
          ))}
        </Section>
      )}
    </div>
  )
}

export function Week() {
  return (
    <div className="screen">
      <h1 className="title">Week</h1>
    </div>
  )
}

type Count = { name: string; total: number; open: number }

export function Life() {
  const projects = useQuery<Count>(`
    SELECT name, SUM(item) AS total, SUM(item AND done = 0) AS open FROM (
      SELECT title AS name, 0 AS item, 0 AS done FROM entries WHERE kind = 'project'
      UNION ALL SELECT parent, 1, done FROM entries WHERE kind = 'project_item' AND parent IS NOT NULL
    ) GROUP BY name ORDER BY name`)
  const intentions = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'intention' ORDER BY created_at")
  const areas = useQuery<Count>(
    "SELECT parent AS name, COUNT(*) AS total, SUM(done = 0) AS open FROM entries WHERE kind = 'action' AND parent IS NOT NULL GROUP BY parent ORDER BY parent",
  )
  const lists = useQuery<Count>(
    "SELECT parent AS name, COUNT(*) AS total, 0 AS open FROM entries WHERE kind = 'list_item' AND parent IS NOT NULL GROUP BY parent ORDER BY parent",
  )
  return (
    <div className="screen">
      <h1 className="title">Life</h1>
      {projects.length > 0 && (
        <Section title="Projects">
          {projects.map((p) => (
            <div key={p.name} className="card proj">
              <span className="rtitle">{p.name}</span>
              {p.total > 0 && (
                <>
                  <span className="dest">{p.total - p.open} of {p.total} done</span>
                  <div className="bar"><div style={{ width: `${((p.total - p.open) / p.total) * 100}%` }} /></div>
                </>
              )}
            </div>
          ))}
        </Section>
      )}
      {intentions.length > 0 && (
        <Section title="Intentions">
          <div className="tiles">{intentions.map((i) => <div key={i.id} className="tile"><span className="tile-title">{i.title}</span></div>)}</div>
        </Section>
      )}
      {areas.length > 0 && (
        <Section title="Areas">
          <div className="tiles">
            {areas.map((a) => (
              <div key={a.name} className="tile">
                <span className="tile-title">{a.name}</span>
                <span className="tile-sub">{a.open ? `${plural(a.open, 'thing')} to do` : 'Nothing due'}</span>
              </div>
            ))}
          </div>
        </Section>
      )}
      {lists.length > 0 && (
        <Section title="Lists">
          <div className="chips">{lists.map((l) => <span key={l.name} className="lchip">{l.name} · {l.total}</span>)}</div>
        </Section>
      )}
    </div>
  )
}

export function Mind() {
  const journal = useQuery<Entry>(
    "SELECT * FROM entries WHERE kind = 'journal' AND date(created_at, 'localtime') = date('now', 'localtime') ORDER BY created_at",
  )
  const thoughts = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'thought' ORDER BY created_at DESC LIMIT 20")
  const vault = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'vault' ORDER BY created_at DESC LIMIT 12")
  return (
    <div className="screen">
      <h1 className="title">Mind</h1>
      {journal.length > 0 && (
        <Section title="Journal · today">
          {journal.map((j) => (
            <div key={j.id} className="journal">
              <span className="tag">{time(j.created_at)}</span>
              <p>{j.body || j.title}</p>
            </div>
          ))}
        </Section>
      )}
      {thoughts.length > 0 && (
        <section className="section tight">
          <h2 className="ov">Thoughts</h2>
          {thoughts.map((t) => (
            <div key={t.id} className="th">
              <span className="tag" style={{ color: 'var(--sand)' }}>{new Date(t.created_at).toLocaleDateString('en-US', { weekday: 'short' })} {time(t.created_at)}</span>
              <span className="th-title">{t.title}</span>
            </div>
          ))}
        </section>
      )}
      {vault.length > 0 && (
        <Section title="Vault">
          <div className="tiles three">
            {vault.map((v) => {
              const inner = <span className="tile-title">{v.title}</span>
              return v.url
                ? <a key={v.id} className="tile" href={v.url} target="_blank" rel="noreferrer">{inner}</a>
                : <div key={v.id} className="tile">{inner}</div>
            })}
          </div>
        </Section>
      )}
    </div>
  )
}

/** Full-page overlay screens (Chat) with Back at the top right, per the boards. */
export function Overlay({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="overlay" role="dialog" aria-label={label}>
      <header className="overlay-top">
        <span className="ov">{label}</span>
        <button className="ghost" onClick={() => back('/')}>Back</button>
      </header>
      <div className="overlay-body">{children}</div>
    </div>
  )
}

export function Chat() {
  return (
    <Overlay label="Chat">
      <h1 className="lead center">What's on your mind, Jay?</h1>
    </Overlay>
  )
}
