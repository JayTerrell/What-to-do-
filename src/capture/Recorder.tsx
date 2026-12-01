import { useEffect, useRef, useState } from 'react'
import { IconMic, IconPause, IconRedo } from '../shell/icons'
import { startRecording, type Recording } from './recorder'

type State = 'ready' | 'recording' | 'paused' | 'blocked'
type Rec = Awaited<ReturnType<typeof startRecording>>
const BARS = 8

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * Record screen. Nothing records until the middle button is tapped, and nothing is saved
 * until "That's everything". Cancel throws the recording away without asking.
 */
export function Recorder({ onCancel, onFinish, onType, cancelLabel = 'Cancel', title, sub, footnote }: {
  onCancel: () => void
  onFinish: (r: Recording) => void
  /** Optional: offer "Type instead" (typing or pasting a link). */
  onType?: (text: string) => void
  cancelLabel?: string
  /** Optional heading, used by onboarding's first brain dump. */
  title?: string
  sub?: string
  footnote?: string
}) {
  const [state, setState] = useState<State>('ready')
  const [typing, setTyping] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const rec = useRef<Rec | null>(null)
  const bars = useRef<(HTMLSpanElement | null)[]>([])
  const clockStart = useRef(0) // when the current recording stretch began
  const banked = useRef(0) // time recorded before the last pause

  // Live meter + timer while recording.
  useEffect(() => {
    if (state !== 'recording') return
    let raf = 0
    const tick = () => {
      rec.current?.levels(BARS).forEach((v, i) => {
        const el = bars.current[i]
        if (el) el.style.transform = `scaleY(${0.18 + v * 0.82})`
      })
      setElapsed(banked.current + Date.now() - clockStart.current)
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [state])

  // Leaving the screen any way (Cancel, back gesture) discards the recording.
  useEffect(() => () => rec.current?.cancel(), [])

  const begin = async () => {
    try {
      rec.current = await startRecording()
      banked.current = 0
      clockStart.current = Date.now()
      setState('recording')
    } catch {
      setState('blocked')
    }
  }

  const pause = () => {
    rec.current?.pause()
    banked.current += Date.now() - clockStart.current
    setElapsed(banked.current)
    setState('paused')
  }

  const resume = () => {
    rec.current?.resume()
    clockStart.current = Date.now()
    setState('recording')
  }

  const startOver = () => {
    rec.current?.cancel()
    rec.current = null
    setElapsed(0)
    bars.current.forEach((el) => el && (el.style.transform = ''))
    setState('ready')
  }

  const finish = async () => {
    const r = rec.current
    if (!r) return
    rec.current = null
    onFinish(await r.stop())
  }

  if (typing !== null && onType) {
    return (
      <div className="capture">
        <div className="glow strong" aria-hidden="true" />
        <header className="capture-top"><button className="back-link" onClick={() => setTyping(null)}>Cancel</button></header>
        <div className="capture-body">
          {title && <div className="onb-head"><h1 className="lead">{title}</h1></div>}
          <textarea className="edit-words" autoFocus value={typing} onChange={(e) => setTyping(e.target.value)} placeholder="Type, or paste a link" aria-label="Type, or paste a link" />
        </div>
        <footer className="capture-foot">
          <button className="primary tall" disabled={!typing.trim()} onClick={() => onType(typing.trim())}>That's everything</button>
        </footer>
      </div>
    )
  }

  const main =
    state === 'recording' ? { label: 'Pause', icon: <IconPause />, on: pause }
    : state === 'paused' ? { label: 'Resume', icon: <IconMic size={28} />, on: resume }
    : { label: 'Record', icon: <IconMic size={28} />, on: begin }

  return (
    <div className="capture">
      <div className="glow strong" aria-hidden="true" />
      <header className="capture-top">
        <button className="back-link" onClick={onCancel}>{cancelLabel}</button>
      </header>

      <div className="capture-body recorder">
        {title && (
          <div className="onb-head">
            <h1 className="lead">{title}</h1>
            {sub && <p className="muted">{sub}</p>}
          </div>
        )}
        {state === 'blocked' ? (
          <h1 className="lead">Microphone is blocked. Allow it in your browser settings, then try again.</h1>
        ) : (
          <div className="meter" aria-live="polite">
            <div className="bars" aria-hidden="true">
              {Array.from({ length: BARS }, (_, i) => (
                <span key={i} className={`vbar vbar-${i % 3}`} ref={(el) => { bars.current[i] = el }} />
              ))}
            </div>
            <span className={`ov live${state === 'recording' ? ' on' : ''}`}>{state === 'recording' ? 'Listening' : state === 'paused' ? 'Paused' : ''}</span>
            {state !== 'ready' && <span className="timer">{clock(elapsed)}</span>}
          </div>
        )}

        {state !== 'blocked' && (
          <div className="rec-controls">
            <button className="round small" aria-label="Start over" disabled={state === 'ready'} onClick={startOver}><IconRedo /></button>
            <button className={`round big${state === 'recording' ? ' on' : ''}`} aria-label={main.label} onClick={main.on}>{main.icon}</button>
            <span className="round small spacer" aria-hidden="true" />
          </div>
        )}
        {onType && state === 'ready' && <button className="link-btn type-instead" onClick={() => setTyping('')}>Type instead</button>}
      </div>

      <footer className="capture-foot column">
        <button className="primary tall" disabled={state === 'ready' || state === 'blocked'} onClick={finish}>That's everything</button>
        {footnote && <span className="muted small center">{footnote}</span>}
      </footer>
    </div>
  )
}
