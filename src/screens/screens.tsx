import type { ReactNode } from 'react'
import type { Entry } from '../db'
import { back, navigate } from '../router'
import { ThoughtRow } from '../mind/MindScreens'
import { PURPOSES } from '../vault/data'
import { dayOf } from '../today/rules'
import { useNow } from '../today/useNow'
import { useQuery } from '../useQuery'

export function Mind() {
  const today = dayOf(useNow())
  const journal = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'journal' AND date(created_at, 'localtime') = ? ORDER BY created_at", [today])
  const thoughts = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'thought' ORDER BY created_at DESC LIMIT 3")
  const vault = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'vault' AND hidden = 0 ORDER BY created_at DESC")
  const vaultCount = vault.length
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

      {vaultCount > 0 && (
        <section className="section">
          <div className="row-head" style={{ alignItems: 'center' }}><h2 className="ov">Vault</h2><button className="link-btn" onClick={() => navigate('/vault')}>Browse {vaultCount}</button></div>
          <div className="tiles three">
            {PURPOSES.filter((p) => vault.some((v) => v.purpose === p.value)).map((p) => {
              const mine = vault.filter((v) => v.purpose === p.value)
              const kinds = [...new Set(mine.map((v) => v.format).filter(Boolean))].slice(0, 2).map((f) => (f === 'video' ? 'videos' : f === 'list' ? 'lists' : f === 'article' ? 'articles' : f === 'prompt' ? 'prompts' : `${f}s`))
              return (
                <button key={p.value} className="tile" onClick={() => navigate('/vault', `?purpose=${p.value}`)}>
                  <span className="tile-title" style={{ color: p.color }}>{p.label}</span>
                  <span className="tile-sub">{kinds.join(', ') || `${mine.length} saved`}</span>
                </button>
              )
            })}
          </div>
        </section>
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
