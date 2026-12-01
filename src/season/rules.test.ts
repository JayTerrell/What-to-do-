import { describe, expect, it } from 'vitest'
import { activeSeason, mondayOf, needsSundayPlan, planned, planWeek, recentMisses, seasonName, seasonRange, seasonScores, statusLine, toDate, weekNumber, weekScore, type Goal, type Log, type Season, type Tactic } from './rules'

const season: Season = { id: 's', start: '2026-10-05', ended_at: null, created_at: '2026-10-05T09:00:00Z' } // a Monday
const kitchen: Goal = { id: 'g1', season_id: 's', title: 'Kitchen set up, cooking 3 nights a week', short: 'Kitchen', link_kind: 'project', link_name: 'Set up the kitchen', position: 0 }
const social: Goal = { id: 'g2', season_id: 's', title: 'Out with people once a week', short: 'social', link_kind: 'intention', link_name: 'Get out more', position: 1 }
const cook: Tactic = { id: 't1', goal_id: 'g1', title: 'Cook dinner at home', per_week: 3, start_week: '2026-10-05', end_week: null }
const buy: Tactic = { id: 't2', goal_id: 'g1', title: 'Buy 2 kitchen items', per_week: 2, start_week: '2026-10-05', end_week: null }
const out: Tactic = { id: 't3', goal_id: 'g2', title: 'One night out', per_week: 1, start_week: '2026-10-05', end_week: null }
let n = 0
const log = (t: Tactic, week: string, times = 1): Log[] => Array.from({ length: times }, () => ({ id: String(++n), tactic_id: t.id, week, done_at: `${week}T20:00:00Z` }))

describe('weeks', () => {
  it('weeks start on Monday', () => {
    expect(mondayOf('2026-11-17')).toBe('2026-11-16') // Tue -> Mon
    expect(mondayOf('2026-11-22')).toBe('2026-11-16') // Sun -> Mon
    expect(mondayOf('2026-11-16')).toBe('2026-11-16')
  })
  it('numbers the weeks; 13 is review week', () => {
    expect(weekNumber(season, '2026-10-05')).toBe(1)
    expect(weekNumber(season, '2026-11-17')).toBe(7)
    expect(weekNumber(season, '2026-12-27')).toBe(12)
    expect(weekNumber(season, '2026-12-28')).toBe(13)
  })
  it('names and range', () => {
    expect(seasonName(season)).toBe('Q4')
    expect(seasonName({ start: '2027-01-04' })).toBe('Q1')
    expect(seasonName({ start: '2027-03-29' })).toBe('Q1')
    expect(seasonName({ start: '2027-04-05' })).toBe('Q2')
    expect(seasonRange(season)).toBe('Oct 5 – Dec 27')
  })
  it('active season ignores ended ones', () => {
    expect(activeSeason([{ ...season, ended_at: '2026-12-30T00:00:00Z' }])).toBeNull()
    expect(activeSeason([season])?.id).toBe('s')
  })
})

describe('execution score', () => {
  it('done ÷ planned, extra beyond the plan does not count', () => {
    const w = '2026-11-16'
    expect(weekScore([cook, buy], w, [], [...log(cook, w, 3), ...log(buy, w, 1)])).toBe(0.8)
    expect(weekScore([cook], w, [], log(cook, w, 5))).toBe(1)
    expect(weekScore([cook], w, [], [])).toBe(0)
  })
  it('a weekly plan changes the count from that week on, not before', () => {
    const plans = [{ tactic_id: 't1', week: '2026-11-09', planned: 2 }]
    expect(planned(cook, '2026-11-02', plans)).toBe(3)
    expect(planned(cook, '2026-11-09', plans)).toBe(2)
    expect(planned(cook, '2026-11-16', plans)).toBe(2)
  })
  it('a removed tactic stops counting from its end week', () => {
    const gone = { ...buy, end_week: '2026-11-16' }
    expect(planned(gone, '2026-11-09', [])).toBe(2)
    expect(planned(gone, '2026-11-16', [])).toBe(0)
  })
  it('season scores and season-to-date', () => {
    const logs = [...log(cook, '2026-10-05', 3), ...log(cook, '2026-10-12', 1)]
    const scores = seasonScores(season, [cook], [], logs, '2026-10-14')
    expect(scores.slice(0, 3)).toEqual([1, 1 / 3, null])
    expect(toDate(season, [cook], [], logs, '2026-10-14')).toBeCloseTo(4 / 6)
  })
})

describe('status line', () => {
  it('names what is on track and what is slipping (based on last week)', () => {
    const logs = [...log(cook, '2026-11-09', 3), ...log(buy, '2026-11-09', 2)] // kitchen 100% last week, social 0%
    expect(statusLine(season, [kitchen, social], [cook, buy, out], [], logs, '2026-11-17')).toBe('Week 7 of 12. Kitchen is on track, social is slipping.')
  })
  it('everything on track', () => {
    const logs = [...log(cook, '2026-11-09', 3), ...log(buy, '2026-11-09', 2), ...log(out, '2026-11-09')]
    expect(statusLine(season, [kitchen, social], [cook, buy, out], [], logs, '2026-11-17')).toBe('Week 7 of 12. Everything is on track.')
  })
  it('first week uses pace', () => {
    const fresh: Season = { ...season, start: '2026-11-16' }
    expect(statusLine(fresh, [kitchen], [{ ...cook, start_week: '2026-11-16' }], [], [], '2026-11-17')).toBe('Week 1 of 12. Kitchen is on track.') // Tue, nothing due yet
    expect(statusLine(fresh, [kitchen], [{ ...cook, start_week: '2026-11-16' }], [], [], '2026-11-21')).toBe('Week 1 of 12. Kitchen is slipping.') // Sat, 0 of 3
  })
  it('missed weeks', () => {
    const logs = [...log(out, '2026-10-26')]
    expect(recentMisses(season, [out], [], logs, '2026-11-17')).toEqual({ misses: 2, weeks: 3 })
  })
})

describe('Sunday plan', () => {
  it('on Sunday the plan is for the coming week', () => {
    expect(planWeek('2026-11-22')).toBe('2026-11-23')
    expect(planWeek('2026-11-18')).toBe('2026-11-16')
  })
  it('asks on Sunday until a plan for the coming week exists', () => {
    expect(needsSundayPlan('2026-11-22', [], season)).toBe(true)
    expect(needsSundayPlan('2026-11-22', [{ tactic_id: 't1', week: '2026-11-23', planned: 3 }], season)).toBe(false)
    expect(needsSundayPlan('2026-11-21', [], season)).toBe(false)
    expect(needsSundayPlan('2026-12-27', [], season)).toBe(false) // next week is review week
  })
})
