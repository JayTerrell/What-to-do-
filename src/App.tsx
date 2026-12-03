import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { db } from './db'
import { SupabaseConnector } from './connector'
import { configured, signInWithGoogle, supabase } from './supabase'
import { useRoute } from './router'
import { Shell } from './shell/Shell'
import { useDesktop } from './shell/useMediaQuery'
import { ConfirmHost } from './shell/confirm'
import { Mind } from './screens/screens'
import { WordsScreen } from './words/WordsScreen'
import { PatternsScreen } from './patterns/PatternScreens'
import { CapturesScreen } from './capture/History'
import { ensureInsights } from './patterns/data'
import { WeekScreen } from './week/WeekScreen'
import { LifeScreen } from './life/LifeScreen'
import { SeasonRoute } from './season/SeasonScreens'
import { JournalScreen, ThoughtsScreen } from './mind/MindScreens'
import { SaveScreen, VaultScreen } from './vault/VaultScreens'
import { AreaScreen, ListScreen, ProjectScreen } from './life/Detail'
import { TodayScreen } from './today/TodayScreen'
import { CaptureScreen } from './capture/CaptureScreen'
import { ReviewScreen } from './capture/ReviewScreen'
import { Onboarding } from './profile/Onboarding'
import { Settings } from './profile/Settings'
import { saveProfile, useProfile } from './profile/profile'
import { timeZone } from './profile/reminders'
import { useFirstSync } from './useSyncState'
import { startQueue } from './capture/queue'
import { answerWaiting } from './chat/data'
import { ChatScreen } from './chat/ChatScreens'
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
    const stop = startQueue() // transcribe any captures saved while offline
    // Chat questions asked offline are answered once the app is open and online again.
    const chat = () => { answerWaiting(userId).catch(() => {}); ensureInsights(userId) } // and any Patterns update that is due
    chat()
    window.addEventListener('online', chat)
    return () => { stop(); window.removeEventListener('online', chat) }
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
  const desktop = useDesktop()
  const profile = useProfile()
  const synced = useFirstSync()
  const meta = session.user.user_metadata as { full_name?: string; name?: string }
  const googleName = (meta.full_name || meta.name || '').split(' ')[0]
  const name = profile?.name || googleName

  // Keep your time zone current, so reminders arrive at your local times after travel.
  useEffect(() => {
    if (profile?.reminders_on && profile.tz !== timeZone()) saveProfile(session.user.id, { tz: timeZone() })
  }, [profile?.reminders_on, profile?.tz, session.user.id])

  // First run: once this device has synced and there is still no finished setup, show onboarding.
  // (Waiting for the first sync keeps it from showing on a new device before your profile arrives.)
  if (synced && profile !== undefined && !profile?.onboarded_at && route !== '/capture' && route !== '/review') {
    return <Onboarding userId={session.user.id} googleName={googleName} />
  }

  const uid = session.user.id
  // Full-page screens. On a phone they cover the app; on a computer they sit inside the sidebar layout (web boards).
  const page = (() => {
    switch (route) {
      case '/capture': return <CaptureScreen userId={uid} />
      case '/review': return <ReviewScreen userId={uid} />
      case '/chat': return <ChatScreen userId={uid} />
      case '/settings': return <Settings userId={uid} />
      case '/project': return <ProjectScreen key={location.search} userId={uid} />
      case '/area': return <AreaScreen key={location.search} />
      case '/list': return <ListScreen key={location.search} />
      case '/thoughts': return <ThoughtsScreen />
      case '/words': return <WordsScreen key={location.search} />
      case '/patterns': return <PatternsScreen key={location.search} />
      case '/captures': return <CapturesScreen />
      case '/journal': return <JournalScreen key={location.search} />
      case '/season': return <SeasonRoute key={location.search} userId={uid} />
      case '/vault': return <VaultScreen userId={uid} />
      case '/share': return <SaveScreen key={location.search} userId={uid} />
      default: return null
    }
  })()
  if (page && !desktop) return page
  return (
    <Shell route={route} userId={uid}>
      {page ?? (
        <>
          {route === '/' && <TodayScreen userId={uid} />}
          {route === '/week' && <WeekScreen userId={uid} />}
          {route === '/life' && <LifeScreen />}
          {route === '/mind' && <Mind userId={uid} />}
          {route === '/you' && <You email={session.user.email ?? ''} name={name} />}
        </>
      )}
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
