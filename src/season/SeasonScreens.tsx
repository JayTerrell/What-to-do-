import { useEffect, useState } from 'react'
import { back, param, replace } from '../router'
import { confirmDelete } from '../shell/confirm'
import { addDays } from '../today/rules'
import { useNow } from '../today/useNow'
import { blankGoal, deleteSeason, logTactic, proposeGoals, savePlan, startSeason, unlogTactic, useSeason, type DraftGoal, type PlanRow, type SeasonData } from './data'
import {
  dayOf, done, lastDay, mondayOf, pct, planned, planWeek, recentMisses, reviewDay, seasonName, seasonRange, seasonScores,
  statusLine, TARGET, toDate, weekNumber, weekScore, WEEKS, type Tactic,
} from './rules'

const fmt = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '')
const fmtShort = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** /season: the season, or ?start=1 to start one, or ?plan=1 for the weekly plan. */
export function SeasonRoute({ userId }: { userId: string }) {
  const data = useSeason()
  if (param('start') === '1' || !data.season) return <StartSeason userId={userId} />
  if (param('plan') === '1') return <PlanWeek userId={userId} data={data} />
  return <SeasonView userId={userId} data={data} />
}

/** One tactic: tap to log one this week (when the week's count is met, tap again to undo the last). */
export function TacticRow({ t, userId, plans, logs, day, sub }: { t: Tactic; userId: string; plans: SeasonData['plans']; logs: SeasonData['logs']; day: string; sub?: string }) {
  const w = mondayOf(day)
  const p = planned(t, w, plans)
  const d = done(t, w, logs)
  const full = d >= p
  return (
    <button className={`lrow tactic${full ? ' full' : ''}`} onClick={() => (full ? unlogTactic(t.id, day) : logTactic(userId, t.id, day))}
      aria-label={`${t.title}: ${d} of ${p} this week. ${full ? 'Tap to undo the last one' : 'Tap to log one'}`}>
      <span className={`check sq${d > 0 ? ' on' : ''}`} aria-hidden="true" />
      <span className="lrow-text"><span className="lrow-title">{t.title}</span>{sub && <span className="dest">{sub}</span>}</span>
      <span className="tcount">{d} / {p}</span>
    </button>
  )
}

function SeasonView({ userId, data }: { userId: string; data: SeasonData }) {
  const now = useNow()
  const today = dayOf(now)
  const { season, goals, tactics, plans, logs } = data
  if (!season) return null
  const n = weekNumber(season, today)
  const scores = seasonScores(season, tactics, plans, logs, today)
  const w = mondayOf(today)
  const thisWeekPlanned = tactics.reduce((a, t) => a + planned(t, w, plans), 0)
  const thisWeekDone = tactics.reduce((a, t) => a + Math.min(done(t, w, logs), planned(t, w, plans)), 0)

  const remove = async () => {
    if (await confirmDelete(`Delete this season and its ${goals.length} goal${goals.length === 1 ? '' : 's'}? Logged tactics go too.`)) {
      await deleteSeason(season.id)
      back('/life')
    }
  }

  return (
    <div className="capture">
      <div className="glow" aria-hidden="true" />
      <header className="capture-top"><button className="back-link" onClick={() => back('/life')}>← Life</button></header>
      <div className="capture-body detail season">
        <div className="onb-head">
          <span className="ov" style={{ color: 'var(--sky)' }}>{seasonName(season)} season · {seasonRange(season)}</span>
          <h1 className="lead">{statusLine(season, goals, tactics, plans, logs, today)}</h1>
        </div>

        <div className="card exec">
          <div className="row-head"><span className="ov">Weekly execution</span><span className="muted small">target 85%</span></div>
          <div className="bars-chart" role="img" aria-label={`Weekly execution: ${scores.map((s, i) => (s === null ? '' : `week ${i + 1} ${pct(s)}`)).filter(Boolean).join(', ')}`}>
            <span className="target-line" style={{ bottom: `${TARGET * 100}%` }} />
            {scores.map((s, i) => (
              <span key={i} className="wk">
                <span className={`wbar${s !== null && s >= TARGET ? ' hit' : ''}${i + 1 === n ? ' now' : ''}`} style={{ height: s === null ? '3px' : `${Math.max(s * 100, 3)}%` }} />
              </span>
            ))}
          </div>
          <div className="wk-labels">{scores.map((_, i) => <span key={i}>{i + 1}</span>)}</div>
          {n <= WEEKS && <span className="muted small">This week: {thisWeekDone} of {thisWeekPlanned} tactics done.</span>}
        </div>

        {goals.map((g) => {
          const ts = tactics.filter((t) => t.goal_id === g.id && planned(t, w, plans) > 0)
          const all = tactics.filter((t) => t.goal_id === g.id)
          const m = recentMisses(season, all, plans, logs, today)
          return (
            <div key={g.id} className="card goal">
              <div className="goal-head">
                <span className="goal-title">{g.title}</span>
                <span className="goal-pct">{pct(toDate(season, all, plans, logs, today))}</span>
              </div>
              {m.misses >= 2 && <span className="muted small">Missed {m.misses} of the last {m.weeks} weeks</span>}
              {ts.map((t) => <TacticRow key={t.id} t={t} userId={userId} plans={plans} logs={logs} day={today} />)}
            </div>
          )
        })}

        <button className="ghost" onClick={() => replace('/season', '?plan=1')}>Plan this week</button>

        <div className="card review-card">
          <span className="goal-title">Week 13 review · {fmtShort(reviewDay(season))}</span>
          <span className="muted small">Carry it, change it, or let it go. Then pick the next season's 1 to 3 goals.</span>
        </div>

        <button className="ghost delete-group" onClick={remove}>Delete season</button>
      </div>
    </div>
  )
}

/** Start a season: Gemma proposes goals from Life; pick 1 to 3, edit anything. */
function StartSeason({ userId }: { userId: string }) {
  const today = dayOf(useNow())
  const [drafts, setDrafts] = useState<DraftGoal[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!navigator.onLine) { setDrafts([blankGoal()]); return }
    proposeGoals()
      .then((g) => setDrafts(g.length ? g : [blankGoal()]))
      .catch((e) => { setError((e as Error).message); setDrafts([blankGoal()]) })
  }, [])

  const picked = (drafts ?? []).filter((d) => d.picked && d.title.trim())
  const set = (k: string, patch: Partial<DraftGoal>) => setDrafts((ds) => ds!.map((d) => (d.key === k ? { ...d, ...patch } : d)))
  const toggle = (k: string) => setDrafts((ds) => {
    const d = ds!.find((x) => x.key === k)!
    if (!d.picked && ds!.filter((x) => x.picked).length >= 3) return ds
    return ds!.map((x) => (x.key === k ? { ...x, picked: !x.picked } : x))
  })
  const start = mondayOf(today)
  const season = { start }

  return (
    <div className="capture onb">
      <div className="glow" aria-hidden="true" />
      <header className="onb-top"><button className="icon-btn" aria-label="Back" onClick={() => back('/life')}>←</button><span /></header>
      <div className="capture-body onb-body">
        <div className="onb-head">
          <h1 className="lead">Your next 12 weeks.</h1>
          <p className="muted">Pick one to three. Everything else waits, quietly.</p>
        </div>
        {!drafts && <p className="ov">Reading your projects and intentions</p>}
        {error && <p className="error small">{error}</p>}
        {drafts?.map((d) => (
          <div key={d.key} className={`card draft${d.picked ? ' on' : ''}`}>
            <div className="draft-head">
              <button className={`check sq${d.picked ? ' on' : ''}`} aria-pressed={d.picked} aria-label={d.picked ? 'Unpick this goal' : 'Pick this goal'} onClick={() => toggle(d.key)} />
              <textarea className="draft-title" rows={2} value={d.title} placeholder="A goal with a finish line" onChange={(e) => set(d.key, { title: e.target.value })} aria-label="Goal" />
            </div>
            {d.picked && (
              <div className="draft-tactics">
                <span className="ov">Weekly</span>
                {d.tactics.map((t) => (
                  <div key={t.key} className="draft-tactic">
                    <input value={t.title} placeholder="Something to do each week" aria-label="Weekly tactic"
                      onChange={(e) => set(d.key, { tactics: d.tactics.map((x) => (x.key === t.key ? { ...x, title: e.target.value } : x)) })} />
                    <Stepper value={t.per_week} onChange={(v) => set(d.key, { tactics: d.tactics.map((x) => (x.key === t.key ? { ...x, per_week: v } : x)) })} />
                  </div>
                ))}
                <button className="link-btn" onClick={() => set(d.key, { tactics: [...d.tactics, { key: crypto.randomUUID(), title: '', per_week: 1 }] })}>Add a weekly tactic</button>
              </div>
            )}
          </div>
        ))}
        {drafts && drafts.filter((d) => d.picked).length < 3 && (
          <button className="link-btn" onClick={() => setDrafts([...drafts, blankGoal()])}>Add your own goal</button>
        )}
        {drafts && (
          <div className="card dates">
            <span className="goal-title">Starts {fmt(start)}</span>
            <span className="muted small">Ends {fmtShort(lastDay(season))}. Review week is {fmtShort(reviewDay(season))}.</span>
          </div>
        )}
      </div>
      <footer className="capture-foot">
        <button className="primary tall" disabled={!picked.length || busy}
          onClick={async () => { setBusy(true); await startSeason(userId, drafts!, today); replace('/season') }}>Start my season</button>
      </footer>
    </div>
  )
}

function Stepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <span className="stepper">
      <button type="button" aria-label="One fewer" disabled={value <= 0} onClick={() => onChange(value - 1)}>−</button>
      <span aria-live="polite">{value}×</span>
      <button type="button" aria-label="One more" disabled={value >= 7} onClick={() => onChange(value + 1)}>+</button>
    </span>
  )
}

/** The weekly plan (Sunday plan): last week's score, then this week's tactics and counts. */
function PlanWeek({ userId, data }: { userId: string; data: SeasonData }) {
  const today = dayOf(useNow())
  const { season, goals, tactics, plans, logs } = data
  const week = planWeek(today)
  const [rows, setRows] = useState<(PlanRow & { key: string })[] | null>(null)
  // Fill the plan once the season's tactics have loaded from the device.
  useEffect(() => {
    if (rows || !tactics.length) return
    setRows(tactics.filter((t) => planned(t, week, plans) > 0 || (t.start_week <= week && !t.end_week))
      .map((t) => ({ key: t.id, tacticId: t.id, goalId: t.goal_id, title: t.title, planned: planned(t, week, plans) })))
  }, [rows, tactics, plans, week])
  if (!season || !rows) return <div className="capture" />
  const prev = addDays(week, -7)
  const last = weekNumber(season, prev) >= 1 ? weekScore(tactics, prev, plans, logs) : null
  const which = prev === mondayOf(today) ? 'This week' : 'Last week' // on Sunday, the week ending today
  const set = (k: string, patch: Partial<PlanRow>) => setRows((rs) => rs!.map((r) => (r.key === k ? { ...r, ...patch } : r)))

  return (
    <div className="capture onb">
      <div className="glow" aria-hidden="true" />
      <header className="onb-top"><button className="icon-btn" aria-label="Back" onClick={() => replace('/season')}>←</button><span className="ov">Week of {fmtShort(week)}</span></header>
      <div className="capture-body onb-body">
        <div className="onb-head">
          <h1 className="lead">{last === null ? 'Plan this week.' : `${which}: ${pct(last)}.`}</h1>
          {last !== null && <p className="muted">{last >= TARGET ? 'On target.' : 'Below the 85% target.'} Pick {which === 'This week' ? "next week's" : "this week's"} tactics.</p>}
        </div>
        {goals.map((g) => (
          <div key={g.id} className="card draft on">
            <span className="goal-title">{g.title}</span>
            <div className="draft-tactics">
              {rows.filter((r) => r.goalId === g.id && !r.remove).map((r) => (
                <div key={r.key} className="draft-tactic">
                  <input value={r.title} aria-label="Weekly tactic" placeholder="Something to do each week" onChange={(e) => set(r.key, { title: e.target.value })} />
                  <Stepper value={r.planned} onChange={(v) => set(r.key, { planned: v })} />
                  <button className="x" aria-label={`Remove ${r.title}`} onClick={() => set(r.key, { remove: true })}>×</button>
                </div>
              ))}
              <button className="link-btn" onClick={() => setRows([...rows, { key: crypto.randomUUID(), tacticId: null, goalId: g.id, title: '', planned: 1 }])}>Add a weekly tactic</button>
            </div>
          </div>
        ))}
      </div>
      <footer className="capture-foot">
        <button className="primary tall" onClick={async () => { await savePlan(userId, week, rows); replace('/season') }}>Save this week</button>
      </footer>
    </div>
  )
}
