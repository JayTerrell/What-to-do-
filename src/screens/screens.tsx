import type { ReactNode } from 'react'
import { db, type Entry } from '../db'
import { back, navigate } from '../router'
import { ThoughtRow } from '../mind/MindScreens'
import { dayOf } from '../today/rules'
import { useNow } from '../today/useNow'
import { useQuery } from '../useQuery'
import { confirmDelete } from '../shell/confirm'

/** Delete one filed item after asking. */
const remove = async (e: Entry) => {
  if (await confirmDelete(`Delete "${e.title}"?`)) await db.execute('DELETE FROM entries WHERE id = ?', [e.id])
}

const X = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button className="x" aria-label={`Delete ${label}`} onClick={onClick}>×</button>
)


function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="section">
      <h2 className="ov">{title}</h2>
      {children}
    </section>
  )
}

export function Mind() {
  const today = dayOf(useNow())
  const journal = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'journal' AND date(created_at, 'localtime') = ? ORDER BY created_at", [today])
  const thoughts = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'thought' ORDER BY created_at DESC LIMIT 3")
  const vault = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'vault' ORDER BY created_at DESC LIMIT 12")
  const last = journal.at(-1)
  return (
    <div className="screen mind">
      <h1 className="title">Mind</h1>

      <button className="card journal-card" onClick={() => navigate('/journal')}>
        <div className="row-head">
          <span className="ov">Journal · today</span>
          {journal.length > 0 && <span className="muted small">{journal.length} {journal.length === 1 ? 'entry' : 'entries'}</span>}
        </div>
        <span className="journal-prompt">How'd today go?</span>
        {last && <span className="dest">Last entry {new Date(last.created_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>}
      </button>

      {thoughts.length > 0 && (
        <section className="section tight">
          <div className="row-head" style={{ alignItems: 'center' }}><h2 className="ov">Thoughts</h2><button className="link-btn" onClick={() => navigate('/thoughts')}>All</button></div>
          {thoughts.map((t) => <ThoughtRow key={t.id} t={t} today={today} showDay />)}
        </section>
      )}

      {vault.length > 0 && (
        <Section title="Vault">
          <div className="tiles three">
            {vault.map((v) => (
              <div key={v.id} className="tile">
                <div className="row-head">
                  {v.url ? <a className="tile-title" href={v.url} target="_blank" rel="noreferrer">{v.title}</a> : <span className="tile-title">{v.title}</span>}
                  <X label={v.title} onClick={() => remove(v)} />
                </div>
              </div>
            ))}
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
