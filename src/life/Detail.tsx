import { useEffect, useState, type ReactNode } from 'react'
import { db } from '../db'
import { back, param } from '../router'
import { confirmDelete } from '../shell/confirm'
import { isBooks } from '../capture/kinds'
import { EditSheet } from '../today/EditSheet'
import { countdown, type TodayItem } from '../today/rules'
import { useNow } from '../today/useNow'
import { useQuery } from '../useQuery'
import { ensureProject, returnRolledOver, toggleDone } from './data'
import { projectSummary, rolledOver, type Row } from './rules'
import type { Entry } from '../db'
import { ThoughtRow } from '../mind/MindScreens'
import { dayOf } from '../today/rules'
import { useDesktop } from '../shell/useMediaQuery'
import { useSeason } from '../season/data'
import { pct, toDate } from '../season/rules'
import { FromVault } from '../vault/VaultScreens'

const Check = ({ r }: { r: Row }) => (
  <button className={`check round${r.done ? ' on' : ''}`} aria-label={r.done ? `Mark ${r.title} not done` : `Mark ${r.title} done`} aria-pressed={!!r.done} onClick={() => toggleDone(r.id, r.done)}>
    {!!r.done && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>}
  </button>
)

function Page({ title, children, onDelete, deleteLabel, aside }: { title: string; children: ReactNode; onDelete: () => void; deleteLabel: string; aside?: ReactNode }) {
  const main = (
    <>
      <h1 className="title">{title}</h1>
      {children}
      <button className="ghost delete-group" onClick={onDelete}>{deleteLabel}</button>
    </>
  )
  return (
    <div className="capture">
      <div className="glow" aria-hidden="true" />
      <header className="capture-top"><button className="back-link" onClick={() => back('/life')}>‹ Life</button></header>
      {aside ? (
        <div className="capture-body detail dt-split"><div className="screen">{main}</div><div className="screen">{aside}</div></div>
      ) : (
        <div className="capture-body detail">{main}</div>
      )}
    </div>
  )
}

const short = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** /project?name= : Pick up here, Tasks, what's new since your last visit, Ideas, Notes. */
export function ProjectScreen({ userId }: { userId: string }) {
  const name = param('name') ?? ''
  const now = useNow()
  const [editing, setEditing] = useState<TodayItem | null>(null)
  const [lastVisit, setLastVisit] = useState<string | null | undefined>(undefined)
  // Opening the project records the visit; "Added since your last visit" uses the visit before this one.
  useEffect(() => {
    returnRolledOver()
    ensureProject(userId, name).then(async (p) => {
      setLastVisit(p.opened_at)
      await db.execute('UPDATE entries SET opened_at = ? WHERE id = ?', [new Date().toISOString(), p.id])
    })
  }, [userId, name])
  const items = useQuery<Row>("SELECT * FROM entries WHERE kind = 'project_item' AND parent = ? ORDER BY created_at", [name])
  const thoughts = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'thought' AND parent = ? ORDER BY created_at DESC", [name])
  const s = projectSummary(name, null, items, now)
  const isNew = (r: Row) => !!lastVisit && r.created_at > lastVisit
  const tasks = items.filter((r) => (r.item_type ?? 'task') === 'task').sort((a, b) => a.done - b.done)
  const newOther = items.filter((r) => r.item_type && r.item_type !== 'task' && isNew(r))
  const ideas = items.filter((r) => r.item_type === 'idea' && !isNew(r))
  const notes = items.filter((r) => r.item_type === 'note' && !isNew(r))

  const remove = async () => {
    if (await confirmDelete(`Delete "${name}"${items.length ? ` and its ${items.length} item${items.length === 1 ? '' : 's'}` : ''}?`)) {
      await db.execute("DELETE FROM entries WHERE (kind = 'project' AND title = ?) OR (kind = 'project_item' AND parent = ?)", [name, name])
      back('/life')
    }
  }

  const desktop = useDesktop()
  const season = useSeason()
  const [projectId, setProjectId] = useState<string | null>(null)
  useEffect(() => { ensureProject(userId, name).then((p) => setProjectId(p.id)) }, [userId, name])
  const goal = season.goals.find((g) => g.link_kind === 'project' && g.link_name === name)
  const goalPct = goal && season.season ? toDate(season.season, season.tactics.filter((t) => t.goal_id === goal.id), season.plans, season.logs, dayOf(now)) : null
  const goalEl = goal && (
    <div className="card note">
      <span className="ov">Goal</span>
      <span className="note-title">{goal.title}</span>
      <div className="bar"><div style={{ width: `${(goalPct ?? 0) * 100}%` }} /></div>
      <span className="dest">{pct(goalPct)} this season</span>
    </div>
  )
  const side = (
    <>
      {newOther.length > 0 && <NoteList title="Added since your last visit" rows={newOther} label />}
      <FromVault ids={[...(projectId ? [projectId] : []), ...items.map((i) => i.id)]} />
      {goalEl}
      {ideas.length > 0 && <NoteList title="Ideas" rows={ideas} />}
      {notes.length > 0 && <NoteList title="Notes" rows={notes} />}
      {thoughts.length > 0 && (
        <section className="section tight">
          <h2 className="ov">Thoughts</h2>
          {thoughts.map((t) => <ThoughtRow key={t.id} t={t} today={dayOf(now)} showDay />)}
        </section>
      )}
    </>
  )

  return (
    <Page title={name} onDelete={remove} deleteLabel="Delete project" aside={desktop ? side : undefined}>
      {s.total > 0 && (
        <div className="proj-progress">
          <span className="dest">{s.done} of {s.total} done</span>
          <div className="bar"><div style={{ width: `${(s.done / s.total) * 100}%` }} /></div>
        </div>
      )}

      {s.next && (
        <button className="card pickup" onClick={() => setEditing(s.next as TodayItem)}>
          <span className="ov">Pick up here</span>
          <span className="pickup-title">{s.next.title}</span>
        </button>
      )}

      {tasks.length > 0 && (
        <section className="section">
          <h2 className="ov">Tasks</h2>
          <div className="card rows">
            {tasks.map((r) => {
              const rolled = rolledOver(r, now)
              const c = !rolled && r.due ? countdown(r as TodayItem, now) : null
              return (
                <div key={r.id} className={`lrow${r.done ? ' is-done' : ''}`}>
                  <Check r={r} />
                  <button className="lrow-text" onClick={() => setEditing(r as TodayItem)}>
                    <span className="lrow-title">{r.title}</span>
                    {(rolled || isNew(r)) && <span className="dest">{rolled ?? `Added ${short(r.created_at)}`}</span>}
                  </button>
                  {rolled ? <span className="count final">Rolled over</span> : c ? <span className={`count ${c.tone}`}>{c.text}</span> : null}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {!desktop && side}

      {editing && <EditSheet key={editing.id} item={editing} parentLabel="Project" onClose={() => setEditing(null)} />}
    </Page>
  )
}

function NoteList({ title, rows, label }: { title: string; rows: Row[]; label?: boolean }) {
  return (
    <section className="section">
      <h2 className="ov">{title}</h2>
      {rows.map((r) => (
        <div key={r.id} className="card note">
          <div className="row-head">
            <span className="note-title">{r.title}</span>
            <button className="x" aria-label={`Delete ${r.title}`} onClick={async () => { if (await confirmDelete(`Delete "${r.title}"?`)) await db.execute('DELETE FROM entries WHERE id = ?', [r.id]) }}>×</button>
          </div>
          {label && <span className="dest">{r.item_type === 'idea' ? 'Idea' : 'Note'} · {short(r.created_at)}</span>}
        </div>
      ))}
    </section>
  )
}

/** /area?name= : every action in the area, dated ones first, then "whenever" ones. */
export function AreaScreen() {
  const name = param('name') ?? ''
  const now = useNow()
  const [editing, setEditing] = useState<TodayItem | null>(null)
  const rows = useQuery<Row>(
    "SELECT * FROM entries WHERE kind = 'action' AND parent = ? AND (done = 0 OR done_at >= ?) ORDER BY done, due IS NULL, due, time, created_at",
    [name, new Date(now.getTime() - 86_400_000).toISOString()],
  )
  const remove = async () => {
    if (await confirmDelete(`Delete "${name}" and its ${rows.length} item${rows.length === 1 ? '' : 's'}?`)) {
      await db.execute("DELETE FROM entries WHERE kind = 'action' AND parent = ?", [name])
      back('/life')
    }
  }
  return (
    <Page title={name} onDelete={remove} deleteLabel="Delete area">
      {rows.length > 0 && (
        <div className="card rows">
          {rows.map((r) => {
            const c = r.due ? countdown(r as TodayItem, now) : null
            return (
              <div key={r.id} className={`lrow${r.done ? ' is-done' : ''}`}>
                <Check r={r} />
                <button className="lrow-text" onClick={() => setEditing(r as TodayItem)}><span className="lrow-title">{r.title}</span></button>
                {c && <span className={`count ${c.tone}`}>{c.text}</span>}
              </div>
            )
          })}
        </div>
      )}
      {editing && <EditSheet key={editing.id} item={editing} onClose={() => setEditing(null)} />}
    </Page>
  )
}

/** /list?name= : a collection. Books show Reading / Read; other lists check off. */
export function ListScreen() {
  const name = param('name') ?? ''
  const books = isBooks(name)
  const rows = useQuery<Row>("SELECT * FROM entries WHERE kind = 'list_item' AND parent = ? ORDER BY done, created_at DESC", [name])
  const removeOne = async (r: Row) => { if (await confirmDelete(`Delete "${r.title}"?`)) await db.execute('DELETE FROM entries WHERE id = ?', [r.id]) }
  const remove = async () => {
    if (await confirmDelete(`Delete "${name}" and its ${rows.length} item${rows.length === 1 ? '' : 's'}?`)) {
      await db.execute("DELETE FROM entries WHERE kind = 'list_item' AND parent = ?", [name])
      back('/life')
    }
  }
  return (
    <Page title={name} onDelete={remove} deleteLabel="Delete list">
      {rows.length > 0 && (
        <div className="card rows">
          {rows.map((r) => (
            <div key={r.id} className={`lrow${!books && r.done ? ' is-done' : ''}`}>
              {!books && <Check r={r} />}
              <span className="lrow-text">{r.url ? <a className="lrow-title" href={r.url} target="_blank" rel="noreferrer">{r.title}</a> : <span className="lrow-title">{r.title}</span>}</span>
              {books && (
                <button className={`pill status${r.done ? ' read' : ''}`} aria-label={`${r.title}: ${r.done ? 'read' : 'reading'}. Tap to change`} onClick={() => toggleDone(r.id, r.done)}>
                  {r.done ? 'Read' : 'Reading'}
                </button>
              )}
              <button className="x" aria-label={`Delete ${r.title}`} onClick={() => removeOne(r)}>×</button>
            </div>
          ))}
        </div>
      )}
    </Page>
  )
}
