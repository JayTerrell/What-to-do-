import { describe, expect, it } from 'vitest'
import { areaLine, dueIn, projectLine, projects, rolledOver, type Row } from './rules'

const now = new Date('2026-12-01T10:00:00')
let n = 0
const row = (p: Partial<Row>): Row => ({
  id: String(++n), kind: 'project_item', title: `item ${n}`, parent: null, due: null, time: null, done: 0, done_at: null,
  item_type: 'task', opened_at: null, created_at: '2026-11-25T10:00:00', ...p,
})

describe('projects', () => {
  it('counts tasks (not ideas or notes) and names the next one', () => {
    const rows = [
      row({ kind: 'project', title: 'Set up the kitchen', created_at: '2026-11-20T10:00:00', opened_at: '2026-11-28T10:00:00' }),
      row({ parent: 'Set up the kitchen', title: 'Pots and pans', done: 1, done_at: '2026-11-26T10:00:00', created_at: '2026-11-21T10:00:00' }),
      row({ parent: 'Set up the kitchen', title: 'Knife set', created_at: '2026-11-22T10:00:00' }),
      row({ parent: 'Set up the kitchen', title: 'Dutch oven', created_at: '2026-11-23T10:00:00' }),
      row({ parent: 'Set up the kitchen', title: 'Air fryer: maybe?', item_type: 'idea', created_at: '2026-11-29T10:00:00' }),
    ]
    const [p] = projects(rows, now)
    expect(projectLine(p)).toBe('1 of 3 done · next: knife set · 1 new item since last visit')
  })
  it('a project that is only a parent name still shows', () => {
    expect(projects([row({ parent: 'Refresh wardrobe' })], now).map((p) => p.name)).toEqual(['Refresh wardrobe'])
  })
  it('is Resting after 14 days with nothing done or opened; new captures do not wake it', () => {
    const rows = [
      row({ kind: 'project', title: 'Refurnish apartment', created_at: '2026-11-01T10:00:00', opened_at: '2026-11-05T10:00:00' }),
      row({ parent: 'Refurnish apartment', title: 'Rug', created_at: '2026-11-30T10:00:00' }),
    ]
    expect(projectLine(projects(rows, now)[0])).toBe('Resting · 0 of 1 done · 1 new item since last visit')
  })
})

describe('areas', () => {
  it('shows the next due thing', () => {
    const acts = [row({ kind: 'action', title: 'Renew registration', due: '2026-12-22' }), row({ kind: 'action', title: 'Oil change', due: '2027-01-15' })]
    expect(areaLine(acts, now)).toBe('Renew registration due in 3 weeks')
  })
  it('Money shows payday unless something is due sooner', () => {
    expect(areaLine([], now, '2026-12-04')).toBe('Payday Fri')
    expect(areaLine([row({ kind: 'action', title: 'Pay rent', due: '2026-12-02' })], now, '2026-12-04')).toBe('Pay rent due tomorrow')
  })
  it('nothing due', () => {
    expect(areaLine([row({ kind: 'action', title: 'Someday' })], now)).toBe('Nothing due')
  })
  it('relative days', () => {
    expect(['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-09', '2026-12-29', '2027-03-01'].map((d) => dueIn(d, now)))
      .toEqual(['today', 'tomorrow', 'Fri', 'in 8 days', 'in 4 weeks', 'in 3 months'])
  })
})

describe('rolled over project tasks', () => {
  it('counts down to going back to Life', () => {
    expect(rolledOver(row({ due: '2026-11-30' }), now)).toBe('Rolled over 1 day, goes back to Life in 2 days')
    expect(rolledOver(row({ due: '2026-11-29' }), now)).toBe('Rolled over 2 days, goes back to Life tomorrow')
    expect(rolledOver(row({ due: '2026-11-28' }), now)).toBeNull()
    expect(rolledOver(row({ due: '2026-12-01' }), now)).toBeNull()
  })
})
