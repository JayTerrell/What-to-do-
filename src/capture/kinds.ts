// The kinds of thing one capture can become. Colors and labels follow the Capture review board.
export type Kind = 'action' | 'project' | 'project_item' | 'list_item' | 'intention' | 'thought' | 'journal' | 'vault' | 'word'

export type Proposed = {
  kind: Kind
  title: string
  body: string | null
  parent: string | null
  due: string | null // YYYY-MM-DD
  time?: string | null // HH:MM; older route functions may not send it
  url: string | null
  item_type?: 'task' | 'idea' | 'note' | null // project items
  done?: boolean | null // list items: already finished (a book you read)
  original?: string | null // thoughts and journal: your exact words; words: the sentence you met it in
  mood?: number | null // thoughts and journal: -2..2
  thought_kind?: string | null // observation | realization | frustration | worry | idea | plan
  question: [Kind, Kind] | null
}

export const KIND: Record<Kind, { label: string; color: string }> = {
  action: { label: 'Action', color: '#8fd3e8' },
  project: { label: 'Project', color: '#8fd8d6' },
  project_item: { label: 'Project item', color: '#8fd8d6' },
  list_item: { label: 'List', color: '#a8c7bd' },
  intention: { label: 'Intention', color: '#62c2a4' },
  thought: { label: 'Thought', color: '#c9b8e8' },
  journal: { label: 'Journal', color: '#c9b8e8' },
  vault: { label: 'Vault', color: '#c9b8e8' },
  word: { label: 'Word', color: '#c9b8e8' },
}

const day = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })

export const isBooks = (list: string | null | undefined) => (list ?? '').trim().toLowerCase() === 'books'

// Same rule as Today: dated within the next 7 days (or a time with no day, which means today).
const landsOnToday = (due: string | null, time?: string | null) => {
  if (!due) return !!time
  const limit = new Date()
  limit.setDate(limit.getDate() + 7)
  return due <= limit.toLocaleDateString('en-CA')
}

const clock = (t: string) => new Date(`2000-01-01T${t}:00`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

/** Where an item lands, e.g. "Today · Thu 12:15 PM · filed under Car". */
export function destination(p: Pick<Proposed, 'kind' | 'parent' | 'due' | 'time' | 'item_type' | 'done'>) {
  const when = [p.due && day(p.due), p.time && clock(p.time)].filter(Boolean).join(' ')
  const parts: Record<Kind, (string | null | false)[]> = {
    action: [landsOnToday(p.due, p.time) ? 'Today' : 'Life', when && (p.time ? when : `due ${when}`), p.parent && `filed under ${p.parent}`],
    project: ['Life', 'new project'],
    project_item: ['Life', p.parent, p.item_type === 'idea' && 'idea', p.item_type === 'note' && 'note'],
    list_item: ['Life', p.parent, isBooks(p.parent) && (p.done ? 'read' : 'reading')],
    intention: ['Life'],
    thought: ['Mind', 'Thoughts'],
    journal: ['Mind', 'Journal'],
    vault: ['Mind', 'Vault', p.parent],
    word: ['Mind', 'Words', p.parent],
  }
  return parts[p.kind].filter(Boolean).join(' · ')
}

/** Thought kinds and their colors (Thoughts board). */
export const THOUGHT_KINDS: { value: string; label: string; color: string }[] = [
  { value: 'frustration', label: 'Frustration', color: '#e8e2d4' },
  { value: 'realization', label: 'Realization', color: '#8fd3e8' },
  { value: 'idea', label: 'Idea', color: '#62c2a4' },
  { value: 'worry', label: 'Worry', color: '#c9b8e8' },
  { value: 'plan', label: 'Plan', color: '#a8c7bd' },
  { value: 'observation', label: 'Observation', color: 'rgba(255,255,255,.62)' },
]
export const thoughtKind = (v: string | null) => THOUGHT_KINDS.find((k) => k.value === v) ?? THOUGHT_KINDS[5]
