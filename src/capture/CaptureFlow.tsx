import { useEffect, useState } from 'react'
import { db, type Capture } from '../db'
import { back } from '../router'
import { confirmDelete } from '../shell/confirm'
import { Recorder } from './Recorder'
import { SavedMark, Spinner, Working } from '../shell/Working'
import { Review } from './Review'
import { appendToCapture, deleteCapture, setTranscript, sortNow, transcribeNow } from './queue'

type Mode = 'words' | 'edit' | 'more' | 'review'

/**
 * After "That's everything": the words screen (Add more, Edit, Done), then "Here's what I got."
 * Sorting starts in the background as soon as the words exist, so Done is usually instant.
 */
export function CaptureFlow({ id, userId }: { id: string; userId: string }) {
  const [capture, setCapture] = useState<Capture | null | undefined>(undefined)
  const [mode, setMode] = useState<Mode>('words')
  const [draft, setDraft] = useState('')
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null) // this capture's own error only
  const [attempt, setAttempt] = useState(0) // bumps on Try again

  useEffect(() => {
    const ctrl = new AbortController()
    db.watch('SELECT * FROM captures WHERE id = ?', [id], { onResult: (r) => setCapture((r.rows?._array[0] as Capture) ?? null) }, { signal: ctrl.signal })
    return () => ctrl.abort()
  }, [id])

  // Drive this capture forward the moment it needs a step: words first, then sorting.
  // These run on their own, never behind older captures.
  const status = capture?.status
  const transcript = capture?.transcript
  useEffect(() => {
    if (!navigator.onLine) return
    let live = true
    const fail = (step: string) => (e: unknown) => live && setError(`${step}: ${(e as Error).message}`)
    setError(null)
    if (status === 'recorded') transcribeNow(id).catch(fail('Transcribing'))
    if (status === 'transcribed') sortNow(id).catch(fail('Sorting'))
    return () => { live = false }
  }, [id, status, transcript, attempt])

  if (capture === undefined) return <div className="capture" />
  if (capture === null) return <div className="capture"><div className="capture-body"><p className="ov">Deleted</p></div></div>

  const cancel = async () => {
    if (await confirmDelete('This message will be lost. Are you sure?')) {
      await deleteCapture(id)
      back('/')
    }
  }

  if (mode === 'more') {
    return (
      <Recorder
        intro={false}
        doneLabel="That's everything"
        onCancel={() => setMode('words')}
        onFinish={async (r) => {
          setMode('words')
          setAdding(true)
          setError(null)
          try {
            await appendToCapture(id, r)
          } catch (e) {
            setError(`Transcribing: ${(e as Error).message}`)
          } finally {
            setAdding(false)
          }
        }}
      />
    )
  }

  const words = capture.transcript?.trim()
  const waiting = capture.status === 'recorded' || adding
  const online = navigator.onLine
  const shownError = error

  return (
    <div className="capture">
      <div className="glow" aria-hidden="true" />
      <header className="capture-top">
        {mode === 'edit'
          ? <button className="back-link" onClick={() => setMode('words')}>Cancel</button>
          : <button className="back-link" onClick={cancel}>Cancel</button>}
      </header>

      {/* Review stays up while it saves ('filed'): its Saving and Saved moments are the way out. */}
      {mode === 'review' && (capture.status === 'routed' || capture.status === 'filed') ? (
        <Review capture={capture} userId={userId} />
      ) : mode === 'edit' ? (
        <>
          <div className="capture-body stage" key="edit">
            <textarea className="edit-words" value={draft} autoFocus onChange={(e) => setDraft(e.target.value)} aria-label="Your words" />
          </div>
          <footer className="capture-foot">
            <button className="primary tall" onClick={async () => { await setTranscript(id, draft.trim()); setMode('words') }}>Save</button>
          </footer>
        </>
      ) : (
        <>
          <div className="capture-body stage" key="words">
            {waiting && online && !words && <Working label="Writing down what you said" />}
            {waiting && !online && <p className="saved-note"><SavedMark size={20} />Saved. I'll write it down when you're back online.</p>}
            {words && <p className="transcript">{words}</p>}
            {adding && online && <Working inline label="Adding that" />}
            {mode === 'review' && !shownError && online && <Working inline label="Sorting what you said" />}
            {words && !adding && mode === 'words' && (
              <div className="word-actions">
                <button className="pill" disabled={!online} onClick={() => setMode('more')}>Add more</button>
                <button className="pill" onClick={() => { setDraft(words); setMode('edit') }}>Edit</button>
              </div>
            )}
            {shownError && (
              <>
                <p className="error small">{shownError}</p>
                <button className="pill" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
              </>
            )}
          </div>
          <footer className="capture-foot">
            {mode === 'review' && !shownError && online ? (
              <button className="primary tall" disabled aria-busy="true"><span className="btn-busy"><Spinner />Sorting</span></button>
            ) : !words || !online || shownError ? (
              // Can't sort right now: keep it on You and finish later.
              <button className="primary tall" disabled={waiting && online && !shownError} onClick={() => back('/')}>Done</button>
            ) : (
              <button className="primary tall" disabled={adding} onClick={() => setMode('review')}>Done</button>
            )}
          </footer>
        </>
      )}
    </div>
  )
}
