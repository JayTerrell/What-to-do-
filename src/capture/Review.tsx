import { useState } from 'react'
import type { Capture } from '../db'
import { back } from '../router'
import { destination, KIND, type Kind, type Proposed } from './kinds'
import { fileCapture } from './queue'

const count = (n: number) => (n === 1 ? 'One thing' : `${n} things`)

/** "Here's what I got." The proposal is already on the device, so this works offline. */
export function Review({ capture, userId }: { capture: Capture; userId: string }) {
  const proposed: Proposed[] = JSON.parse(capture.proposal || '[]')
  const [answers, setAnswers] = useState<Record<number, Kind>>({})
  const [saving, setSaving] = useState(false)
  const questions = proposed.filter((p) => p.question).length

  const save = async () => {
    setSaving(true)
    const items = proposed.map((p, i) => ({ ...p, kind: answers[i] ?? p.kind }))
    await fileCapture(capture.id, userId, items)
    back('/')
  }

  return (
    <>
      <div className="capture-body review">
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
        <button className="primary tall" disabled={saving} onClick={proposed.length ? save : () => fileCapture(capture.id, userId, []).then(() => back('/'))}>
          {proposed.length ? 'Save all' : 'Done'}
        </button>
        {questions > 0 && Object.keys(answers).length < questions && (
          <span className="muted small center">Skip the question and I'll file it as a {KIND[proposed.find((p) => p.question)!.kind].label.toLowerCase()}.</span>
        )}
      </footer>
    </>
  )
}
