import { describe, expect, it } from 'vitest'
import { inDays, nextPaydays, ordinal } from './payday'

describe('next paydays', () => {
  it('every two weeks from a past or future anchor', () => {
    const s = { cadence: 'biweekly' as const, next: '2026-11-20', days: null }
    expect(nextPaydays(s, '2026-11-17')).toEqual(['2026-11-20', '2026-12-04', '2026-12-18', '2027-01-01'])
    expect(nextPaydays(s, '2026-12-01', 2)).toEqual(['2026-12-04', '2026-12-18'])
    expect(nextPaydays(s, '2026-12-04', 1)).toEqual(['2026-12-04']) // payday itself counts
  })
  it('weekly', () => {
    expect(nextPaydays({ cadence: 'weekly', next: '2026-12-04', days: null }, '2026-12-05', 2)).toEqual(['2026-12-11', '2026-12-18'])
  })
  it('twice a month on the 13th and 29th, with short months', () => {
    const s = { cadence: 'twice_monthly' as const, next: null, days: '13,29' }
    expect(nextPaydays(s, '2026-12-01')).toEqual(['2026-12-13', '2026-12-29', '2027-01-13', '2027-01-29'])
    expect(nextPaydays(s, '2027-02-14', 2)).toEqual(['2027-02-28', '2027-03-13']) // no Feb 29
  })
  it('monthly on the 31st falls back to the last day', () => {
    expect(nextPaydays({ cadence: 'monthly', next: null, days: '31' }, '2026-11-02', 3)).toEqual(['2026-11-30', '2026-12-31', '2027-01-31'])
  })
  it('no schedule, no paydays', () => {
    expect(nextPaydays({ cadence: 'none', next: null, days: null }, '2026-12-01')).toEqual([])
    expect(nextPaydays({ cadence: null, next: null, days: null }, '2026-12-01')).toEqual([])
  })
})

describe('labels', () => {
  it('counts days', () => {
    expect(inDays('2026-12-01', '2026-12-01')).toBe('today')
    expect(inDays('2026-12-02', '2026-12-01')).toBe('tomorrow')
    expect(inDays('2026-12-04', '2026-12-01')).toBe('in 3 days')
  })
  it('ordinals', () => {
    expect([1, 2, 3, 11, 13, 22, 29].map(ordinal)).toEqual(['1st', '2nd', '3rd', '11th', '13th', '22nd', '29th'])
  })
})
