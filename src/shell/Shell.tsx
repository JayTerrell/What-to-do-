import { useEffect, useState, type ReactNode } from 'react'
import { Link, navigate, type Route } from '../router'
import { useSyncState } from '../useSyncState'
import { hintSeen, markHintSeen } from './hint'
import { IconLife, IconMic, IconMind, IconToday, IconWeek, IconYou } from './icons'
import { Orb } from './Orb'
import { useDesktop } from './useMediaQuery'
import { replace } from '../router'
import { saveTypedCapture } from '../capture/queue'
import { isJustUrl } from '../vault/data'
import { saveWord } from '../words/data'
import { typedWord } from '../words/rules'
import { useSeason } from '../season/data'
import { dayOf, lastDay, seasonName, weekNumber, WEEKS } from '../season/rules'
import { addDays } from '../today/rules'
import { IconSearch } from './icons'
import { today } from './date'

const SYNC_LABEL = { synced: 'Synced', syncing: 'Syncing', offline: 'Offline. Everything still works.' } as const

export function SyncDot() {
  const { state, error } = useSyncState()
  const label = error ? `${SYNC_LABEL[state]} (${error})` : SYNC_LABEL[state]
  return <span className={`dot ${state}`} role="status" aria-label={label} title={label} />
}

export function Logo() {
  return (
    <div className="logo">
      <span className="logo-mark" aria-hidden="true" />
      <span>Life OS</span>
      <SyncDot />
    </div>
  )
}

function ChatHint({ desktop }: { desktop: boolean }) {
  const [show, setShow] = useState(() => !hintSeen())
  if (!show) return null
  return (
    <div className="hint" role="note">
      <div className="hint-title">Chat with me about anything</div>
      <div className="hint-body">
        About your week, your Vault, your journal. {desktop ? 'Open Chat here or press Cmd J.' : 'Tap Chat any time.'}
      </div>
      <button className="hint-ok" onClick={() => { markHintSeen(); setShow(false) }}>Got it</button>
    </div>
  )
}

export function ChatPill({ desktop }: { desktop: boolean }) {
  return (
    <div className="chat-wrap">
      <Link to="/chat" className="askpill" onClick={markHintSeen}>
        <Orb size={desktop ? 32 : 28} />
        {desktop ? <>Chat with Life OS <span className="kb">⌘J</span></> : 'Chat'}
      </Link>
      <ChatHint desktop={desktop} />
    </div>
  )
}

const TABS: { to: Route; label: string; icon: () => ReactNode; desktopOnly?: boolean }[] = [
  { to: '/', label: 'Today', icon: IconToday },
  { to: '/week', label: 'Week', icon: IconWeek, desktopOnly: true },
  { to: '/life', label: 'Life', icon: IconLife },
  { to: '/mind', label: 'Mind', icon: IconMind },
  { to: '/you', label: 'You', icon: IconYou },
]

function useShortcuts() {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return
      const k = e.key.toLowerCase()
      if (k === 'k') { e.preventDefault(); navigate('/capture') }
      if (k === 'j') { e.preventDefault(); navigate('/chat') }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])
}

// Which sidebar tab a full-page screen belongs to.
const TAB_OF: Partial<Record<Route, Route>> = {
  '/project': '/life', '/area': '/life', '/list': '/life', '/season': '/life',
  '/thoughts': '/mind', '/journal': '/mind', '/vault': '/mind', '/share': '/mind', '/settings': '/you', '/captures': '/you',
}

export function Shell({ route, userId, children }: { route: Route; userId: string; children: ReactNode }) {
  const desktop = useDesktop()
  useShortcuts()

  if (desktop) {
    return (
      <div className="d-app">
        <div className="glow" aria-hidden="true" />
        <aside className="d-side">
          <div className="d-logo"><Logo /></div>
          <Link to="/capture" className="d-capture"><IconMic size={18} />Capture <span className="kb-dark">⌘K</span></Link>
          <nav aria-label="Main" className="d-nav">
            {TABS.map((t) => {
              const on = (TAB_OF[route] ?? route) === t.to
              return (
                <Link key={t.to} to={t.to} className={`side${on ? ' on' : ''}`} aria-current={on ? 'page' : undefined}>
                  <t.icon />{t.label}
                </Link>
              )
            })}
          </nav>
          <SideSeason />
        </aside>
        <div className="d-main">
          <header className="d-top">
            <TypeToCapture userId={userId} />
            <span className="d-date">{today()}</span>
            <ChatPill desktop />
          </header>
          <main className="d-content">{children}</main>
        </div>
      </div>
    )
  }

  return (
    <div className="p-app">
      <div className="glow" aria-hidden="true" />
      <header className="p-top">
        <Logo />
        <ChatPill desktop={false} />
      </header>
      <main className="p-content">{children}</main>
      <nav aria-label="Main" className="p-nav">
        <div className="p-nav-bar">
          {/* Mic in the middle: the far right is where thumbs expect the last tab (You). */}
          {TABS.filter((t) => !t.desktopOnly).flatMap((t, i) => [
            i === 2 && <Link key="mic" to="/capture" className="p-mic" aria-label="Capture"><IconMic /></Link>,
            <Link key={t.to} to={t.to} className="navi" aria-current={route === t.to ? 'page' : undefined}>
              <t.icon />{t.label}
            </Link>,
          ])}
        </div>
      </nav>
    </div>
  )
}

/** Top bar on a computer: type anything and press Enter to capture it (no speech step). */
function TypeToCapture({ userId }: { userId: string }) {
  const [text, setText] = useState('')
  return (
    <form className="d-search" onSubmit={async (e) => {
      e.preventDefault()
      if (!text.trim()) return
      const t = text.trim()
      setText('')
      // A pasted link goes to the Vault, "word: reticent" to Words; anything else is a capture to sort.
      if (isJustUrl(t)) return replace('/share', `?url=${encodeURIComponent(t)}`)
      const word = typedWord(t)
      if (word) return replace('/words', `?id=${await saveWord(userId, word)}`)
      replace('/review', `?id=${await saveTypedCapture(userId, t)}`)
    }}>
      <IconSearch />
      <input id="type-capture" value={text} onChange={(e) => setText(e.target.value)} placeholder="Capture anything" aria-label="Capture anything: type and press Enter" />
    </form>
  )
}

/** Sidebar season card (web boards). */
function SideSeason() {
  const { season } = useSeason()
  if (!season) return null
  const today = dayOf(new Date())
  const wk = weekNumber(season, today)
  const left = Math.max(0, Math.round((Date.parse(`${addDays(lastDay(season), 1)}T12:00:00`) - Date.parse(`${today}T12:00:00`)) / 86_400_000))
  return (
    <Link to="/season" className="card side-season">
      <span className="ov" style={{ color: 'var(--sky)' }}>{seasonName(season)} season</span>
      <span className="small">{wk > WEEKS ? 'Review week' : `Week ${Math.max(wk, 1)} of ${WEEKS} · ${left} days left`}</span>
      <div className="bar"><div style={{ width: `${Math.min(100, (Math.max(wk - 1, 0) / WEEKS) * 100)}%` }} /></div>
    </Link>
  )
}
