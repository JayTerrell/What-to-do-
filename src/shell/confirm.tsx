import { useEffect, useState } from 'react'

// One app-wide "Are you sure?" dialog. Call `confirmDelete(...)` anywhere; <ConfirmHost /> renders it.
type Ask = { message: string; action: string; keep: string; resolve: (ok: boolean) => void }
let show: ((a: Ask) => void) | null = null

export function confirmDelete(message: string, action = 'Delete', keep = 'Keep'): Promise<boolean> {
  return new Promise((resolve) => (show ? show({ message, action, keep, resolve }) : resolve(window.confirm(message))))
}

export function ConfirmHost() {
  const [ask, setAsk] = useState<Ask | null>(null)
  useEffect(() => {
    show = setAsk
    return () => { show = null }
  }, [])
  if (!ask) return null
  const done = (ok: boolean) => {
    ask.resolve(ok)
    setAsk(null)
  }
  return (
    <div className="scrim" onClick={() => done(false)}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-label={ask.message} onClick={(e) => e.stopPropagation()}>
        <p className="dialog-text">{ask.message}</p>
        <div className="dialog-actions">
          <button className="ghost" autoFocus onClick={() => done(false)}>{ask.keep}</button>
          <button className="danger" onClick={() => done(true)}>{ask.action}</button>
        </div>
      </div>
    </div>
  )
}
