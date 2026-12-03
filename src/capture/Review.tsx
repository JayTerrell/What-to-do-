import { useState } from 'react'
import type { Capture } from '../db'
import { back } from '../router'
import { destination, KIND, type Kind, type Proposed } from './kinds'
import { markFresh } from '../shell/fresh'
import { SavedMark, Spinner, wait } from '../shell/Working'
import { fileCapture } from './queue'

const count = (n: number) => (n === 1 ? 'One thing' : `${n} things`)
const and = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0] ?? '')

/** "Here's what I got." The proposal is already on the device, so this works offline. */
export function Review({ capture, userId }: { capture: Capture; userId: string }) {
  const proposed: Proposed[] = JSON.parse(capture.proposal || '[]')
  const [answers, setAnswers] = useState<Record<number, Kind>>({})
  const [phase, setPhase] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [sub, setSub] = useState('')
  const questions = proposed.filter((p) => p.question).length

  // Save all: "Saving" while it is written, then a clear "Saved" moment, then back. Never an instant jump.
  const save = async () => {
    setPhase('saving')
    const t0 = Date.now()
    const items = proposed.map((p, i) => ({ ...p, kind: answers[i] ?? p.kind }))
    const ids = await fileCapture(capture.id, userId, items)
    const places = [...new Set(items.map((p) => destination(p).split(' · ')[0]).filter(Boolean))]
    setSub(ids.length ? `${count(ids.length)} filed${places.length ? ` to ${and(places)}` : ''}.` : 'Updated what you already had.')
    await wait(Math.max(0, 700 - (Date.now() - t0)))
    setPhase('saved')
    await wait(1300)
    markFresh(ids)
    back('/')
  }
  const saving = phase !== 'idle'

  return (
    <>
      <div className="capture-body review stage">
        <div className="review-head">
          <h1 className="lead">{proposed.length ? "Here's what I got." : 'Nothing to file.'}</h1>
          {proposed.length > 1 && (
            <p className="muted">
              {count(proposed.length)} from one brain dump.{questions ? ` ${questions === 1 ? 'One needs' : 'Two need'} a call from you.` : ''}
            </p>
          )}
        </div>
        {capture.transcript && <p className="quote">"{capture.transcript}"</p>}
        {proposed.map((p, i) => {
          const kind = answers[i] ?? p.kind
          return (
            <div key={i} className={`rrow${p.question ? ' ask' : ''}`}>
              {p.question ? (
                <span className="kind" style={{ color: 'var(--sand)' }}>{KIND[p.question[0]].label} or {KIND[p.question[1]].label.toLowerCase()}?</span>
              ) : (
                <span className="kind" style={{ color: KIND[kind].color }}>{KIND[kind].label}</span>
              )}
              {/* Journal entries have no title: show the start of the words. */}
              <span className={kind === 'journal' ? 'rtitle clamp' : 'rtitle'}>{kind === 'journal' ? (p.body || p.title) : p.title}</span>
              {p.question ? (
                <div className="choices">
                  {p.question.map((k) => (
                    <button key={k} className={kind === k ? 'pill on' : 'pill'} aria-pressed={kind === k} onClick={() => setAnswers({ ...answers, [i]: k })}>
                      {KIND[k].label}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="dest">{destination({ ...p, kind })}</span>
              )}
            </div>
          )
        })}
      </div>
      <footer className="capture-foot column">
        <button className="primary tall" disabled={saving} aria-busy={saving} onClick={proposed.length ? save : () => fileCapture(capture.id, userId, []).then(() => back('/'))}>
          {phase === 'saving' ? <span className="btn-busy"><Spinner />Saving</span> : phase === 'saved' ? <span className="btn-busy"><SavedMark size={18} />Saved</span> : proposed.length ? 'Save all' : 'Done'}
        </button>
        {questions > 0 && Object.keys(answers).length < questions && (
          <span className="muted small center">Skip the question and I'll file it as a {KIND[proposed.find((p) => p.question)!.kind].label.toLowerCase()}.</span>
        )}
      </footer>
      {phase === 'saved' && (
        <div className="saved-screen" role="status">
          <SavedMark size={72} />
          <span className="saved-title">Saved</span>
          <p className="saved-sub">{sub}</p>
        </div>
      )}
    </>
  )
}
