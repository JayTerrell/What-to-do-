import { useSyncExternalStore, type AnchorHTMLAttributes } from 'react'
import { flushSync } from 'react-dom'

// Tiny path router: history API, no dependency. Offline deep links work because the
// service worker serves index.html for every navigation (navigateFallback).
export type Route = '/' | '/week' | '/life' | '/mind' | '/you' | '/capture' | '/review' | '/chat' | '/settings' | '/project' | '/area' | '/list' | '/season' | '/thoughts' | '/journal' | '/vault' | '/share' | '/words' | '/patterns' | '/captures'
const ROUTES: Route[] = ['/', '/week', '/life', '/mind', '/you', '/capture', '/review', '/chat', '/settings', '/project', '/area', '/list', '/season', '/thoughts', '/journal', '/vault', '/share', '/words', '/patterns', '/captures']
const TABS: Route[] = ['/', '/week', '/life', '/mind', '/you']

/**
 * How a screen change moves (styles.css, "Motion"): forward slides in, back slides out, tab rises in,
 * soft is a quick fade, reveal opens from the Chat pill. Uses the browser's View Transitions
 * (Chrome, Edge, Safari 18); elsewhere, and with reduced motion, the screen just changes.
 */
export type Nav = 'forward' | 'back' | 'tab' | 'soft' | 'reveal'

const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const href = () => window.location.pathname + window.location.search

type Transitioning = Document & { startViewTransition?: (update: () => void) => { finished: Promise<unknown> } }

function change(nav: Nav | null, mutate: () => void) {
  const update = () => { mutate(); emit() }
  const doc = document as Transitioning
  if (!nav || !doc.startViewTransition || document.visibilityState === 'hidden' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return update()
  const root = document.documentElement
  root.dataset.nav = nav
  if (nav === 'reveal') {
    // Opens from the Chat pill (the Ask board's reveal).
    const r = document.querySelector('.askpill')?.getBoundingClientRect()
    root.style.setProperty('--rx', `${r ? r.left + r.width / 2 : window.innerWidth - 60}px`)
    root.style.setProperty('--ry', `${r ? r.top + r.height / 2 : 72}px`)
  }
  const t = doc.startViewTransition(() => flushSync(update))
  t.finished.catch(() => {}).finally(() => { if (root.dataset.nav === nav) delete root.dataset.nav })
}

// The browser's own back and forward buttons.
if (typeof window !== 'undefined') window.addEventListener('popstate', () => change('back', () => {}))

const current = (): Route => {
  const p = window.location.pathname.replace(/\/+$/, '') || '/'
  return (ROUTES as string[]).includes(p) ? (p as Route) : '/'
}

/** `?id=` style parameter of the current URL, e.g. the capture on /review. */
export const param = (name: string) => new URLSearchParams(window.location.search).get(name)

/** Go to a screen, adding a back step. Moves like a tab change between tabs, a reveal into Chat, otherwise forward. */
export function navigate(to: Route, query = '', nav?: Nav) {
  if (to + query === href()) return // already there
  const from = current()
  const how: Nav = nav ?? (to === from ? 'soft' : TABS.includes(from) && TABS.includes(to) ? 'tab' : to === '/chat' ? 'reveal' : 'forward')
  change(how, () => window.history.pushState({ inApp: true }, '', to + query))
}

/** Swap the current screen without adding a back step (e.g. recorder -> words). Same screen: no transition. */
export function replace(to: Route, query = '') {
  change(to === current() ? null : 'soft', () => window.history.replaceState({ inApp: true }, '', to + query))
}

export function back(fallback: Route = '/') {
  if (window.history.state?.inApp) window.history.back() // the popstate listener above animates it
  else navigate(fallback, '', 'back')
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

export function useRoute(): Route {
  // Track the whole location so a change in the query (e.g. /settings?edit=payday) re-renders too.
  useSyncExternalStore(subscribe, href)
  return current()
}

export function Link({ to, ...rest }: { to: Route } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      href={to}
      {...rest}
      onClick={(e) => {
        rest.onClick?.(e)
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        navigate(to)
      }}
    />
  )
}
