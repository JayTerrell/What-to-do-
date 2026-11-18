import { useEffect, useState } from 'react'
import { db, type Capture } from '../db'
import { back, param } from '../router'
import { Review } from './Review'
import { onTranscribeError, processQueue } from './queue'

/** /review?id=… : review a capture that was routed while you were elsewhere. */
export function ReviewScreen({ userId }: { userId: string }) {
  const id = param('id')
  const [capture, setCapture] = useState<Capture | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    const off = onTranscribeError(setError)
    processQueue() // sort it now if it is still waiting
    return () => { off() }
  }, [])
  useEffect(() => {
    if (!id) return
    const ctrl = new AbortController()
    db.watch('SELECT * FROM captures WHERE id = ?', [id], { onResult: (r) => setCapture((r.rows?._array[0] as Capture) ?? null) }, { signal: ctrl.signal })
    return () => ctrl.abort()
  }, [id])

  return (
    <div className="capture">
      <div className="glow" aria-hidden="true" />
      <header className="capture-top"><button className="back-link" onClick={() => back('/')}>← Today</button></header>
      {capture?.status === 'routed' && <Review capture={capture} userId={userId} />}
      {capture && capture.status !== 'routed' && (
        <div className="capture-body">
          <p className="ov">{capture.status === 'recorded' ? 'Transcribing' : 'Sorting'}</p>
          {capture.transcript && <p className="transcript">{capture.transcript}</p>}
          {error && <p className="error small">{error}</p>}
        </div>
      )}
    </div>
  )
}
