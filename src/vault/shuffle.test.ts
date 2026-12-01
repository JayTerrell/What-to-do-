import { describe, expect, it } from 'vitest'
import { isShuffleDay, pickShuffle, seeded, weight, type ShuffleItem } from './shuffle'

const item = (id: string, over: Partial<ShuffleItem> = {}): ShuffleItem =>
  ({ id, created_at: '2026-11-01T10:00:00Z', purpose: 'use', opened_at: null, starred: 0, shuffled_on: null, ...over })

describe('shuffle days', () => {
  it('Saturday plus the chosen midweek day', () => {
    expect(isShuffleDay(6, '3')).toBe(true)
    expect(isShuffleDay(3, '3')).toBe(true)
    expect(isShuffleDay(3, null)).toBe(true) // default Wednesday
    expect(isShuffleDay(2, '3')).toBe(false)
    expect(isShuffleDay(4, '4')).toBe(true)
    expect(isShuffleDay(6, 'off')).toBe(false)
    expect(isShuffleDay(0, '3')).toBe(false)
  })
})

describe('weights', () => {
  it('older, never opened and starred weigh more', () => {
    const day = '2026-12-01'
    const base = weight(item('a', { created_at: '2026-11-30T00:00:00Z', opened_at: '2026-11-30' }), day)
    expect(weight(item('b', { created_at: '2026-06-01T00:00:00Z', opened_at: '2026-11-30' }), day)).toBeGreaterThan(base)
    expect(weight(item('c', { created_at: '2026-11-30T00:00:00Z' }), day)).toBeGreaterThan(base)
    expect(weight(item('d', { created_at: '2026-11-30T00:00:00Z', opened_at: '2026-11-30', starred: 1 }), day)).toBeGreaterThan(base)
  })
})

describe('pickShuffle', () => {
  const day = '2026-12-05'
  it('one to learn, one to explore, one wildcard', () => {
    const items = [item('l1', { purpose: 'learn' }), item('l2', { purpose: 'learn' }), item('e1', { purpose: 'explore' }), item('u1'), item('r1', { purpose: 'reflect' })]
    const pick = pickShuffle(items, day)
    expect(pick).toHaveLength(3)
    expect(new Set(pick).size).toBe(3)
    expect(pick.filter((id) => id.startsWith('l')).length).toBeGreaterThanOrEqual(1)
    expect(pick).toContain('e1')
  })
  it('the same day gives the same pick', () => {
    const items = Array.from({ length: 20 }, (_, i) => item(`x${i}`, { purpose: ['learn', 'explore', 'use'][i % 3] }))
    expect(pickShuffle(items, day)).toEqual(pickShuffle(items, day))
  })
  it('fills a missing purpose with another wildcard', () => {
    expect(pickShuffle([item('a'), item('b'), item('c'), item('d')], day)).toHaveLength(3)
  })
  it('fewer than three when the Vault is small', () => {
    expect(pickShuffle([item('a', { purpose: 'learn' })], day)).toEqual(['a'])
    expect(pickShuffle([], day)).toEqual([])
  })
  it('nothing repeats for 60 days', () => {
    const items = [item('recent', { shuffled_on: '2026-11-01' }), item('old', { shuffled_on: '2026-09-01' }), item('never')]
    const pick = pickShuffle(items, day)
    expect(pick).not.toContain('recent')
    expect(pick.sort()).toEqual(['never', 'old'])
  })
  it('weights steer the pick', () => {
    const items = [item('starred', { starred: 1, created_at: '2025-01-01T00:00:00Z' }), item('fresh', { created_at: '2026-12-05T00:00:00Z', opened_at: '2026-12-05' })]
    let starredFirst = 0
    for (let i = 0; i < 200; i++) if (pickShuffle(items, day, seeded(String(i)))[0] === 'starred') starredFirst++
    expect(starredFirst).toBeGreaterThan(150)
  })
})
