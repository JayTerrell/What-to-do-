import { useEffect, useState } from 'react'
import { db, type Capture } from '../db'
import { back, param } from '../router'
import { Review } from './Review'

/** /review?id=… : review a capture that was routed while you were elsewhere. */
export function ReviewScreen({ userId }: { userId: string }) {
  const id = param('id')
  const [capture, setCapture] = useState<Capture | null>(null)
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
        <div className="capture-body">{capture.transcript ? <p className="transcript">{capture.transcript}</p> : <p className="ov">Saved</p>}</div>
      )}
    </div>
  )
}
