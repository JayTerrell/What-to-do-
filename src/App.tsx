import { useCallback, useEffect, useState } from 'react'
import { addItem, db, listItems, removeItem, toggleItem, type Item } from './db'
import { useOnline } from './useOnline'
import './App.css'

export default function App() {
  const online = useOnline()
  const [items, setItems] = useState<Item[]>([])
  const [text, setText] = useState('')
  const [ready, setReady] = useState(false)

  const reload = useCallback(async () => setItems(await listItems()), [])

  useEffect(() => {
    db.init().then(reload).then(() => setReady(true))
  }, [reload])

  const status = !online ? 'offline' : 'local'
  const label = !online ? 'Offline. Everything still works.' : 'On this device (sync not connected yet)'

  return (
    <main>
      <header>
        <h1>Life OS</h1>
        <span className={`dot ${status}`} role="status" aria-label={label} title={label} />
      </header>
      <p className="sub">{label}</p>

      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (!text.trim()) return
          await addItem(text.trim())
          setText('')
          reload()
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a test item" aria-label="Add a test item" />
        <button type="submit" disabled={!ready}>Add</button>
      </form>

      <ul>
        {items.map((i) => (
          <li key={i.id}>
            <label>
              <input type="checkbox" checked={!!i.done} onChange={async (e) => { await toggleItem(i.id, e.target.checked); reload() }} />
              <span className={i.done ? 'done' : ''}>{i.text}</span>
            </label>
            <button className="x" aria-label={`Delete ${i.text}`} onClick={async () => { await removeItem(i.id); reload() }}>×</button>
          </li>
        ))}
        {ready && items.length === 0 && <li className="empty">Nothing yet. Add one, then go offline and reload.</li>}
      </ul>
    </main>
  )
}
