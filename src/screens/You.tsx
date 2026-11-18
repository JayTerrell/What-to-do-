import { useEffect, useState } from 'react'
import { addItem, db, ITEMS_QUERY, removeItem, toggleItem, type Item } from '../db'
import { signOut } from '../supabase'
import { useSyncState } from '../useSyncState'

export function You({ userId, email, name }: { userId: string; email: string; name: string }) {
  return (
    <div className="screen">
      <h1 className="title">You</h1>
      <div className="card you-card">
        {name && <span className="you-name">{name}</span>}
        <span className="muted">{email}</span>
      </div>
      <SyncCheck userId={userId} />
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

// Foundations test list, kept until real data replaces it.
function SyncCheck({ userId }: { userId: string }) {
  const { error } = useSyncState()
  const [items, setItems] = useState<Item[]>([])
  const [text, setText] = useState('')

  useEffect(() => {
    const ctrl = new AbortController()
    db.watch(ITEMS_QUERY, [], { onResult: (r) => setItems(r.rows?._array ?? []) }, { signal: ctrl.signal })
    return () => ctrl.abort()
  }, [])

  return (
    <section className="section">
      <h2 className="ov">Sync check</h2>
      {error && <p className="error small">Sync problem: {error}</p>}
      <form
        className="row"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!text.trim()) return
          await addItem(text.trim(), userId)
          setText('')
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a test item" aria-label="Add a test item" />
        <button type="submit" className="primary">Add</button>
      </form>
      <ul className="list">
        {items.map((i) => (
          <li key={i.id} className="card">
            <label>
              <input type="checkbox" checked={!!i.done} onChange={(e) => toggleItem(i.id, e.target.checked)} />
              <span className={i.done ? 'done' : ''}>{i.text}</span>
            </label>
            <button className="x" aria-label={`Delete ${i.text}`} onClick={() => removeItem(i.id)}>×</button>
          </li>
        ))}
      </ul>
    </section>
  )
}
