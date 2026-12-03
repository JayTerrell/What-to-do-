import { useState } from 'react'
import { db } from '../db'
import { back, navigate, param } from '../router'
import { signOut } from '../supabase'
import { CadenceFields, PayDateFields, payDateReady, payDateTitle, RhythmFields, Step, type Rhythm } from './forms'
import { CADENCES, nextPaydays, shortDate, type PaySchedule } from './payday'
import { saveProfile, timeLabel, useProfile, workDaysLabel, DEFAULTS, type Profile } from './profile'
import { disableReminders, enableReminders, pushSupported } from './reminders'
import { labelWaiting } from '../vault/data'
import { importNotion, readImport } from '../vault/importNotion'

const Row = ({ label, value, onClick }: { label: string; value: string; onClick: () => void }) => (
  <button className="set-row" onClick={onClick}><span>{label}</span><span className="set-value">{value} <span aria-hidden="true">›</span></span></button>
)

/** Settings, opened from You: payday, your rhythm, sign out. More sections arrive with their features. */
export function Settings({ userId }: { userId: string }) {
  const profile = useProfile()
  const edit = param('edit')
  if (profile === undefined) return <div className="capture" />
  const p: Profile = profile ?? { id: userId, ...DEFAULTS }

  if (edit === 'rhythm') return <EditRhythm userId={userId} profile={p} />
  if (edit === 'payday') return <EditPayday userId={userId} profile={p} />
  if (edit === 'shuffle') return <EditShuffle userId={userId} profile={p} />
  if (edit === 'reminders') return <EditReminders userId={userId} profile={p} />

  const today = new Date().toLocaleDateString('en-CA')
  const next = nextPaydays({ cadence: p.pay_cadence, next: p.pay_next, days: p.pay_days }, today, 1)[0]
  const open = (what: string) => navigate('/settings', `?edit=${what}`)

  return (
    <div className="capture">
      <div className="glow" aria-hidden="true" />
      <header className="onb-top">
        <button className="icon-btn" aria-label="Back" onClick={() => back('/you')}>‹</button>
        <h1 className="title settings-title">Settings</h1>
        <span />
      </header>
      <div className="capture-body settings">
        <section className="section">
          <h2 className="ov">Payday</h2>
          <div className="card set-group">
            <Row label="How often" value={CADENCES.find((c) => c.value === p.pay_cadence)?.label.replace("I'm not paid on a schedule", 'No schedule') ?? 'Not set'} onClick={() => open('payday')} />
            {next && <Row label="Next payday" value={shortDate(next)} onClick={() => open('payday')} />}
          </div>
        </section>
        <section className="section">
          <h2 className="ov">Your rhythm</h2>
          <div className="card set-group">
            <Row label="Work days" value={workDaysLabel(p.work_days)} onClick={() => open('rhythm')} />
            <Row label="Work hours" value={`${timeLabel(p.work_start)} to ${timeLabel(p.work_end)}`} onClick={() => open('rhythm')} />
            <Row label="Evening check-in" value={p.checkin ? timeLabel(p.checkin) : 'Off'} onClick={() => open('rhythm')} />
          </div>
        </section>
        <section className="section">
          <h2 className="ov">Reminders</h2>
          <div className="card set-group">
            <Row label="Reminders" value={p.reminders_on ? `On · ${timeLabel(p.morning_time || '08:00')}` : 'Off'} onClick={() => open('reminders')} />
          </div>
        </section>
        <section className="section">
          <h2 className="ov">Mind</h2>
          <div className="card set-group">
            <Row label="Vault shuffle" value={shuffleLabel(p.shuffle_midweek)} onClick={() => open('shuffle')} />
            <ImportNotion userId={userId} />
          </div>
        </section>
        <section className="section">
          <div className="card set-group">
            <Row label="Sign out" value="" onClick={async () => { await db.disconnectAndClear(); await signOut() }} />
          </div>
        </section>
      </div>
    </div>
  )
}

function EditRhythm({ userId, profile }: { userId: string; profile: Profile }) {
  const [rhythm, setRhythm] = useState<Rhythm>(profile)
  return (
    <Step title="Your rhythm" sub="So I know when you're free." onBack={() => back('/settings')} button="Save"
      onNext={() => saveProfile(userId, { name: rhythm.name?.trim() || null, work_days: rhythm.work_days, work_start: rhythm.work_start, work_end: rhythm.work_end, checkin: rhythm.checkin })}
      afterSave={() => back('/settings')}>
      <RhythmFields value={rhythm} onChange={setRhythm} />
    </Step>
  )
}

function EditPayday({ userId, profile }: { userId: string; profile: Profile }) {
  const [pay, setPay] = useState<PaySchedule>({ cadence: profile.pay_cadence, next: profile.pay_next, days: profile.pay_days })
  const [stage, setStage] = useState<'cadence' | 'date'>('cadence')
  const save = (s: PaySchedule) => saveProfile(userId, { pay_cadence: s.cadence ?? 'none', pay_next: s.next, pay_days: s.days })
  const done = () => back('/settings')
  const none = !pay.cadence || pay.cadence === 'none'
  if (stage === 'cadence') {
    return (
      <Step title="How often do you get paid?" sub="Just the schedule. I never ask for amounts." onBack={() => back('/settings')} button={none ? 'Save' : 'Continue'}
        onNext={() => (none ? save({ cadence: 'none', next: null, days: null }) : setStage('date'))} afterSave={none ? done : undefined}>
        <CadenceFields value={pay.cadence} onChange={(cadence) => setPay({
          cadence,
          next: cadence === pay.cadence ? pay.next : null,
          days: cadence === pay.cadence ? pay.days : cadence === 'twice_monthly' ? '13,29' : null,
        })} />
      </Step>
    )
  }
  return (
    <Step title={payDateTitle(pay.cadence)} sub="Tap the date. I'll work out the rest." onBack={() => setStage('cadence')} button="Save"
      disabled={!payDateReady(pay)} onNext={() => save(pay)} afterSave={done}>
      <PayDateFields value={pay} onChange={setPay} />
    </Step>
  )
}

/** Reminders: one switch for all of them, and the morning summary time. Save asks for permission when turning them on. */
function EditReminders({ userId, profile }: { userId: string; profile: Profile }) {
  const [on, setOn] = useState(!!profile.reminders_on)
  const [time, setTime] = useState(profile.morning_time || '08:00')
  const supported = pushSupported()
  return (
    <Step title="Reminders" onBack={() => back('/settings')} button="Save" disabled={!supported && !profile.reminders_on}
      onNext={async () => {
        if (on !== !!profile.reminders_on) await (on ? enableReminders(userId) : disableReminders(userId))
        if (on && time !== profile.morning_time) await saveProfile(userId, { morning_time: time })
      }}
      afterSave={() => back('/settings')}>
      <div className="card set-group">
        <button className="set-row" role="switch" aria-checked={on} disabled={!supported} onClick={() => setOn(!on)}>
          <span>Reminders</span><span className={`switch${on ? ' on' : ''}`} aria-hidden="true"><i /></span>
        </button>
        {on && (
          <label className="set-row">
            <span>Morning summary</span>
            <input className="set-time" type="time" value={time} onChange={(e) => e.target.value && setTime(e.target.value)} />
          </label>
        )}
      </div>
      {!supported && <p className="muted small">This browser can't show reminders. On iPhone, add Life OS to the Home Screen first.</p>}
    </Step>
  )
}

const MIDWEEK = [{ value: '2', label: 'Sat + Tue' }, { value: '3', label: 'Sat + Wed' }, { value: '4', label: 'Sat + Thu' }, { value: 'off', label: 'Off' }]
const shuffleLabel = (v: string | null) => MIDWEEK.find((m) => m.value === (v || '3'))?.label ?? 'Sat + Wed'

function EditShuffle({ userId, profile }: { userId: string; profile: Profile }) {
  const [value, setValue] = useState(profile.shuffle_midweek || '3')
  return (
    <Step title="Vault shuffle" sub="A few things from your Vault, with the evening check-in." onBack={() => back('/settings')} button="Save"
      onNext={() => saveProfile(userId, { shuffle_midweek: value })} afterSave={() => back('/settings')}>
      <div className="radio-list" role="radiogroup" aria-label="Vault shuffle">
        {MIDWEEK.map((m) => (
          <button key={m.value} type="button" role="radio" aria-checked={value === m.value} className={`radio${value === m.value ? ' on' : ''}`} onClick={() => setValue(m.value)}>
            <span className="radio-dot" aria-hidden="true" />{m.label}
          </button>
        ))}
      </div>
    </Step>
  )
}

/** One-time import of the Notion Vault from the file made for it. Safe to repeat: nothing is added twice. */
function ImportNotion({ userId }: { userId: string }) {
  const [status, setStatus] = useState('')
  const pick = async (file: File | undefined) => {
    if (!file) return
    setStatus('Adding')
    try {
      const n = await importNotion(userId, readImport(await file.text()))
      setStatus(`${n} added`)
      labelWaiting().catch(() => {})
    } catch (e) {
      setStatus((e as Error).message)
    }
  }
  return (
    <label className="set-row">
      <span>Import from Notion</span>
      <span className="set-value">{status} <span aria-hidden="true">›</span></span>
      <input type="file" accept="application/json,.json" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
    </label>
  )
}
