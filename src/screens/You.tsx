import { useEffect, useState } from 'react'
import type { Capture } from '../db'
import { Link, navigate } from '../router'
import { confirmDelete } from '../shell/confirm'
import { deleteCapture, onQueueError, processQueue } from '../capture/queue'
import { useQuery } from '../useQuery'
import { parse, type Insight, type NoticedData } from '../patterns/data'
import { addDays } from '../patterns/rules'

/** Looking back: What I noticed and the Monthly update (You and WProfile boards). Hidden until the first one exists. */
function LookingBack() {
  const noticed = useQuery<Insight>("SELECT * FROM insights WHERE kind = 'noticed' ORDER BY period_start DESC, created_at DESC LIMIT 1")[0]
  const monthly = useQuery<Insight>("SELECT * FROM insights WHERE kind = 'monthly' ORDER BY period_start DESC, created_at DESC LIMIT 1")[0]
  if (!noticed && !monthly) return null
  const first = noticed ? parse<NoticedData>(noticed).facts[0] : null
  const date = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return (
    <>
      {first && (
        <button className="card noticed-card" onClick={() => navigate('/patterns', `?id=${noticed!.id}`)}>
          <span className="ov">What I noticed · every two weeks</span>
          <span className="noticed-line">{first.line}</span>
        </button>
      )}
      <section className="section">
        <h2 className="ov">Looking back</h2>
        <div className="card set-group">
          {noticed && <button className="set-row" onClick={() => navigate('/patterns', `?id=${noticed.id}`)}><span>What I noticed</span><span className="set-value">Every two weeks <span aria-hidden="true">›</span></span></button>}
          {monthly && <button className="set-row" onClick={() => navigate('/patterns', `?monthly&id=${monthly.id}`)}><span>Monthly update</span><span className="set-value">{date(addDays(monthly.period_end, 1))} <span aria-hidden="true">›</span></span></button>}
        </div>
      </section>
    </>
  )
}

export function You({ email, name }: { email: string; name: string }) {
  const total = useQuery<{ n: number }>('SELECT count(*) AS n FROM captures')[0]?.n ?? 0
  return (
    <div className="screen you">
      <h1 className="title">You</h1>
      <div className="card you-card">
        {name && <span className="you-name">{name}</span>}
        <span className="muted">{email}</span>
      </div>
      <Captures />
      <LookingBack />
      <div className="card set-group">
        {total > 0 && <Link to="/captures" className="set-row"><span>Captures</span><span className="set-value">{total} <span aria-hidden="true">›</span></span></Link>}
        <Link to="/settings" className="set-row"><span>Settings</span><span className="set-value">Payday, rhythm, reminders <span aria-hidden="true">›</span></span></Link>
      </div>
    </div>
  )
}

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })

// Captures not filed yet. Tap to finish one; × deletes it.
function Captures() {
  const rows = useQuery<Capture>("SELECT * FROM captures WHERE status != 'filed' ORDER BY created_at DESC")
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const off = onQueueError(setError)
    processQueue() // retry waiting captures whenever this list is opened
    return () => { off() }
  }, [])
  if (!rows.length) return null
  return (
    <section className="section">
      <h2 className="ov">Captures</h2>
      {error && <p className="error small">{error}</p>}
      <ul className="list">
        {rows.map((c) => (
          <li key={c.id} className="card capture-row">
            <Link to="/review" onClick={(e) => { e.preventDefault(); navigate('/review', `?id=${c.id}`) }}>
              <span className="muted small">{when(c.created_at)}</span>
              <span>{c.transcript || (c.status === 'recorded' ? 'Waiting to transcribe' : '')}</span>
            </Link>
            <button
              className="x"
              aria-label="Delete capture"
              onClick={async () => { if (await confirmDelete('Delete this capture?')) await deleteCapture(c.id) }}
            >×</button>
          </li>
        ))}
      </ul>
    </section>
  )
}
