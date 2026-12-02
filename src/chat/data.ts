import { db, type ChatMessage, type Entry } from '../db'
import type { Route } from '../router'
import { supabase } from '../supabase'

// Chat is read-only Q&A over your own data. A question is saved on the device first (so it can wait offline),
// then sent to the `chat` function; the answer and its sources are saved as a message. Synced, so history reads offline.

export const SCOPES = [
  { value: 'everything', label: 'Everything' },
  { value: 'vault', label: 'Vault' },
  { value: 'journal', label: 'Journal' },
  { value: 'thoughts', label: 'Thoughts' },
  { value: 'life', label: 'Life' },
  { value: 'words', label: 'Words' },
] as const
export type Scope = (typeof SCOPES)[number]['value']

/** A first title from the question itself; the answer brings a better one. */
export const draftTitle = (q: string) => { const t = q.trim().replace(/[?.!]+$/, ''); return t.length > 48 ? `${t.slice(0, 45).trimEnd()}...` : t }

/** Ask a question. Starts a chat when chatId is null. Returns the chat id. */
export async function ask(userId: string, chatId: string | null, question: string, scope: Scope) {
  const now = new Date().toISOString()
  const id = chatId ?? crypto.randomUUID()
  await db.writeTransaction(async (tx) => {
    if (!chatId) await tx.execute('INSERT INTO chats (id, user_id, created_at, updated_at, title, titled) VALUES (?, ?, ?, ?, ?, 0)', [id, userId, now, now, draftTitle(question)])
    else await tx.execute('UPDATE chats SET updated_at = ? WHERE id = ?', [now, id])
    await tx.execute("INSERT INTO chat_messages (id, user_id, chat_id, created_at, role, content, scope, status) VALUES (uuid(), ?, ?, ?, 'user', ?, ?, 'pending')",
      [userId, id, now, question.trim(), scope])
  })
  void answerWaiting(userId)
  return id
}

const answering = new Map<string, Promise<void>>()

async function answer(userId: string, m: ChatMessage) {
  const history = await db.getAll<{ role: string; content: string }>(
    "SELECT role, content FROM chat_messages WHERE chat_id = ? AND created_at < ? AND (role = 'assistant' OR status = 'answered') ORDER BY created_at DESC LIMIT 6",
    [m.chat_id, m.created_at])
  const { data, error } = await supabase.functions.invoke<{ answer: string; sources: string[]; title: string | null; error?: string }>('chat', {
    body: { question: m.content, scope: m.scope ?? 'everything', history: history.reverse(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone },
    timeout: 120_000,
  })
  if (error || !data?.answer) {
    let msg = 'Chat could not answer right now. Try again.'
    try { msg = (await (error as { context?: Response })?.context?.json())?.error ?? msg } catch { /* keep the plain message */ }
    await db.execute("UPDATE chat_messages SET status = 'error', error = ? WHERE id = ?", [msg, m.id])
    return
  }
  const now = new Date().toISOString()
  await db.writeTransaction(async (tx) => {
    await tx.execute("INSERT INTO chat_messages (id, user_id, chat_id, created_at, role, content, sources) VALUES (uuid(), ?, ?, ?, 'assistant', ?, ?)",
      [userId, m.chat_id, now, data.answer, JSON.stringify(data.sources ?? [])])
    await tx.execute("UPDATE chat_messages SET status = 'answered', error = NULL WHERE id = ?", [m.id])
    await tx.execute('UPDATE chats SET updated_at = ? WHERE id = ?', [now, m.chat_id])
    if (data.title) await tx.execute('UPDATE chats SET title = ?, titled = 1 WHERE id = ? AND titled = 0', [data.title, m.chat_id])
  })
}

/** Answer every question still waiting (asked offline, or the app closed meanwhile), oldest first. */
export async function answerWaiting(userId: string) {
  if (!navigator.onLine) return
  const waiting = await db.getAll<ChatMessage>("SELECT * FROM chat_messages WHERE role = 'user' AND status = 'pending' ORDER BY created_at")
  for (const m of waiting) {
    let p = answering.get(m.id)
    if (!p) {
      p = answer(userId, m).catch(() => {}).finally(() => answering.delete(m.id))
      answering.set(m.id, p)
    }
    await p
  }
}

export const retry = (userId: string, id: string) =>
  db.execute("UPDATE chat_messages SET status = 'pending', error = NULL WHERE id = ?", [id]).then(() => answerWaiting(userId))

export const renameChat = (id: string, title: string) => db.execute('UPDATE chats SET title = ?, titled = 1 WHERE id = ?', [title.trim(), id])

/** Deleting a chat deletes its messages for good. */
export const deleteChat = (id: string) => db.writeTransaction(async (tx) => {
  await tx.execute('DELETE FROM chat_messages WHERE chat_id = ?', [id])
  await tx.execute('DELETE FROM chats WHERE id = ?', [id])
})

const KIND_LABEL: Record<string, string> = {
  action: 'Task', project: 'Project', project_item: 'Project', list_item: 'List', intention: 'Intention',
  thought: 'Thought', journal: 'Journal', vault: 'Vault', word: 'Word',
}

/** "Thought · Sun 6:40 PM", "Journal · Nov 9", "Vault · Premium brands". */
export function sourceChip(e: Entry, now = new Date()) {
  const d = new Date(e.created_at)
  const age = (now.getTime() - d.getTime()) / 86_400_000
  const same = (n: number) => { const x = new Date(now); x.setDate(x.getDate() - n); return x.toDateString() === d.toDateString() }
  const day = same(0) ? 'Today' : same(1) ? 'Yesterday' : age < 6.5 ? d.toLocaleDateString('en-US', { weekday: 'short' }) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  const label = KIND_LABEL[e.kind] ?? 'Item'
  if (e.kind === 'thought') return { label, detail: `${day} ${time}` }
  if (e.kind === 'journal') return { label, detail: day }
  const t = e.title.length > 28 ? `${e.title.slice(0, 26).trimEnd()}...` : e.title
  return { label, detail: t }
}

/** Where a source chip opens. */
export function sourceLink(e: Entry): [Route, string] {
  switch (e.kind) {
    case 'vault': return ['/vault', `?id=${e.id}`]
    case 'word': return ['/words', `?id=${e.id}`]
    case 'journal': return ['/journal', `?day=${new Date(e.created_at).toLocaleDateString('en-CA')}`]
    case 'thought': return ['/thoughts', '']
    case 'project': return ['/project', `?name=${encodeURIComponent(e.title)}`]
    case 'project_item': return ['/project', `?name=${encodeURIComponent(e.parent ?? '')}`]
    case 'list_item': return ['/list', `?name=${encodeURIComponent(e.parent ?? '')}`]
    case 'action': return e.parent ? ['/area', `?name=${encodeURIComponent(e.parent)}`] : ['/', '']
    default: return ['/life', '']
  }
}

/** "Today", "Yesterday", "Mon", "Last week", "Nov 9" (Recent chats). */
export function chatWhen(iso: string, now = new Date()) {
  const d = new Date(iso)
  const day = (x: Date) => x.toLocaleDateString('en-CA')
  const diff = Math.round((Date.parse(`${day(now)}T12:00:00`) - Date.parse(`${day(d)}T12:00:00`)) / 86_400_000)
  if (diff <= 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  if (diff < 7) return d.toLocaleDateString('en-US', { weekday: 'short' })
  if (diff < 14) return 'Last week'
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
