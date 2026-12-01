import { useEffect, useState } from 'react'
import type { Capture } from '../db'
import { Link, navigate } from '../router'
import { confirmDelete } from '../shell/confirm'
import { deleteCapture, onQueueError, processQueue } from '../capture/queue'
import { useQuery } from '../useQuery'

export function You({ email, name }: { email: string; name: string }) {
  return (
    <div className="screen you">
      <h1 className="title">You</h1>
      <div className="card you-card">
        {name && <span className="you-name">{name}</span>}
        <span className="muted">{email}</span>
      </div>
      <Captures />
      <div className="card set-group">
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
