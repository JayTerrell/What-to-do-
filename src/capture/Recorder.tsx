import { useEffect, useRef, useState } from 'react'
import { IconMic, IconPause, IconPlay, IconRedo } from '../shell/icons'
import { confirmDelete } from '../shell/confirm'
import { useProfile } from '../profile/profile'
import { startRecording, type Recording } from './recorder'

type State = 'intro' | 'ready' | 'recording' | 'paused' | 'blocked'
type Rec = Awaited<ReturnType<typeof startRecording>>
const BARS = 12

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const GREETINGS = [
  "What's on your mind",
  'What are you thinking about',
  'Anything on your mind',
  "What's going on",
  'What do you want to get down',
  "What's on your list",
  'What should we capture',
  'Got something to get out of your head',
]

/** "What's on your mind?" -> "What's on your mind, Jay?" once the name is known. */
const withName = (line: string, name: string | null | undefined) => {
  const first = name?.trim().split(/\s+/)[0]
  return first ? line.replace(/\?$/, `, ${first}?`) : line
}

/** A different opening line each visit, never the same one twice in a row. */
function pickGreeting() {
  let last = -1
  try { last = Number(localStorage.getItem('lifeos.greeting') ?? -1) } catch { /* private mode: no memory, still works */ }
  let i = Math.floor(Math.random() * GREETINGS.length)
  if (i === last) i = (i + 1) % GREETINGS.length
  try { localStorage.setItem('lifeos.greeting', String(i)) } catch { /* ignore */ }
  return `${GREETINGS[i]}?`
}

/** Voice | Type switch, top left. */
function ModeToggle({ mode, onVoice, onType }: { mode: 'voice' | 'type'; onVoice: () => void; onType: () => void }) {
  return (
    <div className="mode-toggle" role="tablist" aria-label="How you capture">
      <button role="tab" aria-selected={mode === 'voice'} className={mode === 'voice' ? 'on' : ''} onClick={onVoice}>Voice</button>
      <button role="tab" aria-selected={mode === 'type'} className={mode === 'type' ? 'on' : ''} onClick={onType}>Type</button>
    </div>
  )
}

/**
 * Record screen. Opens on a short prompt with Start talking and Type instead; Start talking begins
 * recording straight away. Nothing records until the middle button is tapped, and nothing is saved
 * until "That's everything". Cancel throws the recording away without asking.
 */
export function Recorder({ onCancel, onFinish, onType, cancelLabel = 'Cancel', title, sub, footnote, intro = true, doneLabel = "That's everything, sort it" }: {
  onCancel: () => void
  onFinish: (r: Recording) => void
  /** Optional: offer "Type instead" (typing or pasting a link). */
  onType?: (text: string) => void
  cancelLabel?: string
  /** Optional heading, used by onboarding's first brain dump. */
  title?: string
  sub?: string
  footnote?: string
  /** Open on the prompt screen. Off for "Add more", which goes straight to the record button. */
  intro?: boolean
  /** Text of the button under the timer. */
  doneLabel?: string
}) {
  const profile = useProfile()
  // Pick the line once; the name is added when the profile has loaded.
  const [line] = useState(() => pickGreeting())
  const [state, setState] = useState<State>(intro ? 'intro' : 'ready')
  const [mode, setMode] = useState<'voice' | 'type'>('voice')
  const [draft, setDraft] = useState('') // typed text, kept if you flip back to Voice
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
    bars.current.forEach((el) => el && (el.style.transform = ''))
    setState('paused')
  }

  const resume = () => {
    rec.current?.resume()
    clockStart.current = Date.now()
    setState('recording')
  }

  const discard = () => {
    rec.current?.cancel()
    rec.current = null
    banked.current = 0
    setElapsed(0)
    bars.current.forEach((el) => el && (el.style.transform = ''))
    setState('ready')
  }

  // Type while a recording exists: pause it first, then warn. Cancel leaves it paused so Play carries on.
  const goType = async () => {
    if (mode === 'type') return
    if (state === 'recording' || state === 'paused') {
      if (state === 'recording') pause()
      if (!(await confirmDelete("You'll lose your recording if you continue.", 'Continue', 'Cancel'))) return
      discard()
    }
    setMode('type')
  }
  const goVoice = () => {
    if (mode === 'voice') return
    setMode('voice')
    setState((s) => (s === 'intro' ? 'ready' : s))
  }

  const finish = async () => {
    const r = rec.current
    if (!r) return
    rec.current = null
    onFinish(await r.stop())
  }

  const toggle = onType ? <ModeToggle mode={mode} onVoice={goVoice} onType={goType} /> : <span />

  if (mode === 'type' && onType) {
    return (
      <div className="capture">
        <div className="glow strong" aria-hidden="true" />
        <header className="capture-top rec-top">
          {toggle}
          <button className="back-link" onClick={onCancel}>{cancelLabel}</button>
        </header>
        <div className="capture-body">
          {title && <div className="onb-head"><h1 className="lead">{title}</h1></div>}
          <textarea className="edit-words" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Type, or paste a link" aria-label="Type, or paste a link" />
        </div>
        <footer className="capture-foot">
          <button className="primary tall" disabled={!draft.trim()} onClick={() => onType(draft.trim())}>That's everything</button>
        </footer>
      </div>
    )
  }

  if (state === 'intro') {
    const heading = title ?? withName(line, profile?.name)
    return (
      <div className="capture">
        <div className="glow strong" aria-hidden="true" />
        <header className="capture-top">
          <button className="back-link" onClick={onCancel}>{cancelLabel}</button>
        </header>
        <div className="capture-body capture-intro">
          <div className="intro-head">
            <h1 className="intro-title">{heading}</h1>
            {sub && <p className="intro-sub">{sub}</p>}
          </div>
          <div className="intro-actions">
            <button className="intro-go" onClick={begin}><IconMic size={20} />Start talking</button>
            {onType && <button className="intro-alt" onClick={goType}>Type instead</button>}
          </div>
          {footnote && <span className="muted small center">{footnote}</span>}
        </div>
      </div>
    )
  }

  const main =
    state === 'recording' ? { label: 'Pause', icon: <IconPause />, on: pause }
    : state === 'paused' ? { label: 'Resume', icon: <IconPlay />, on: resume }
    : { label: 'Record', icon: <IconMic size={30} />, on: begin }
  const status = state === 'recording' ? 'Listening' : state === 'paused' ? 'Paused' : ''

  return (
    <div className="capture">
      <div className="glow strong" aria-hidden="true" />
      <header className="capture-top rec-top">
        {toggle}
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
          <>
            <div className="listen-row" aria-live="polite">
              <div className="bars" aria-hidden="true">
                {Array.from({ length: BARS }, (_, i) => (
                  <span key={i} className={`vbar vbar-${i % 3}`} ref={(el) => { bars.current[i] = el }} />
                ))}
              </div>
              <span className={`listen-label ${state}`}>{status && <i className="listen-dot" aria-hidden="true" />}{status}</span>
            </div>

            <div className="rec-card">
              <span className={`rec-time ${state}`} role="timer">{clock(elapsed)}</span>
              <div className="rec-controls">
                <button className="round small" aria-label="Start over" disabled={state === 'ready'} onClick={discard}><IconRedo /></button>
                <button className={`round big${state === 'recording' ? ' on' : ''}`} aria-label={main.label} onClick={main.on}>{main.icon}</button>
                <span className="round small spacer" aria-hidden="true" />
              </div>
            </div>

            <button className="intro-go" disabled={state === 'ready'} onClick={finish}>{doneLabel}</button>
          </>
        )}
        {footnote && <span className="muted small center">{footnote}</span>}
      </div>
    </div>
  )
}
