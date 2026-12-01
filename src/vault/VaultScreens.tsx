import { useEffect, useState } from 'react'
import { db, type Entry } from '../db'
import { back, navigate, param, replace } from '../router'
import { confirmDelete } from '../shell/confirm'
import { useDesktop } from '../shell/useMediaQuery'
import { useQuery } from '../useQuery'
import { cap, doThisWeekend, firstUrl, FORMATS, labelVault, PURPOSES, purposeOf, saveToVault, SecretError, setLabel } from './data'

const saved = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const host = (url: string | null) => { try { return url ? new URL(url).hostname.replace(/^www\./, '') : '' } catch { return '' } }
const points = (e: Entry): string[] => { try { return JSON.parse(e.key_points || '[]') } catch { return [] } }

/** Icon per format, drawn like the board's 24px line icons. */
function FormatIcon({ format }: { format: string | null }) {
  const p = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
  const paths: Record<string, React.ReactNode> = {
    video: <><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3" /></>,
    prompt: <path d="m8 9-3 3 3 3M16 9l3 3-3 3M13 7l-2 10" />,
    code: <path d="m8 9-3 3 3 3M16 9l3 3-3 3M13 7l-2 10" />,
    list: <path d="M8 7h11M8 12h11M8 17h11M4 7h.01M4 12h.01M4 17h.01" />,
    article: <><path d="M5 4h14v16H5z" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
    research: <><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></>,
    social: <path d="M4 5h16v11H9l-5 4z" />,
  }
  return <span className="vicon"><svg {...p}>{paths[format ?? ''] ?? <path d="M6 4h9l3 3v13H6z" />}</svg></span>
}

function Row({ e, on, onOpen }: { e: Entry; on?: boolean; onOpen: () => void }) {
  const pin = useQuery<{ title: string }>('SELECT title FROM entries WHERE id = ?', [e.pinned_to ?? ''])[0]
  return (
    <button className={`vrow${on ? ' on' : ''}`} onClick={onOpen}>
      <FormatIcon format={e.format} />
      <span className="vrow-text">
        <span className="vrow-title">{e.title}</span>
        <span className="dest">{e.format ? [cap(e.format), e.topic, `saved ${saved(e.created_at)}`].filter(Boolean).join(' · ') : 'Labeling…'}</span>
        {pin && <span className="pinned">Pinned to: {pin.title}</span>}
      </span>
      {!!e.starred && <span className="star" aria-label="Starred">★</span>}
    </button>
  )
}

/** /vault: search, purpose and topic filters, the list; ?id= opens one item (three panes on a computer). */
export function VaultScreen({ userId }: { userId: string }) {
  const desktop = useDesktop()
  const openId = param('id')
  const [q, setQ] = useState('')
  const [purpose, setPurpose] = useState<string | null>(param('purpose'))
  const [topic, setTopic] = useState<string | null>(null)
  const all = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'vault' AND hidden = 0 ORDER BY created_at DESC")
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const shown = all.filter((e) =>
    (!purpose || e.purpose === purpose) && (!topic || e.topic === topic) &&
    words.every((w) => [e.title, e.topic, e.format, e.why, e.key_points, e.url].join(' ').toLowerCase().includes(w)))
  const topics = Object.entries(all.reduce<Record<string, number>>((a, e) => (e.topic ? { ...a, [e.topic]: (a[e.topic] ?? 0) + 1 } : a), {})).sort((a, b) => b[1] - a[1])
  const open = (id: string) => (desktop ? replace('/vault', `?id=${id}`) : navigate('/vault', `?id=${id}`))

  if (openId && !desktop) return <VaultItem id={openId} userId={userId} />

  const list = (
    <div className="vlist">
      {shown.map((e) => <Row key={e.id} e={e} on={e.id === openId} onOpen={() => open(e.id)} />)}
      {all.length > 0 && shown.length === 0 && <p className="muted">Nothing matches.</p>}
    </div>
  )
  const filters = (
    <>
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={!purpose} className={!purpose ? 'on' : ''} onClick={() => setPurpose(null)}>All</button>
        {PURPOSES.map((p) => <button key={p.value} role="tab" aria-selected={purpose === p.value} className={purpose === p.value ? 'on' : ''} onClick={() => setPurpose(purpose === p.value ? null : p.value)}>{p.label}</button>)}
      </div>
      {topics.length > 0 && (
        <section className="section">
          <h2 className="ov">Topics</h2>
          <div className="chips">
            {topics.slice(0, desktop ? 12 : 6).map(([t, n]) => (
              <button key={t} className={`lchip${topic === t ? ' on' : ''}`} aria-pressed={topic === t} onClick={() => setTopic(topic === t ? null : t)}>{t} · {n}</button>
            ))}
          </div>
        </section>
      )}
    </>
  )
  const search = (
    <label className="d-search vsearch">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></svg>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the Vault" aria-label="Search the Vault" />
    </label>
  )

  return (
    <div className="capture">
      <div className="glow" aria-hidden="true" />
      <header className="capture-top"><button className="back-link" onClick={() => back('/mind')}>← Mind</button></header>
      {desktop ? (
        <div className="capture-body detail dt-vault">
          <div className="screen">
            <div className="row-head"><h1 className="title">Vault</h1><span className="muted small">{all.length} saved</span></div>
            {search}{filters}
          </div>
          <div className="screen">{list}</div>
          <div className="screen">{openId ? <VaultItem id={openId} userId={userId} embedded /> : null}</div>
        </div>
      ) : (
        <div className="capture-body detail">
          <div className="row-head"><h1 className="title">Vault</h1><span className="muted small">{all.length} saved</span></div>
          {search}{filters}{list}
        </div>
      )}
    </div>
  )
}

/** One item: labels (tap to fix), key points, why you saved it, and actions. */
export function VaultItem({ id, userId, embedded }: { id: string; userId: string; embedded?: boolean }) {
  const [e] = useQuery<Entry>('SELECT * FROM entries WHERE id = ?', [id])
  const [editing, setEditing] = useState<null | 'format' | 'topic' | 'purpose'>(null)
  const [why, setWhy] = useState<string | null>(null)
  const [pinning, setPinning] = useState(false)
  const [note, setNote] = useState('')
  const topics = useQuery<{ topic: string }>("SELECT DISTINCT topic FROM entries WHERE kind = 'vault' AND topic IS NOT NULL ORDER BY topic")
  useEffect(() => { if (id) db.execute('UPDATE entries SET opened_at = ? WHERE id = ?', [new Date().toISOString(), id]) }, [id])
  if (!e) return null
  const p = purposeOf(e.purpose)
  // Leaving after Not useful or Delete: on a computer stay in the Vault list; on a phone go back to it.
  const leave = () => (embedded ? replace('/vault') : back('/vault'))
  const body = (
    <div className="screen vitem">
      <div className="row-head">
        <div className="labels">
          {(['purpose', 'format', 'topic'] as const).map((f) => e[f] && (
            <button key={f} className="label" style={f === 'purpose' && p ? { color: p.color } : undefined} onClick={() => setEditing(editing === f ? null : f)}>{f === 'topic' ? e.topic : cap(e[f]!)}</button>
          ))}
        </div>
        <span className="muted small">Saved {saved(e.created_at)}{host(e.url) ? ` from ${host(e.url)}` : ''}</span>
      </div>
      {editing && (
        <div className="choices wrap">
          {(editing === 'purpose' ? PURPOSES.map((x) => x.value) : editing === 'format' ? [...FORMATS] : topics.map((t) => t.topic)).map((v) => (
            <button key={v} className={e[editing] === v ? 'pill on' : 'pill'} onClick={async () => { await setLabel(e.id, editing, v); setEditing(null) }}>{editing === 'topic' ? v : cap(v)}</button>
          ))}
          {editing === 'topic' && (
            <form onSubmit={async (ev) => { ev.preventDefault(); const t = new FormData(ev.currentTarget).get('t')?.toString().trim(); if (t) { await setLabel(e.id, 'topic', t); setEditing(null) } }}>
              <input name="t" className="pill-input" placeholder="New topic" aria-label="New topic" />
            </form>
          )}
        </div>
      )}
      <h1 className="lead vtitle">{e.title}</h1>
      {!e.format && <p className="ov">Labeling</p>}
      {points(e).length > 0 && (
        <section className="section">
          <h2 className="ov">Key points</h2>
          <ul className="points">{points(e).map((x, i) => <li key={i}>{x}</li>)}</ul>
        </section>
      )}
      <div className="card why">
        <span className="ov">Why you saved it</span>
        {why === null ? (
          <button className="why-text" onClick={() => setWhy(e.why ?? '')}>{e.why ? `"${e.why}"` : 'Add a line'}</button>
        ) : (
          <form onSubmit={async (ev) => { ev.preventDefault(); await db.execute('UPDATE entries SET why = ? WHERE id = ?', [why.trim() || null, e.id]); setWhy(null) }}>
            <input className="sheet-title" autoFocus value={why} onChange={(ev) => setWhy(ev.target.value)} onBlur={async () => { await db.execute('UPDATE entries SET why = ? WHERE id = ?', [why.trim() || null, e.id]); setWhy(null) }} aria-label="Why you saved it" />
          </form>
        )}
      </div>
      <div className="choices wrap">
        {e.url && <a className="pill on" href={e.url} target="_blank" rel="noreferrer">Open{e.format === 'video' ? ' video' : ''}</a>}
        <button className="pill" onClick={async () => { await doThisWeekend(userId, e); setNote('Added to Saturday.') }}>This weekend</button>
        <button className="pill" onClick={() => setPinning(!pinning)}>Pin to a task</button>
        <button className="pill" aria-pressed={!!e.starred} onClick={() => db.execute('UPDATE entries SET starred = ? WHERE id = ?', [e.starred ? 0 : 1, e.id])}>{e.starred ? '★ Starred' : 'Star'}</button>
        <button className="pill" onClick={async () => { await db.execute('UPDATE entries SET hidden = 1 WHERE id = ?', [e.id]); leave() }}>Not useful</button>
      </div>
      {note && <p className="muted small">{note}</p>}
      {pinning && <PinPicker e={e} onDone={() => setPinning(false)} />}
      <button className="link-btn danger-text" onClick={async () => { if (await confirmDelete(`Delete "${e.title}"?`)) { await db.execute('DELETE FROM entries WHERE id = ?', [e.id]); leave() } }}>Delete</button>
    </div>
  )
  if (embedded) return <div className="card vpane">{body}</div>
  return (
    <div className="capture">
      <div className="glow" aria-hidden="true" />
      <header className="capture-top"><button className="back-link" onClick={() => back('/vault')}>← Vault</button></header>
      <div className="capture-body detail">{body}</div>
    </div>
  )
}

/** Pin to a task or project: it shows there as "From your Vault". */
function PinPicker({ e, onDone }: { e: Entry; onDone: () => void }) {
  const targets = useQuery<{ id: string; title: string; kind: string; parent: string | null }>(
    "SELECT id, title, kind, parent FROM entries WHERE done = 0 AND (kind IN ('action', 'project') OR (kind = 'project_item' AND IFNULL(item_type, 'task') = 'task')) ORDER BY kind = 'project' DESC, created_at DESC LIMIT 40")
  return (
    <div className="card rows pin-list">
      {e.pinned_to && <button className="lrow pin-row" onClick={async () => { await db.execute('UPDATE entries SET pinned_to = NULL WHERE id = ?', [e.id]); onDone() }}><span className="lrow-title">Unpin</span></button>}
      {targets.map((t) => (
        <button key={t.id} className={`lrow pin-row${t.id === e.pinned_to ? ' on' : ''}`} onClick={async () => { await db.execute('UPDATE entries SET pinned_to = ? WHERE id = ?', [t.id, e.id]); onDone() }}>
          <span className="lrow-text"><span className="lrow-title">{t.title}</span><span className="dest">{t.kind === 'project' ? 'Project' : t.parent ?? 'Action'}</span></span>
        </button>
      ))}
    </div>
  )
}

/** /share: a link shared from another app (or pasted). Ask why, then save and label. */
export function SaveScreen({ userId }: { userId: string }) {
  const text = [param('title'), param('text'), param('url')].filter(Boolean).join(' ')
  const url = param('url') || firstUrl(text)
  const [why, setWhy] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try {
      const id = await saveToVault(userId, { url, title: url ? param('title') : text, why })
      labelVault(id).catch(() => {}) // labels arrive when online; the item is already saved
      replace('/vault', `?id=${id}`)
    } catch (e) {
      setError(e instanceof SecretError ? e.message : 'Could not save this.')
      setBusy(false)
    }
  }
  return (
    <div className="capture onb">
      <div className="glow" aria-hidden="true" />
      <header className="capture-top"><button className="back-link" onClick={() => back('/mind')}>Cancel</button></header>
      <div className="capture-body onb-body">
        <div className="onb-head">
          <span className="ov">Save to Vault</span>
          <h1 className="lead">{param('title') || host(url) || text || 'Nothing to save'}</h1>
          {url && <p className="muted small">{url}</p>}
        </div>
        <label className="field">
          <span className="ov">Why did you save this?</span>
          <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Optional" aria-label="Why did you save this? (optional)" />
        </label>
        {error && <p className="error small">{error}</p>}
      </div>
      <footer className="capture-foot">
        <button className="primary tall" disabled={busy || !text.trim()} onClick={save}>Save</button>
      </footer>
    </div>
  )
}

/** "From your Vault": items pinned to this task or project (and, for a project, to its tasks). */
export function FromVault({ ids }: { ids: string[] }) {
  const items = useQuery<Entry>(`SELECT * FROM entries WHERE kind = 'vault' AND hidden = 0 AND pinned_to IN (${ids.map(() => '?').join(',') || "''"}) ORDER BY created_at DESC`, ids)
  if (!items.length) return null
  return (
    <section className="section">
      <h2 className="ov">From your Vault</h2>
      {items.map((v) => (
        <button key={v.id} className="card note vault-pin" onClick={() => navigate('/vault', `?id=${v.id}`)}>
          <span className="note-title">{v.title}</span>
          <span className="dest">{[v.format && cap(v.format), v.purpose && cap(v.purpose)].filter(Boolean).join(' · ')}</span>
        </button>
      ))}
    </section>
  )
}
