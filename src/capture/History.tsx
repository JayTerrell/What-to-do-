import { useState } from 'react'
import type { Capture, Entry } from '../db'
import { back, navigate } from '../router'
import { confirmDelete } from '../shell/confirm'
import { dayOf, addDays } from '../today/rules'
import { useNow } from '../today/useNow'
import { useQuery } from '../useQuery'
import { deleteCapture } from './queue'
import { KIND } from './kinds'

type Row = Capture & { n: number }

const dayHead = (day: string, today: string) => {
  if (day === today) return 'Today'
  if (day === addDays(today, -1)) return 'Yesterday'
  const d = new Date(`${day}T12:00:00`)
  if (day >= addDays(today, -6)) return d.toLocaleDateString('en-US', { weekday: 'long' })
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(day.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) })
}
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

/** /captures: everything you've said or typed, newest first, with what it became. Deleting removes the words only. */
export function CapturesScreen() {
  const today = dayOf(useNow())
  const rows = useQuery<Row>('SELECT c.*, (SELECT count(*) FROM entries e WHERE e.capture_id = c.id) AS n FROM captures c ORDER BY c.created_at DESC LIMIT 400')
  const days = [...new Set(rows.map((r) => dayOf(new Date(r.created_at))))]
  return (
    <div className="capture">
      <div className="glow" aria-hidden="true" />
      <header className="onb-top"><button className="icon-btn" aria-label="Back" onClick={() => back('/you')}>‹</button><h1 className="title settings-title">Captures</h1><span /></header>
      <div className="capture-body detail">
        {days.map((d) => (
          <section key={d} className="section tight">
            <h2 className="ov">{dayHead(d, today)}</h2>
            {rows.filter((r) => dayOf(new Date(r.created_at)) === d).map((r) => <CaptureRow key={r.id} c={r} />)}
          </section>
        ))}
        {rows.length === 0 && <p className="muted">Nothing yet. Tap the mic and say what's on your mind.</p>}
      </div>
    </div>
  )
}

function CaptureRow({ c }: { c: Row }) {
  const [open, setOpen] = useState(false)
  const unfiled = c.status !== 'filed'
  const became = useQuery<Entry>('SELECT * FROM entries WHERE capture_id = ? ORDER BY created_at', [open ? c.id : ''])
  const tag = [clock(c.created_at), c.mode === 'journal' && 'Journal', unfiled ? 'Not filed yet' : c.n ? `${c.n} filed` : null].filter(Boolean).join(' · ')
  const words = c.transcript?.trim() || (c.status === 'recorded' ? 'Waiting to write this down' : 'No words')
  return (
    <div className="th">
      <button className="th-main" aria-expanded={open} onClick={() => (unfiled ? navigate('/review', `?id=${c.id}`) : setOpen(!open))}>
        <span className="tag" style={{ color: unfiled ? 'var(--sand)' : 'var(--sky)' }}>{tag}</span>
        <span className={open ? 'pt-line' : 'th-body'}>{words}</span>
      </button>
      {open && (
        <div className="th-more">
          {became.length > 0 && (
            <div className="original">
              <span className="ov">It became</span>
              {became.map((e) => <p key={e.id}><b className="became-kind">{KIND[e.kind]?.label ?? 'Item'}</b>{e.kind === 'journal' ? (e.body || e.original || e.title).slice(0, 80) : e.title}</p>)}
            </div>
          )}
          <button className="link-btn danger-text" onClick={async () => { if (await confirmDelete('Delete these words? Anything they became stays.')) await deleteCapture(c.id) }}>Delete words</button>
        </div>
      )}
    </div>
  )
}
