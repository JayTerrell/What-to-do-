import type { ReactNode } from 'react'
import { db, type Entry } from '../db'
import { back } from '../router'
import { useQuery } from '../useQuery'
import { confirmDelete } from '../shell/confirm'

/** Delete one filed item after asking. */
const remove = async (e: Entry) => {
  if (await confirmDelete(`Delete "${e.title}"?`)) await db.execute('DELETE FROM entries WHERE id = ?', [e.id])
}

const X = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button className="x" aria-label={`Delete ${label}`} onClick={onClick}>×</button>
)

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="section">
      <h2 className="ov">{title}</h2>
      {children}
    </section>
  )
}

export function Week() {
  return (
    <div className="screen">
      <h1 className="title">Week</h1>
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
              <div className="row-head"><span className="tag">{time(j.created_at)}</span><X label="journal entry" onClick={() => remove(j)} /></div>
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
              <div className="row-head">
                <span className="tag" style={{ color: 'var(--sand)' }}>{new Date(t.created_at).toLocaleDateString('en-US', { weekday: 'short' })} {time(t.created_at)}</span>
                <X label={t.title} onClick={() => remove(t)} />
              </div>
              <span className="th-title">{t.title}</span>
            </div>
          ))}
        </section>
      )}
      {vault.length > 0 && (
        <Section title="Vault">
          <div className="tiles three">
            {vault.map((v) => {
              return (
                <div key={v.id} className="tile">
                  <div className="row-head">
                    {v.url ? <a className="tile-title" href={v.url} target="_blank" rel="noreferrer">{v.title}</a> : <span className="tile-title">{v.title}</span>}
                    <X label={v.title} onClick={() => remove(v)} />
                  </div>
                </div>
              )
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
