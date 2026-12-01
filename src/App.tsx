import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { db } from './db'
import { SupabaseConnector } from './connector'
import { configured, signInWithGoogle, supabase } from './supabase'
import { useRoute } from './router'
import { Shell } from './shell/Shell'
import { ConfirmHost } from './shell/confirm'
import { Chat, Life, Mind, Week } from './screens/screens'
import { TodayScreen } from './today/TodayScreen'
import { CaptureScreen } from './capture/CaptureScreen'
import { ReviewScreen } from './capture/ReviewScreen'
import { startQueue } from './capture/queue'
import { You } from './screens/You'

const connector = new SupabaseConnector()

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
    return startQueue() // transcribe any captures saved while offline
  }, [userId])

  if (!configured) return <Gate><p className="muted">Missing values in <code>.env</code>.</p></Gate>
  if (session === undefined) return <Gate />
  if (!session) return <SignIn />
  return (
    <>
      <Signed session={session} />
      <ConfirmHost />
    </>
  )
}

function Signed({ session }: { session: Session }) {
  const route = useRoute()
  const meta = session.user.user_metadata as { full_name?: string; name?: string }
  const name = (meta.full_name || meta.name || '').split(' ')[0]

  if (route === '/capture') return <CaptureScreen userId={session.user.id} />
  if (route === '/review') return <ReviewScreen userId={session.user.id} />
  if (route === '/chat') return <Chat />
  return (
    <Shell route={route}>
      {route === '/' && <TodayScreen />}
      {route === '/week' && <Week />}
      {route === '/life' && <Life />}
      {route === '/mind' && <Mind />}
      {route === '/you' && <You email={session.user.email ?? ''} name={name} />}
    </Shell>
  )
}

function Gate({ children }: { children?: React.ReactNode }) {
  return (
    <div className="gate">
      <div className="glow" aria-hidden="true" />
      <div className="logo big"><span className="logo-mark" aria-hidden="true" /><span>Life OS</span></div>
      {children}
    </div>
  )
}

function SignIn() {
  const [error, setError] = useState('')
  return (
    <Gate>
      <button
        className="primary wide"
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
    </Gate>
  )
}
