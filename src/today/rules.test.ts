import { describe, expect, it } from 'vitest'
import { countdown, onToday, rank, split, summary, timeline, type TodayItem } from './rules'

// Tuesday Dec 1, 2026, 10:00 local
const now = new Date('2026-12-01T10:00:00')
let n = 0
const item = (p: Partial<TodayItem>): TodayItem => ({
  id: String(++n), title: `item ${n}`, parent: null, due: null, time: null, done: 0, done_at: null,
  created_at: `2026-11-0${(n % 9) + 1}T00:00:00Z`, ...p,
})

describe('what shows on Today', () => {
  it('shows open actions due within 7 days, including ones from earlier days', () => {
    expect(onToday(item({ due: '2026-12-01' }), now)).toBe(true)
    expect(onToday(item({ due: '2026-12-08' }), now)).toBe(true)
    expect(onToday(item({ due: '2026-12-09' }), now)).toBe(false)
    expect(onToday(item({ due: '2026-11-20' }), now)).toBe(true) // rolled forward
  })
  it('keeps "whenever" actions in Life only', () => {
    expect(onToday(item({ due: null }), now)).toBe(false)
  })
  it('keeps items checked off today, crossed out, until tomorrow', () => {
    expect(onToday(item({ due: '2026-12-01', done: 1, done_at: '2026-12-01T09:00:00' }), now)).toBe(true)
    expect(onToday(item({ due: '2026-11-30', done: 1, done_at: '2026-11-30T09:00:00' }), now)).toBe(false)
  })
  it('something checked off elsewhere (no day, never on Today) does not appear on Today', () => {
    expect(onToday(item({ kind: 'project_item', due: null, done: 1, done_at: '2026-12-01T09:00:00' }), now)).toBe(false)
  })
})

describe('ranking and Focus', () => {
  it('puts the nearest deadline first, and timed before end-of-day on the same day', () => {
    const later = item({ title: 'Fri', due: '2026-12-04' })
    const eod = item({ title: 'today eod', due: '2026-12-01' })
    const noon = item({ title: 'today noon', due: '2026-12-01', time: '12:15' })
    expect(rank([later, eod, noon], now).map((e) => e.title)).toEqual(['today noon', 'today eod', 'Fri'])
  })
  it('Focus is the top 3; the rest is the week; a checked-off item keeps its place', () => {
    const items = [
      item({ title: 'a', due: '2026-12-01', time: '09:00', done: 1, done_at: '2026-12-01T09:30:00' }),
      item({ title: 'b', due: '2026-12-01' }),
      item({ title: 'c', due: '2026-12-02' }),
      item({ title: 'd', due: '2026-12-03' }),
      item({ title: 'e', due: null }),
    ]
    const { focus, week } = split(items, now)
    expect(focus.map((e) => e.title)).toEqual(['a', 'b', 'c'])
    expect(week.map((e) => e.title)).toEqual(['d'])
  })
  it('Later today lists today\'s timed items in clock order', () => {
    const items = [item({ title: 'six', due: '2026-12-01', time: '18:30' }), item({ title: 'noon', due: '2026-12-01', time: '12:15' }), item({ title: 'fri', due: '2026-12-04', time: '09:00' })]
    expect(timeline(items, now).map((e) => e.title)).toEqual(['noon', 'six'])
  })
})

describe('countdowns get stronger as the deadline nears', () => {
  it('quiet day label beyond 48 hours', () => {
    expect(countdown(item({ due: '2026-12-04' }), now)).toEqual({ text: 'Fri', tone: 'quiet' })
    expect(countdown(item({ due: '2026-12-08' }), now)).toEqual({ text: 'Dec 8', tone: 'quiet' })
  })
  it('live countdown within 48 hours', () => {
    expect(countdown(item({ due: '2026-12-02', time: '12:00' }), now)).toEqual({ text: '1d 2h', tone: 'live' })
    expect(countdown(item({ due: '2026-12-01', time: '16:30' }), now)).toEqual({ text: '6h 30m', tone: 'live' })
  })
  it('final hours highlighted', () => {
    expect(countdown(item({ due: '2026-12-01', time: '12:15' }), now)).toEqual({ text: '2h 15m', tone: 'final' })
    expect(countdown(item({ due: '2026-12-01', time: '10:20' }), now)).toEqual({ text: '20m', tone: 'final' })
  })
  it('never says overdue, and shows nothing for done or undated items', () => {
    expect(countdown(item({ due: '2026-11-28' }), now)?.tone).not.toBe('quiet')
    expect(countdown(item({ due: '2026-12-01', time: '08:00' }), now)).toEqual({ text: 'Today', tone: 'final' })
    expect(countdown(item({ due: '2026-12-01', done: 1, done_at: '2026-12-01T09:00:00' }), now)).toBeNull()
    expect(countdown(item({ due: null }), now)).toBeNull()
  })
})

describe('rolling forward', () => {
  it('a missed timed item comes back as a plain today item, not at its old time', () => {
    const missed = item({ title: 'Call NTTA', due: '2026-11-30', time: '12:15' })
    expect(countdown(missed, now)).toEqual({ text: '13h 59m', tone: 'live' }) // due by end of today
    expect(timeline([missed], now)).toEqual([])
    expect(summary([missed], now)).toBe('One thing today. Nearest: Call NTTA, due today.')
  })
})

describe('project tasks on Today', () => {
  it('a project task put on a day shows on Today, and goes back to its project after 3 days undone', () => {
    expect(onToday(item({ kind: 'project_item', due: '2026-12-01' }), now)).toBe(true)
    expect(onToday(item({ kind: 'project_item', due: '2026-11-29' }), now)).toBe(true) // carried 2 days
    expect(onToday(item({ kind: 'project_item', due: '2026-11-28' }), now)).toBe(false) // 3 days: back to Life
    expect(onToday(item({ kind: 'action', due: '2026-11-20' }), now)).toBe(true) // actions just roll forward
  })
})

describe('summary line', () => {
  it('counts today and names the next timed thing', () => {
    const items = [item({ title: 'Call NTTA', due: '2026-12-01', time: '12:15' }), item({ title: 'Pay light bill', due: '2026-12-01' })]
    expect(summary(items, now)).toBe('2 things today. Next: Call NTTA at 12:15 PM.')
  })
  it('names the nearest deadline when nothing is timed', () => {
    expect(summary([item({ title: 'Renew registration', due: '2026-12-03' })], now)).toBe('Nothing due today. Nearest: Renew registration, due Thu.')
  })
  it('says when everything is done, and nothing when Today is empty', () => {
    expect(summary([item({ due: '2026-12-01', done: 1, done_at: '2026-12-01T09:00:00' })], now)).toBe('All done for today.')
    expect(summary([], now)).toBeNull()
  })
})
