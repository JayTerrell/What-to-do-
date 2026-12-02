import { describe, expect, it } from 'vitest'
import { openings, slotLabel, stage, suggestions, type Input, type Task } from './rules'

const rhythm = { work_days: '12345', work_start: '09:00', work_end: '17:00' }
const task = (over: Partial<Task>): Task => ({ id: 't1', kind: 'action', title: 'Call NTTA', parent: 'Car', due: null, time: null, done: 0, item_type: null, ...over })
const base = (over: Partial<Input>): Input => ({ today: '2026-12-02', nowMin: 10 * 60, rhythm, tasks: [], goals: [], tactics: [], plans: [], logs: [], answers: [], ...over })
// Dec 2 2026 is a Wednesday.

describe('openings', () => {
  it('work day: the evening after work', () => {
    expect(openings('2026-12-03', rhythm, [], '2026-12-02', 600)).toEqual([{ day: '2026-12-03', start: '17:00', end: '22:00' }])
  })
  it('weekend: the whole day, minus timed items', () => {
    expect(openings('2026-12-05', rhythm, [{ due: '2026-12-05', time: '12:00' }], '2026-12-02', 600)).toEqual([
      { day: '2026-12-05', start: '08:00', end: '12:00' }, { day: '2026-12-05', start: '13:00', end: '22:00' }])
  })
  it('today: only from 30 minutes from now; nothing in the past', () => {
    expect(openings('2026-12-02', rhythm, [], '2026-12-02', 18 * 60 + 10)).toEqual([{ day: '2026-12-02', start: '19:00', end: '22:00' }])
    expect(openings('2026-12-02', rhythm, [], '2026-12-02', 21 * 60 + 10)).toEqual([])
    expect(openings('2026-12-01', rhythm, [], '2026-12-02', 600)).toEqual([])
  })
  it('labels', () => {
    expect(slotLabel({ day: '2026-12-02', start: '17:00', end: '22:00' }, '2026-12-02')).toBe('Tonight at 5 PM')
    expect(slotLabel({ day: '2026-12-03', start: '17:30', end: '22:00' }, '2026-12-02')).toBe('Tomorrow at 5:30 PM')
    expect(slotLabel({ day: '2026-12-05', start: '08:00', end: '22:00' }, '2026-12-02')).toBe('Saturday at 8 AM')
  })
})

describe('tasks near their due date', () => {
  it('comes up at 7, 3 and 1 days before', () => {
    expect([10, 7, 5, 3, 2, 1, 0].map(stage)).toEqual([null, 7, 7, 3, 3, 1, 1])
  })
  it('due Friday, free tonight', () => {
    const [s] = suggestions(base({ tasks: [task({ due: '2026-12-04' })] }))
    expect(s).toMatchObject({ key: 'task:t1:3', why: 'Car, due Friday, free tonight', text: 'Call NTTA is due Friday. Tonight at 5 PM?', act: { kind: 'schedule', ids: ['t1'] } })
  })
  it('quiet when too far, already timed, done, an idea, or answered', () => {
    expect(suggestions(base({ tasks: [task({ due: '2026-12-20' })] }))).toEqual([])
    expect(suggestions(base({ tasks: [task({ due: '2026-12-04', time: '10:00' })] }))).toEqual([])
    expect(suggestions(base({ tasks: [task({ due: '2026-12-04', done: 1 })] }))).toEqual([])
    expect(suggestions(base({ tasks: [task({ kind: 'project_item', item_type: 'idea', due: '2026-12-04' })] }))).toEqual([])
    expect(suggestions(base({ tasks: [task({ due: '2026-12-04' })], answers: [{ key: 'task:t1:3', answer: 'not_now' }] }))).toEqual([])
    expect(suggestions(base({ tasks: [task({ due: '2026-12-04' })], answers: [{ key: 'task:t1', answer: 'stop' }] }))).toEqual([])
  })
  it('"Not now" waits for the next step', () => {
    const t = task({ due: '2026-12-04' })
    const later = suggestions(base({ today: '2026-12-03', tasks: [t], answers: [{ key: 'task:t1:3', answer: 'not_now' }] }))
    expect(later[0].key).toBe('task:t1:1')
  })
  it('no opening before the due date: quiet', () => {
    const busy = { work_days: '0123456', work_start: '08:00', work_end: '22:00' }
    expect(suggestions(base({ rhythm: busy, tasks: [task({ due: '2026-12-04' })] }))).toEqual([])
  })
})

describe('season goals and tactics', () => {
  const goal = { id: 'g1', season_id: 's', title: 'Set up the kitchen', short: 'Kitchen', link_kind: 'project', link_name: 'Kitchen', position: 0 }
  it('Thursday: Saturday is open for the kitchen project', () => {
    const items = ['Knife set', 'Dutch oven', 'Cutting boards', 'Spice rack'].map((title, i) => task({ id: `k${i}`, kind: 'project_item', item_type: 'task', parent: 'Kitchen', title }))
    const [s] = suggestions(base({ today: '2026-12-03', goals: [goal], tasks: items }))
    expect(s).toMatchObject({ why: 'Kitchen goal, free Saturday', text: "Saturday's open. Time for Kitchen? Knife set, Dutch oven, Cutting boards.", act: { kind: 'schedule', ids: ['k0', 'k1', 'k2'] } })
    expect(suggestions(base({ today: '2026-12-02', goals: [goal], tasks: items }))).toEqual([]) // only Thursday and Friday
  })
  it('a tactic behind pace on Thursday', () => {
    const tactic = { id: 'c1', goal_id: 'g1', title: 'Cook dinner at home', per_week: 3, start_week: '2026-11-30', end_week: null }
    const [s] = suggestions(base({ today: '2026-12-03', goals: [goal], tactics: [tactic] }))
    expect(s).toMatchObject({ why: 'Kitchen tactic, 0 of 3 this week', text: 'Cook dinner at home: 0 of 3 this week. Tonight at 5 PM?', act: { kind: 'add', title: 'Cook dinner at home', parent: 'Kitchen' } })
    const onPace = [{ id: 'l1', tactic_id: 'c1', week: '2026-11-30', done_at: '2026-12-01' }]
    expect(suggestions(base({ today: '2026-12-03', goals: [goal], tactics: [tactic], logs: onPace }))).toEqual([])
  })
})
