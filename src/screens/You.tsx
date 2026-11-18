import { useEffect, useState } from 'react'
import { db, type Capture } from '../db'
import { signOut } from '../supabase'
import { Link, navigate } from '../router'
import { confirmDelete } from '../shell/confirm'
import { deleteCapture, onTranscribeError, processQueue } from '../capture/queue'
import { useQuery } from '../useQuery'

export function You({ email, name }: { email: string; name: string }) {
  return (
    <div className="screen">
      <h1 className="title">You</h1>
      <div className="card you-card">
        {name && <span className="you-name">{name}</span>}
        <span className="muted">{email}</span>
      </div>
      <Captures />
      <button
        className="ghost signout"
        onClick={async () => {
          await db.disconnectAndClear()
          await signOut()
        }}
      >
        Sign out
      </button>
    </div>
  )
}

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })

// Captures not filed yet. Tap to finish one; × deletes it.
function Captures() {
  const rows = useQuery<Capture>("SELECT * FROM captures WHERE status != 'filed' ORDER BY created_at DESC")
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const off = onTranscribeError(setError)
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
