import { useEffect, useRef, useState } from 'react'
import { db, type Capture } from '../db'
import { back } from '../router'
import { onTranscribeError, processQueue, saveCapture } from './queue'
import { startRecording } from './recorder'
import { Review } from './Review'

type Phase = 'starting' | 'listening' | 'working' | 'saved' | 'blocked'
const BARS = 8

export function CaptureScreen({ userId }: { userId: string }) {
  const [phase, setPhase] = useState<Phase>('starting')
  const [id, setId] = useState<string | null>(null)
  const [capture, setCapture] = useState<Capture | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { const off = onTranscribeError(setError); return () => { off() } }, [])
  const recRef = useRef<Awaited<ReturnType<typeof startRecording>> | null>(null)
  const bars = useRef<(HTMLSpanElement | null)[]>([])

  // Start listening as soon as the screen opens: the mic tap was the intent.
  useEffect(() => {
    let raf = 0
    let cancelled = false
    startRecording()
      .then((rec) => {
        if (cancelled) return rec.cancel()
        recRef.current = rec
        setPhase('listening')
        const tick = () => {
          rec.levels(BARS).forEach((v, i) => {
            const el = bars.current[i]
            if (el) el.style.transform = `scaleY(${0.18 + v * 0.82})`
          })
          raf = requestAnimationFrame(tick)
        }
        tick()
      })
      .catch(() => !cancelled && setPhase('blocked'))
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      if (recRef.current && !recRef.current.stopped) recRef.current.cancel()
    }
  }, [])

  // Follow the saved capture live: it fills in when transcription finishes (now or after reconnecting).
  useEffect(() => {
    if (!id) return
    const ctrl = new AbortController()
    db.watch('SELECT * FROM captures WHERE id = ?', [id], { onResult: (r) => setCapture((r.rows?._array[0] as Capture) ?? null) }, { signal: ctrl.signal })
    return () => ctrl.abort()
  }, [id])

  const finish = async () => {
    const rec = recRef.current
    if (!rec) return
    setPhase('working')
    const recording = await rec.stop()
    setId(await saveCapture(userId, recording))
    setPhase('saved')
    processQueue() // the screen follows the capture row as it fills in
  }

  const transcript = capture?.transcript

  if (capture?.status === 'routed') {
    return (
      <div className="capture">
        <div className="glow" aria-hidden="true" />
        <header className="capture-top"><button className="back-link" onClick={() => back('/')}>← Today</button></header>
        <Review capture={capture} userId={userId} />
      </div>
    )
  }

  return (
    <div className="capture">
      <div className="glow strong" aria-hidden="true" />
      <header className="capture-top">
        <button className="back-link" onClick={() => back('/')}>← Today</button>
      </header>

      <div className="capture-body">
        {phase === 'blocked' && <h1 className="lead">Microphone is blocked. Allow it in your browser settings, then try again.</h1>}

        {(phase === 'starting' || phase === 'listening') && (
          <div className="listening" aria-live="polite">
            <div className="bars" aria-hidden="true">
              {Array.from({ length: BARS }, (_, i) => (
                <span key={i} className={`vbar vbar-${i % 3}`} ref={(el) => { bars.current[i] = el }} />
              ))}
            </div>
            <span className="ov live">{phase === 'listening' ? 'Listening' : ''}</span>
          </div>
        )}

        {phase === 'working' && <p className="ov">Transcribing</p>}

        {phase === 'saved' && (
          <>
            <p className="ov">{!capture || capture.status === 'recorded' ? (navigator.onLine ? 'Transcribing' : 'Saved') : 'Sorting'}</p>
            {transcript && <p className="transcript">{transcript}</p>}
            {error && <p className="error small">{error}</p>}
          </>
        )}
      </div>

      <footer className="capture-foot">
        {phase === 'listening' && <button className="primary tall" onClick={finish}>That's everything</button>}
        {phase === 'saved' && (
          // While sorting, the review opens on its own. Done only when it can't arrive now (offline or an error).
          error || !navigator.onLine
            ? <button className="primary tall" onClick={() => back('/')}>Done</button>
            : <button className="primary tall" disabled>{capture?.transcript ? 'Sorting' : 'Transcribing'}</button>
        )}
      </footer>
    </div>
  )
}
