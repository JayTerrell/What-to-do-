import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { addItem, db, ITEMS_QUERY, removeItem, toggleItem, type Item } from './db'
import { SupabaseConnector } from './connector'
import { configured, signInWithGoogle, signOut, supabase } from './supabase'
import { useSyncState } from './useSyncState'
import './App.css'

const connector = new SupabaseConnector()

const LABELS = {
  synced: 'Synced',
  syncing: 'Syncing…',
  offline: 'Offline. Everything still works and will sync later.',
} as const

export default function App() {
  // undefined = still reading the saved session from this device
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  useEffect(() => {
    if (!userId) return
    db.connect(connector)
  }, [userId])

  if (!configured) return <Shell><p className="sub">Missing values in <code>.env</code>. Copy <code>.env.example</code> to <code>.env</code> and fill all three.</p></Shell>
  if (session === undefined) return <Shell />
  if (!session) return <SignIn />
  return <Items userId={session.user.id} email={session.user.email ?? ''} />
}

function Shell({ children }: { children?: React.ReactNode }) {
  return (
    <main>
      <header><h1>Life OS</h1></header>
      {children}
    </main>
  )
}

function SignIn() {
  const [error, setError] = useState('')
  return (
    <Shell>
      <p className="sub">Your life, planned and remembered.</p>
      <button
        className="google"
        onClick={async () => {
          setError('')
          if (!navigator.onLine) return setError('You need a connection to sign in the first time.')
          const { error } = await signInWithGoogle()
          if (error) setError(error.message)
        }}
      >
        Continue with Google
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </Shell>
  )
}

function Items({ userId, email }: { userId: string; email: string }) {
  const { state: sync, error: syncError } = useSyncState()
  const [items, setItems] = useState<Item[]>([])
  const [text, setText] = useState('')

  // Live query: re-runs on local writes and on changes synced down from the server.
  useEffect(() => {
    const ctrl = new AbortController()
    db.watch(ITEMS_QUERY, [], { onResult: (r) => setItems(r.rows?._array ?? []) }, { signal: ctrl.signal })
    return () => ctrl.abort()
  }, [])

  return (
    <main>
      <header>
        <h1>Life OS</h1>
        <span className={`dot ${sync}`} role="status" aria-label={LABELS[sync]} title={LABELS[sync]} />
      </header>
      <p className="sub">{LABELS[sync]}</p>
      {syncError && <p className="error">Sync problem: {syncError}</p>}

      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (!text.trim()) return
          await addItem(text.trim(), userId)
          setText('')
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a test item" aria-label="Add a test item" />
        <button type="submit">Add</button>
      </form>

      <ul>
        {items.map((i) => (
          <li key={i.id}>
            <label>
              <input type="checkbox" checked={!!i.done} onChange={(e) => toggleItem(i.id, e.target.checked)} />
              <span className={i.done ? 'done' : ''}>{i.text}</span>
            </label>
            <button className="x" aria-label={`Delete ${i.text}`} onClick={() => removeItem(i.id)}>×</button>
          </li>
        ))}
        {items.length === 0 && <li className="empty">Nothing yet. Add one here, then check it shows up in Supabase.</li>}
      </ul>

      <footer>
        <span>{email}</span>
        <button
          className="link"
          onClick={async () => {
            await db.disconnectAndClear()
            await signOut()
          }}
        >
          Sign out
        </button>
      </footer>
    </main>
  )
}
