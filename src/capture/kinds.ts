// The kinds of thing one capture can become. Colors and labels follow the Capture review board.
export type Kind = 'action' | 'project' | 'project_item' | 'list_item' | 'intention' | 'thought' | 'journal' | 'vault'

export type Proposed = {
  kind: Kind
  title: string
  body: string | null
  parent: string | null
  due: string | null // YYYY-MM-DD
  url: string | null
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
}

const day = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })

/** Where an item lands, e.g. "Today · due Thu · filed under Car". */
export function destination(p: Pick<Proposed, 'kind' | 'parent' | 'due'>) {
  const parts: Record<Kind, (string | null | false)[]> = {
    action: ['Today', p.due && `due ${day(p.due)}`, p.parent && `filed under ${p.parent}`],
    project: ['Life', 'new project'],
    project_item: ['Life', p.parent],
    list_item: ['Life', p.parent],
    intention: ['Life'],
    thought: ['Mind', 'Thoughts'],
    journal: ['Mind', 'Journal'],
    vault: ['Mind', 'Vault', p.parent],
  }
  return parts[p.kind].filter(Boolean).join(' · ')
}
