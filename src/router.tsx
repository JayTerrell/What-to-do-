import { useEffect, useState, type AnchorHTMLAttributes } from 'react'

// Tiny path router: history API, no dependency. Offline deep links work because the
// service worker serves index.html for every navigation (navigateFallback).
export type Route = '/' | '/week' | '/life' | '/mind' | '/you' | '/capture' | '/chat'
const ROUTES: Route[] = ['/', '/week', '/life', '/mind', '/you', '/capture', '/chat']

const current = (): Route => {
  const p = window.location.pathname.replace(/\/+$/, '') || '/'
  return (ROUTES as string[]).includes(p) ? (p as Route) : '/'
}

export function navigate(to: Route) {
  if (to === current()) return
  window.history.pushState({ inApp: true }, '', to)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export function back(fallback: Route = '/') {
  if (window.history.state?.inApp) window.history.back()
  else navigate(fallback)
}

export function useRoute(): Route {
  const [route, setRoute] = useState(current)
  useEffect(() => {
    const on = () => setRoute(current())
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])
  return route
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
