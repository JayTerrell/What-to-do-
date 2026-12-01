import { useState } from 'react'
import { replace } from '../router'
import { CadenceFields, PayDateFields, payDateReady, payDateTitle, RhythmFields, Step, type Rhythm } from './forms'
import type { PaySchedule } from './payday'
import { DEFAULTS, saveProfile } from './profile'

type Screen = 'welcome' | 'rhythm' | 'cadence' | 'paydate'

/**
 * First-run setup, shown once: Welcome -> Your rhythm -> Payday -> first brain dump (the normal mic flow).
 * Every step can be skipped. Calendar access and First season join when those features exist.
 */
export function Onboarding({ userId, googleName }: { userId: string; googleName: string }) {
  const [screen, setScreen] = useState<Screen>('welcome')
  const [rhythm, setRhythm] = useState<Rhythm>({ ...DEFAULTS, name: googleName || null })
  const [pay, setPay] = useState<PaySchedule>({ cadence: null, next: null, days: null })
  const STEPS = 3

  // Onboarding is done once payday is answered; the brain dump is the normal capture flow.
  const finish = async (schedule: PaySchedule) => {
    await saveProfile(userId, {
      pay_cadence: schedule.cadence ?? 'none', pay_next: schedule.next, pay_days: schedule.days,
      onboarded_at: new Date().toISOString(),
    })
    replace('/capture', '?first=1')
  }

  if (screen === 'welcome') {
    return (
      <div className="capture onb welcome">
        <div className="glow strong" aria-hidden="true" />
        <div className="capture-body welcome-body">
          <span className="logo-mark big-mark" aria-hidden="true" />
          <h1 className="title">Say what's on your mind. I'll sort it.</h1>
          <p className="muted">Out of order, half-finished, rambling is fine. I turn it into plans and notes, then bring things back when they matter.</p>
        </div>
        <footer className="capture-foot column">
          <button className="primary tall" onClick={() => setScreen('rhythm')}>Start</button>
          <span className="muted small center">About three minutes. Skip anything you want.</span>
        </footer>
      </div>
    )
  }

  if (screen === 'rhythm') {
    return (
      <Step step={1} of={STEPS} title="Your rhythm" sub="So I know when you're free." onBack={() => setScreen('welcome')} button="Continue"
        onNext={async () => { await saveProfile(userId, { ...rhythm, name: rhythm.name?.trim() || null }); setScreen('cadence') }}>
        <RhythmFields value={rhythm} onChange={setRhythm} />
      </Step>
    )
  }

  if (screen === 'cadence') {
    return (
      <Step step={2} of={STEPS} title="How often do you get paid?" sub="Just the schedule. I never ask for amounts." onBack={() => setScreen('rhythm')} button="Continue"
        onNext={() => (!pay.cadence || pay.cadence === 'none' ? finish({ cadence: 'none', next: null, days: null }) : setScreen('paydate'))}>
        <CadenceFields value={pay.cadence} onChange={(cadence) => setPay({ cadence, next: null, days: cadence === 'twice_monthly' ? '13,29' : null })} />
      </Step>
    )
  }

  return (
    <Step step={2} of={STEPS} title={payDateTitle(pay.cadence)} sub="Tap the date. I'll work out the rest." onBack={() => setScreen('cadence')} button="Continue"
      disabled={!payDateReady(pay)} onNext={() => finish(pay)}>
      <PayDateFields value={pay} onChange={setPay} />
    </Step>
  )
}
