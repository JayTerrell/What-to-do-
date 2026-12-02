import { useEffect, useState, type AnchorHTMLAttributes } from 'react'

// Tiny path router: history API, no dependency. Offline deep links work because the
// service worker serves index.html for every navigation (navigateFallback).
export type Route = '/' | '/week' | '/life' | '/mind' | '/you' | '/capture' | '/review' | '/chat' | '/settings' | '/project' | '/area' | '/list' | '/season' | '/thoughts' | '/journal' | '/vault' | '/share' | '/words' | '/patterns'
const ROUTES: Route[] = ['/', '/week', '/life', '/mind', '/you', '/capture', '/review', '/chat', '/settings', '/project', '/area', '/list', '/season', '/thoughts', '/journal', '/vault', '/share', '/words', '/patterns']

const current = (): Route => {
  const p = window.location.pathname.replace(/\/+$/, '') || '/'
  return (ROUTES as string[]).includes(p) ? (p as Route) : '/'
}

/** `?id=` style parameter of the current URL, e.g. the capture on /review. */
export const param = (name: string) => new URLSearchParams(window.location.search).get(name)

export function navigate(to: Route, query = '') {
  if (to + query === window.location.pathname + window.location.search) return // already there
  window.history.pushState({ inApp: true }, '', to + query)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

/** Swap the current screen without adding a back step (e.g. recorder -> words). */
export function replace(to: Route, query = '') {
  window.history.replaceState({ inApp: true }, '', to + query)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export function back(fallback: Route = '/') {
  if (window.history.state?.inApp) window.history.back()
  else navigate(fallback)
}

export function useRoute(): Route {
  // Track the whole location so a change in the query (e.g. /settings?edit=payday) re-renders too.
  const [, setHref] = useState(() => window.location.pathname + window.location.search)
  useEffect(() => {
    const on = () => setHref(window.location.pathname + window.location.search)
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])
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
        window.history.pushState({ inApp: true }, '', to)
        window.dispatchEvent(new PopStateEvent('popstate'))
      }}
    />
  )
}
