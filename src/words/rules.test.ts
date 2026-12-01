import { describe, expect, it } from 'vitest'
import { dayOfFive, expired, todaysWords, typedWord, type WordRow } from './rules'

const w = (id: string, created: string, over: Partial<WordRow> = {}): WordRow =>
  ({ id, created_at: `${created}T10:00:00Z`, word_status: 'queue', word_since: null, ...over })

describe('todaysWords', () => {
  it('two a day, oldest first', () => {
    const words = [w('c', '2026-11-03'), w('a', '2026-11-01'), w('b', '2026-11-02')]
    expect(todaysWords(words, '2026-12-01').map((x) => x.id)).toEqual(['a', 'b'])
  })
  it('used, dropped and still learning words are not in it', () => {
    const words = [w('a', '2026-11-01', { word_status: 'used' }), w('b', '2026-11-02', { word_status: 'learning' }), w('c', '2026-11-03', { word_status: 'dropped' }), w('d', '2026-11-04')]
    expect(todaysWords(words, '2026-12-01').map((x) => x.id)).toEqual(['d'])
  })
  it('"Not yet" carries a word to the next day', () => {
    const words = [w('a', '2026-11-01', { word_since: '2026-11-30' }), w('b', '2026-11-02')]
    expect(todaysWords(words, '2026-12-01').map((x) => x.id)).toEqual(['a', 'b'])
  })
  it('after 5 days a word moves on and the next one comes up', () => {
    const words = [w('a', '2026-11-01', { word_since: '2026-11-26' }), w('b', '2026-11-02', { word_since: '2026-11-27' }), w('c', '2026-11-03')]
    // a: Nov 26..30 = 5 days -> Still learning on Dec 1. b: day 5 on Dec 1.
    expect(expired(words, '2026-12-01').map((x) => x.id)).toEqual(['a'])
    expect(todaysWords(words, '2026-12-01').map((x) => x.id)).toEqual(['b', 'c'])
    expect(dayOfFive(words[1], '2026-12-01')).toBe(5)
  })
  it('a word used today keeps its place (no third word comes up)', () => {
    const words = [w('a', '2026-11-01', { word_status: 'used', used_on: '2026-12-01' }), w('b', '2026-11-02'), w('c', '2026-11-03'), w('old', '2026-10-01', { word_status: 'used', used_on: '2026-11-20' })]
    expect(todaysWords(words, '2026-12-01').map((x) => x.id)).toEqual(['a', 'b'])
    expect(todaysWords(words, '2026-12-02').map((x) => x.id)).toEqual(['b', 'c'])
  })
  it('empty queue: nothing', () => {
    expect(todaysWords([], '2026-12-01')).toEqual([])
  })
  it('ten words last about five days', () => {
    let words = Array.from({ length: 10 }, (_, i) => w(`w${i}`, `2026-11-${String(i + 1).padStart(2, '0')}`))
    const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`
    let n = 1
    for (; n < 20; n++) {
      const today = todaysWords(words, day(n))
      if (!today.length) break
      // used each word the day it came up
      words = words.map((x) => (today.some((t) => t.id === x.id) ? { ...x, word_status: 'used' } : x))
    }
    expect(n - 1).toBe(5)
  })
})

describe('typedWord', () => {
  it('reads "word: reticent"', () => {
    expect(typedWord('word: reticent')).toEqual({ word: 'reticent', book: null })
    expect(typedWord('Word reticent.')).toEqual({ word: 'reticent', book: null })
    expect(typedWord('new word laconic, from Dune')).toEqual({ word: 'laconic', book: 'Dune' })
    expect(typedWord('word: sui generis')).toEqual({ word: 'sui generis', book: null })
  })
  it('leaves everything else to the sorter', () => {
    expect(typedWord('call mom about the word game tonight')).toBeNull()
    expect(typedWord('word: I keep thinking about how hard this week was and why')).toBeNull()
    expect(typedWord('new word sanguine from Dune, the sentence was he remained sanguine')).toBeNull()
    expect(typedWord('word: reticent from The Left Hand of Darkness')).toEqual({ word: 'reticent', book: 'The Left Hand of Darkness' })
  })
})
