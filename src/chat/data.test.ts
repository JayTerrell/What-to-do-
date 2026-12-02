import { describe, expect, it } from 'vitest'
import type { Entry } from '../db'
import { chatWhen, draftTitle, sourceChip, sourceLink } from './data'

const e = (over: Partial<Entry>) => ({ id: 'x', kind: 'thought', title: 'Portfolio keeps slipping', created_at: '2026-11-29T18:40:00', parent: null, ...over }) as Entry
const now = new Date('2026-12-02T19:30:00')

describe('source chips', () => {
  it('thoughts show day and time, journal the day, others the title', () => {
    expect(sourceChip(e({}), now)).toEqual({ label: 'Thought', detail: 'Sun 6:40 PM' })
    expect(sourceChip(e({ kind: 'journal', created_at: '2026-12-02T09:00:00' }), now)).toEqual({ label: 'Journal', detail: 'Today' })
    expect(sourceChip(e({ kind: 'journal', created_at: '2026-11-09T09:00:00' }), now)).toEqual({ label: 'Journal', detail: 'Nov 9' })
    expect(sourceChip(e({ kind: 'vault', title: 'The Science of Building a Premium Brand' }), now).detail).toBe('The Science of Building a...')
  })
  it('open the right screen', () => {
    expect(sourceLink(e({ kind: 'vault', id: 'v1' }))).toEqual(['/vault', '?id=v1'])
    expect(sourceLink(e({ kind: 'project_item', parent: 'Kitchen' }))).toEqual(['/project', '?name=Kitchen'])
    expect(sourceLink(e({ kind: 'journal', created_at: '2026-11-09T09:00:00' }))).toEqual(['/journal', '?day=2026-11-09'])
  })
})

describe('chat list', () => {
  it('when', () => {
    expect(chatWhen('2026-12-02T08:00:00', now)).toBe('Today')
    expect(chatWhen('2026-12-01T08:00:00', now)).toBe('Yesterday')
    expect(chatWhen('2026-11-30T08:00:00', now)).toBe('Mon')
    expect(chatWhen('2026-11-24T08:00:00', now)).toBe('Last week')
    expect(chatWhen('2026-11-09T08:00:00', now)).toBe('Nov 9')
  })
  it('draft title from the question', () => {
    expect(draftTitle('How was my week?')).toBe('How was my week')
    expect(draftTitle('What was that video about building a premium brand that I saved in October?').length).toBeLessThanOrEqual(48)
  })
})
