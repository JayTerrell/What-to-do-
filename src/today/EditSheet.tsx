import { useState } from 'react'
import { db } from '../db'
import { confirmDelete } from '../shell/confirm'
import { useQuery } from '../useQuery'
import type { TodayItem } from './rules'

/** Tap an action to change its title, day, time or area, or delete it. */
export function EditSheet({ item, onClose, parentLabel = 'Area' }: { item: TodayItem; onClose: () => void; parentLabel?: 'Area' | 'Project' }) {
  const [title, setTitle] = useState(item.title)
  const [due, setDue] = useState(item.due ?? '')
  const [time, setTime] = useState(item.time ?? '')
  const [area, setArea] = useState(item.parent ?? '')
  const kind = parentLabel === 'Project' ? 'project_item' : 'action'
  const areas = useQuery<{ parent: string }>('SELECT DISTINCT parent FROM entries WHERE kind = ? AND parent IS NOT NULL ORDER BY parent', [kind])
  const todayDay = new Date().toLocaleDateString('en-CA')

  const save = async () => {
    if (!title.trim()) return
    // A time with no day means today.
    const day = due || (time ? new Date().toLocaleDateString('en-CA') : '')
    await db.execute('UPDATE entries SET title = ?, due = ?, time = ?, parent = ? WHERE id = ?', [
      title.trim(), day || null, time || null, area.trim() || null, item.id,
    ])
    onClose()
  }

  const remove = async () => {
    if (await confirmDelete(`Delete "${item.title}"?`)) {
      await db.execute('DELETE FROM entries WHERE id = ?', [item.id])
      onClose()
    }
  }

  return (
    <div className="scrim" onClick={onClose}>
      <form
        className="dialog sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`Edit ${item.title}`}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); save() }}
      >
        <input className="sheet-title" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Title" />
        <div className="sheet-row">
          <label className="field"><span className="ov">Day</span><input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
          <label className="field"><span className="ov">Time</span><input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
        </div>
        <label className="field">
          <span className="ov">{parentLabel}</span>
          <input value={area} onChange={(e) => setArea(e.target.value)} list="areas" />
          <datalist id="areas">{areas.map((a) => <option key={a.parent} value={a.parent} />)}</datalist>
        </label>
        {due !== todayDay && (
          <button type="button" className="ghost" onClick={() => setDue(todayDay)}>Do today</button>
        )}
        <div className="dialog-actions">
          <button type="button" className="ghost" onClick={remove}>Delete</button>
          <button type="submit" className="primary">Save</button>
        </div>
      </form>
    </div>
  )
}
