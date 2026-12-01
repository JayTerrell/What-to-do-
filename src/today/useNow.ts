import { useEffect, useState } from 'react'

/** The current time, refreshed every minute: live countdowns tick, and Today rolls over at midnight. */
export function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer = 0
    const tick = () => {
      setNow(new Date())
      timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000)) // on the minute
    }
    timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000))
    const wake = () => document.visibilityState === 'visible' && setNow(new Date())
    document.addEventListener('visibilitychange', wake)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [])
  return now
}
