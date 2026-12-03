import { useState, type ReactNode } from 'react'
import { SavedMark, Spinner, wait } from '../shell/Working'
import { CADENCES, nextPaydays, ordinal, shortDate, type Cadence, type PaySchedule } from './payday'
import { dayLetter, WEEK_ORDER, type Profile } from './profile'

/**
 * Full-page step: back arrow, progress, title, body, one button at the bottom (onboarding and settings).
 * With `afterSave` the button saves visibly: Saving, then Saved, then `afterSave` runs (settings pages).
 * A failure stays on the page with its message.
 */
export function Step({ step, of, title, sub, onBack, button, onNext, afterSave, disabled, children }: {
  step?: number; of?: number; title: string; sub?: string; onBack: () => void
  button: string; onNext: () => void | Promise<void>; afterSave?: () => void; disabled?: boolean; children?: ReactNode
}) {
  const [phase, setPhase] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState('')
  const press = async () => {
    if (!afterSave) return void onNext()
    setPhase('saving')
    setError('')
    try {
      const t0 = Date.now()
      await onNext()
      await wait(Math.max(0, 650 - (Date.now() - t0)))
      setPhase('saved')
      await wait(850)
      afterSave()
    } catch (e) {
      setError((e as Error).message)
      setPhase('idle')
    }
  }
  return (
    <div className="capture onb">
      <div className="glow" aria-hidden="true" />
      <header className="onb-top">
        <button className="icon-btn" aria-label="Back" onClick={onBack}>←</button>
        {step && of ? (
          <>
            <span className="dots" aria-hidden="true">{Array.from({ length: of }, (_, i) => <span key={i} className={i + 1 === step ? 'on' : ''} />)}</span>
            <span className="ov">Step {step} of {of}</span>
          </>
        ) : <span />}
      </header>
      <div className="capture-body onb-body">
        <div className="onb-head">
          <h1 className="lead">{title}</h1>
          {sub && <p className="muted">{sub}</p>}
        </div>
        {children}
        {error && <p className="error small" role="alert">{error}</p>}
      </div>
      <footer className="capture-foot">
        <button className="primary tall" disabled={disabled || phase !== 'idle'} aria-busy={phase !== 'idle'} onClick={press}>
          {phase === 'saving' ? <span className="btn-busy"><Spinner />Saving</span> : phase === 'saved' ? <span className="btn-busy"><SavedMark size={18} />Saved</span> : button}
        </button>
      </footer>
    </div>
  )
}

export type Rhythm = Pick<Profile, 'name' | 'work_days' | 'work_start' | 'work_end' | 'checkin'>

const CHECKINS: [string | null, string][] = [['20:00', '8 PM'], ['21:00', '9 PM'], ['22:00', '10 PM'], [null, 'Off']]

export function RhythmFields({ value, onChange }: { value: Rhythm; onChange: (v: Rhythm) => void }) {
  const set = (p: Partial<Rhythm>) => onChange({ ...value, ...p })
  const toggleDay = (d: number) => {
    const s = String(d)
    set({ work_days: value.work_days.includes(s) ? value.work_days.replace(s, '') : [...value.work_days, s].sort().join('') })
  }
  return (
    <>
      <label className="field">
        <span className="ov">What should I call you?</span>
        <input value={value.name ?? ''} onChange={(e) => set({ name: e.target.value })} autoComplete="given-name" />
      </label>
      <div className="field">
        <span className="ov">Work days</span>
        <div className="day-row">
          {WEEK_ORDER.map((d) => {
            const on = value.work_days.includes(String(d))
            return <button key={d} type="button" className={`day${on ? ' on' : ''}`} aria-pressed={on} aria-label={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d]} onClick={() => toggleDay(d)}>{dayLetter(d)}</button>
          })}
        </div>
      </div>
      <div className="sheet-row">
        <label className="field"><span className="ov">Start</span><input type="time" value={value.work_start} onChange={(e) => set({ work_start: e.target.value || '09:00' })} /></label>
        <label className="field"><span className="ov">Finish</span><input type="time" value={value.work_end} onChange={(e) => set({ work_end: e.target.value || '17:00' })} /></label>
      </div>
      <div className="field">
        <span className="ov">Evening check-in</span>
        <div className="choices">
          {CHECKINS.map(([t, label]) => (
            <button key={label} type="button" className={value.checkin === t ? 'pill on' : 'pill'} aria-pressed={value.checkin === t} onClick={() => set({ checkin: t })}>{label}</button>
          ))}
        </div>
        <span className="muted small">One notification asking how the day went.</span>
      </div>
    </>
  )
}

export function CadenceFields({ value, onChange }: { value: Cadence | null; onChange: (c: Cadence) => void }) {
  return (
    <div className="radio-list" role="radiogroup" aria-label="Pay cadence">
      {CADENCES.map((c) => (
        <button key={c.value} type="button" role="radio" aria-checked={value === c.value} className={`radio${value === c.value ? ' on' : ''}`} onClick={() => onChange(c.value)}>
          <span className="radio-dot" aria-hidden="true" />{c.label}
        </button>
      ))}
    </div>
  )
}

const iso = (d: Date) => d.toLocaleDateString('en-CA')

/** Month calendar for weekly / every two weeks: tap one payday. */
function MonthPicker({ value, today, onPick }: { value: string | null; today: string; onPick: (day: string) => void }) {
  const [month, setMonth] = useState(() => { const d = new Date(`${value ?? today}T12:00:00`); return new Date(d.getFullYear(), d.getMonth(), 1, 12) })
  const first = month.getDay()
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1, 12))
  return (
    <div className="cal">
      <div className="cal-head">
        <button type="button" className="icon-btn round-btn" aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
        <span className="cal-title">{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
        <button type="button" className="icon-btn round-btn" aria-label="Next month" onClick={() => shift(1)}>›</button>
      </div>
      <div className="cal-grid">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i} className="cal-dow">{d}</span>)}
        {Array.from({ length: first }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const day = iso(new Date(month.getFullYear(), month.getMonth(), i + 1, 12))
          return (
            <button key={day} type="button" disabled={day < today} aria-pressed={day === value}
              className={`cal-day${day === value ? ' on' : ''}${day === today ? ' today' : ''}`} onClick={() => onPick(day)}>{i + 1}</button>
          )
        })}
      </div>
    </div>
  )
}

/** Days of the month 1-31 for twice a month (pick two) and monthly (pick one). */
function DayOfMonthPicker({ value, pick, onChange }: { value: number[]; pick: number; onChange: (days: number[]) => void }) {
  const tap = (d: number) => {
    if (value.includes(d)) return onChange(value.filter((x) => x !== d))
    onChange([...(value.length >= pick ? value.slice(1) : value), d].sort((a, b) => a - b))
  }
  return (
    <div className="cal-grid">
      {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
        <button key={d} type="button" aria-pressed={value.includes(d)} className={`cal-day${value.includes(d) ? ' on' : ''}`} onClick={() => tap(d)}>{d}</button>
      ))}
    </div>
  )
}

/** The date part of the payday question, with a preview of the paydays that follow. */
export function PayDateFields({ value, onChange }: { value: PaySchedule; onChange: (v: PaySchedule) => void }) {
  const today = iso(new Date())
  const days = (value.days ?? '').split(',').map(Number).filter(Boolean)
  const preview = nextPaydays(value, today, 4)
  const then = CADENCES.find((c) => c.value === value.cadence)?.then
  return (
    <>
      {(value.cadence === 'weekly' || value.cadence === 'biweekly') && (
        <MonthPicker value={value.next} today={today} onPick={(next) => onChange({ ...value, next })} />
      )}
      {value.cadence === 'twice_monthly' && (
        <DayOfMonthPicker value={days} pick={2} onChange={(d) => onChange({ ...value, days: d.join(',') || null })} />
      )}
      {value.cadence === 'monthly' && (
        <DayOfMonthPicker value={days} pick={1} onChange={(d) => onChange({ ...value, days: d.join(',') || null })} />
      )}
      {preview.length > 0 && (
        <div className="card preview">
          <span className="ov">Then {then}{value.cadence === 'twice_monthly' && days.length === 2 ? `, the ${ordinal(days[0])} and ${ordinal(days[1])}` : ''}</span>
          <span className="preview-dates">{preview.map(shortDate).join(' · ')}</span>
        </div>
      )}
    </>
  )
}

/** Is the payday answer complete enough to continue? */
export const payDateReady = (s: PaySchedule) =>
  s.cadence === 'weekly' || s.cadence === 'biweekly' ? !!s.next
  : s.cadence === 'twice_monthly' ? (s.days ?? '').split(',').filter(Boolean).length === 2
  : s.cadence === 'monthly' ? !!s.days
  : true

export const payDateTitle = (c: Cadence | null) =>
  c === 'twice_monthly' ? 'Which two days of the month?' : c === 'monthly' ? 'Which day of the month?' : "When's your next payday?"
