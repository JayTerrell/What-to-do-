import { describe, expect, it } from 'vitest'
import { isLearning, monthly, monthlyPeriod, noticed, noticedPeriod, periodLabel, safeLine, score, type PEntry } from './rules'

let n = 0
const e = (when: string, mood: number | null, themes: string[] = [], over: Partial<PEntry> = {}): PEntry =>
  ({ id: `e${n++}`, kind: 'journal', created_at: when, mood, themes: JSON.stringify(themes), about_intention: null, ...over })

/** A month of steady history before Nov 30 so the baseline is known (6.25 on the 0-10 scale). */
const history = () => Array.from({ length: 30 }, (_, i) => e(`2026-10-${String(i + 1).padStart(2, '0')}T09:00:00`, i % 2 ? 1 : 0))

describe('periods', () => {
  it('two-week windows, Monday to Sunday, from Nov 2', () => {
    expect(noticedPeriod('2026-11-10')).toBeNull()
    expect(noticedPeriod('2026-11-16')).toEqual({ start: '2026-11-02', end: '2026-11-15' })
    expect(noticedPeriod('2026-12-02')).toEqual({ start: '2026-11-16', end: '2026-11-29' })
    expect(noticedPeriod('2026-12-14')).toEqual({ start: '2026-11-30', end: '2026-12-13' })
  })
  it('last month', () => {
    expect(monthlyPeriod('2026-12-02')).toEqual({ start: '2026-11-01', end: '2026-11-30', name: 'November' })
    expect(monthlyPeriod('2027-01-01')).toEqual({ start: '2026-12-01', end: '2026-12-31', name: 'December' })
    expect(periodLabel('2026-11-16', '2026-11-29')).toBe('Nov 16 to 29')
    expect(periodLabel('2026-11-30', '2026-12-13')).toBe('Nov 30 to Dec 13')
  })
  it('mood on a 0 to 10 scale', () => {
    expect([score(-2), score(0), score(2)]).toEqual([0, 5, 10])
  })
})

describe('baseline first', () => {
  it('learning until a month and 20 scored entries', () => {
    expect(isLearning([e('2026-11-20T09:00:00', 0)], '2026-11-30')).toBe(true)
    expect(isLearning(history(), '2026-11-30')).toBe(false)
  })
})

describe('What I noticed', () => {
  const start = '2026-11-30', end = '2026-12-13'
  it('work stress: count, weekdays, last two weeks, evidence', () => {
    const prev = [e('2026-11-17T09:00:00', 0, ['work']), e('2026-11-18T09:00:00', 0), e('2026-11-19T09:00:00', 0, ['work']), e('2026-11-24T09:00:00', 0, ['work']), e('2026-11-25T09:00:00', 1)]
    const now = [
      e('2026-11-30T09:00:00', -1, ['work']), e('2026-12-01T09:00:00', -1, ['work']), e('2026-12-07T09:00:00', -1, ['work']),
      e('2026-12-08T09:00:00', -1, ['work']), e('2026-12-03T09:00:00', 1, ['work']), e('2026-12-04T09:00:00', 1, ['work']),
      e('2026-12-05T09:00:00', 1), e('2026-12-06T09:00:00', 1), e('2026-12-10T09:00:00', 1),
    ]
    const r = noticed([...history(), ...prev, ...now], start, end)
    expect(r.learning).toBe(false)
    const work = r.facts.find((f) => f.id === 'theme:work')!
    expect(work).toMatchObject({ title: 'Work', tag: 'Up from 3', draft: 'Mentioned in 6 of 9 entries, mostly Monday and Tuesday. Last two weeks: 3 of 5.' })
    expect(work.evidence).toHaveLength(6)
    expect(r.mood.usual).toBe(6.1) // October (6.25) plus the 5 entries before the window
    expect(r.mood.points).toHaveLength(9)
  })
  it('thoughts from afternoons', () => {
    const now = ['2026-12-01T14:00:00', '2026-12-02T15:00:00', '2026-12-03T16:00:00', '2026-12-04T10:00:00'].map((t) => e(t, 0, ['meetings running over'], { kind: 'thought' }))
    const f = noticed(now, start, end).facts[0]
    expect(f).toMatchObject({ title: 'Meetings running over', tag: '4 thoughts', draft: 'Came up in 4 thoughts. 3 of them are from afternoons.' })
  })
  it('late nights scored lower', () => {
    const now = [e('2026-12-01T23:30:00', -1), e('2026-12-02T23:10:00', -1), e('2026-12-03T00:30:00', 0), e('2026-12-04T09:00:00', 1), e('2026-12-05T10:00:00', 1), e('2026-12-06T11:00:00', 2)]
    const f = noticed(now, start, end).facts.find((x) => x.id === 'late')!
    expect(f.draft).toBe('Entries after 11 PM were scored lower on average (3.3 vs 8.3).')
    expect(f.evidence).toHaveLength(3)
  })
  it('lowest day needs two entries on at least two weekdays; nothing claimed without them', () => {
    const r = noticed([e('2026-12-01T09:00:00', 0, ['work'])], start, end)
    expect(r.mood.lowestDay).toBeNull()
    expect(r.facts).toEqual([])
    expect(r.learning).toBe(true)
    expect(r.mood.usual).toBeNull()
  })
})

describe('Monthly update', () => {
  it('mood days, topics, resolved, intentions, words', () => {
    const nov = [
      e('2026-11-03T09:00:00', -2, ['portfolio']), e('2026-11-04T09:00:00', -1, ['portfolio', 'work']), e('2026-11-05T09:00:00', -2, ['portfolio']),
      e('2026-11-24T09:00:00', 1, ['portfolio']), e('2026-11-10T09:00:00', 1, ['work']), e('2026-11-12T09:00:00', 0, ['work'], { about_intention: 'Get out more' }),
    ]
    const oct = [e('2026-10-15T09:00:00', 0, [], { about_intention: 'Get out more' }), e('2026-10-16T09:00:00', 0, [], { about_intention: 'Get out more' })]
    const words = [
      { id: 'w1', created_at: '2026-11-02T09:00:00', done_at: '2026-11-05T09:00:00', word_status: 'used' },
      { id: 'w2', created_at: '2026-11-03T09:00:00', done_at: null, word_status: 'queue' },
      { id: 'w3', created_at: '2026-10-03T09:00:00', done_at: null, word_status: 'learning' },
    ]
    const r = monthly([...oct, ...nov], words, ['Get out more', 'Cook at home'], '2026-11-01', '2026-11-30', 'November')
    expect(r.learning).toBe(true)
    expect(r.moodFact?.draft).toBe('Below neutral on 3 of 30 days, all between Nov 3 and Nov 5.')
    expect(r.topics.map((t) => [t.name, t.pct])).toEqual([['Portfolio', 57], ['Work', 43]])
    expect(r.resolved?.draft).toBe('Portfolio came up as stressful 3 times in the first half of the month. By Nov 24 you wrote about it more calmly.')
    expect(r.resolved?.evidence).toHaveLength(4)
    expect(r.intentions.map((f) => f.draft)).toEqual(['Get out more: came up once in November, down from 2.'])
    expect(r.words).toEqual({ added: ['w1', 'w2'], used: ['w1'] })
  })
})

describe('AI wording guard', () => {
  const draft = 'Mentioned in 6 of 9 entries, mostly Monday and Tuesday. Last two weeks: 3 of 10.'
  it('keeps a reworded sentence that keeps every number', () => {
    expect(safeLine(draft, 'Work stress showed up in 6 of your 9 entries, mostly early in the week (Monday and Tuesday), up from 3 of 10.')).toContain('6 of your 9')
  })
  it('falls back when a number is lost, or it gives advice', () => {
    expect(safeLine(draft, 'Work stress came up a lot, mostly early in the week.')).toBe(draft)
    expect(safeLine(draft, 'Mentioned in 6 of 9 entries (3 of 10 before). You should try to rest on Mondays.')).toBe(draft)
    expect(safeLine(draft, '')).toBe(draft)
  })
})
