import type { ReactNode } from 'react'
import { back, Link } from '../router'
import { useDesktop } from '../shell/useMediaQuery'
import { today } from '../shell/date'

export function Today() {
  const desktop = useDesktop()
  return (
    <div className="screen">
      {!desktop && <Link to="/week" className="week-link">{today()} <span aria-hidden="true">▸ Week</span></Link>}
    </div>
  )
}

export function Week() {
  return (
    <div className="screen">
      <h1 className="title">Week</h1>
    </div>
  )
}

export function Life() {
  return (
    <div className="screen">
      <h1 className="title">Life</h1>
    </div>
  )
}

export function Mind() {
  return (
    <div className="screen">
      <h1 className="title">Mind</h1>
    </div>
  )
}

/** Full-page overlay screens (Capture, Chat) with Back at the top right, per the boards. */
export function Overlay({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="overlay" role="dialog" aria-label={label}>
      <header className="overlay-top">
        <span className="ov">{label}</span>
        <button className="ghost" onClick={() => back('/')}>Back</button>
      </header>
      <div className="overlay-body">{children}</div>
    </div>
  )
}

export function Capture() {
  return (
    <Overlay label="Capture">{null}</Overlay>
  )
}

export function Chat() {
  return (
    <Overlay label="Chat">
      <h1 className="lead center">What's on your mind, Jay?</h1>
    </Overlay>
  )
}
