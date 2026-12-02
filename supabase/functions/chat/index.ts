// Supabase Edge Function: chat
// Read-only Q&A over your own data (Vault, Journal, Thoughts, Life, Words) with cited sources.
// 1. Index: anything new or changed since the last question gets a vector (Venice text-embedding-bge-m3, Private).
// 2. Search: meaning + exact words (search_entries in 0013_chat.sql), plus the last 8 days for "how was my week".
// 3. Answer: Gemma (Venice, Private) answers only from those sources, quotes your words exactly, cites them.
// Deploy with "Verify JWT" ON. It runs as the signed-in person (their token), so it can only read their rows.
// No memory between chats: every question searches your data fresh.

const VENICE = 'https://api.venice.ai/api/v1'
const MODEL = 'google-gemma-4-31b-it'
const EMBED_MODEL = 'text-embedding-bge-m3'
const EMBED_BATCH = 32
const EMBED_MAX_PER_CALL = 256 // the rest are indexed on the next question

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// --- Pure helpers (tested offline) ---------------------------------------------------------

export type Entry = {
  id: string; kind: string; title: string; body: string | null; original: string | null; parent: string | null
  topic: string | null; purpose: string | null; key_points: string | null; why: string | null; url: string | null
  created_at: string; due: string | null; done: number | null; item_type: string | null; thought_kind: string | null
  word_status: string | null; hidden: number | null
}

export const SCOPES: Record<string, string[] | null> = {
  everything: null,
  vault: ['vault'],
  journal: ['journal'],
  thoughts: ['thought'],
  life: ['action', 'project', 'project_item', 'list_item', 'intention'],
  words: ['word'],
}

const LABEL: Record<string, string> = {
  action: 'Task', project: 'Project', project_item: 'Project item', list_item: 'List item', intention: 'Intention',
  thought: 'Thought', journal: 'Journal', vault: 'Vault', word: 'Word',
}

const points = (s: string | null) => { try { const a = JSON.parse(s ?? '[]'); return Array.isArray(a) ? a.join(' ') : '' } catch { return '' } }

/** The text that represents an entry for search by meaning. */
export function embedText(e: Entry) {
  return [
    `${LABEL[e.kind] ?? e.kind}: ${e.title}`,
    e.parent && `In: ${e.parent}`,
    e.topic && `Topic: ${e.topic}`,
    e.body,
    !e.body && e.original,
    points(e.key_points),
    e.why && `Why saved: ${e.why}`,
  ].filter(Boolean).join('\n').slice(0, 2000)
}

/** Short fingerprint of a text (FNV-1a), to notice edits. */
export function hashText(s: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16)
}

/** Local date and time for a source line, in the person's time zone. */
export function when(iso: string, tz: string) {
  return new Date(iso).toLocaleString('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

/** One numbered source for the prompt. */
export function sourceBlock(n: number, e: Entry, tz: string) {
  const head = [`[S${n}] ${LABEL[e.kind] ?? e.kind}`, when(e.created_at, tz), e.parent && `in ${e.parent}`,
    e.kind === 'action' || e.kind === 'project_item' ? (e.done ? 'done' : e.due ? `due ${e.due}` : 'open') : null,
    e.kind === 'list_item' && e.done ? 'done' : null,
    e.kind === 'word' && e.word_status ? (e.word_status === 'used' ? 'used it' : e.word_status === 'learning' ? 'still learning' : 'learning') : null,
  ].filter(Boolean).join(' · ')
  const lines = [head, `Title: ${e.title}`]
  if (e.kind === 'journal' || e.kind === 'thought') lines.push(`Their words: ${e.body || e.original || ''}`)
  else if (e.kind === 'word') lines.push(`Definition: ${e.body ?? 'not looked up yet'}`, e.original ? `Sentence they met it in: ${e.original}` : '')
  else if (e.kind === 'vault') lines.push(...[e.topic && `Topic: ${e.topic}`, e.purpose && `Purpose: ${e.purpose}`, points(e.key_points) && `Key points: ${points(e.key_points)}`, e.why && `Why they saved it: ${e.why}`, e.url && `Link: ${e.url}`].filter((x): x is string => !!x))
  else if (e.body) lines.push(`Notes: ${e.body}`)
  return lines.filter(Boolean).join('\n').slice(0, 1800)
}

/** Which sources the answer cites ("[S2]"), as entry ids, in order, no repeats. */
export function citedIds(answer: string, numbered: Entry[], listed: unknown) {
  const ns = new Set<number>()
  for (const m of answer.matchAll(/\[S(\d+)\]/g)) ns.add(Number(m[1]))
  if (Array.isArray(listed)) for (const x of listed) { const m = String(x).match(/(\d+)/); if (m) ns.add(Number(m[1])) }
  return [...ns].filter((n) => n >= 1 && n <= numbered.length).map((n) => numbered[n - 1].id)
}

/** The answer without the [S1] markers (the chips show the sources). */
export const stripMarkers = (s: string) => s.replace(/\s*\[S\d+(?:\s*,\s*S?\d+)*\]/g, '').replace(/[ \t]+\n/g, '\n').trim()

export const RULES = `You are Life OS, answering questions about one person's own notes: their Vault (saved links and knowledge), Journal, Thoughts, Life (tasks, projects, lists, intentions) and Words (vocabulary). Speak to them as "you".

Return JSON only: {"answer": "...", "sources": ["S1", ...], "title": "..."}
- answer: short and plain. Use ONLY the numbered sources. If the sources don't contain the answer, say so plainly ("I couldn't find that in your notes.") and stop. Never invent details.
- When their own words matter, quote them exactly on their own line starting with "> ". Never change a quote.
- Put the source number right after each claim, like [S2].
- Describe, never diagnose or advise. Advice only if they ask for it.
- Dates: today is given. Say "Sunday" or "Nov 9", not ISO dates.
- sources: the source numbers you used.
- title: 2 to 5 words naming the conversation topic.`

// --- Venice --------------------------------------------------------------------------------

async function embed(key: string, input: string[]): Promise<number[][]> {
  const res = await fetch(`${VENICE}/embeddings`, {
    method: 'POST', signal: AbortSignal.timeout(30_000),
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: EMBED_MODEL, input, encoding_format: 'float' }),
  })
  if (!res.ok) throw new Error(`Venice embeddings ${res.status}`)
  const data = await res.json()
  return (data.data as { index: number; embedding: number[] }[]).sort((a, b) => a.index - b.index).map((d) => d.embedding)
}

async function gemma(key: string, messages: { role: string; content: string }[]) {
  const t0 = Date.now()
  for (const structured of [true, false]) {
    try {
      const res = await fetch(`${VENICE}/chat/completions`, {
        method: 'POST', signal: AbortSignal.timeout(45_000),
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: MODEL, temperature: 0.2, max_tokens: 1200, messages,
          ...(structured
            ? { response_format: { type: 'json_object' }, venice_parameters: { include_venice_system_prompt: false, disable_thinking: true, strip_thinking_response: true } }
            : { venice_parameters: { include_venice_system_prompt: false } }),
        }),
      })
      const body = await res.text()
      console.log(JSON.stringify({ structured, status: res.status, ms: Date.now() - t0 }))
      if (res.status === 401 || res.status === 402) throw new Error(`Venice ${res.status}`)
      if (!res.ok) continue
      const c = String(JSON.parse(body).choices?.[0]?.message?.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '')
      try {
        return JSON.parse(c.slice(c.indexOf('{'), c.lastIndexOf('}') + 1))
      } catch {
        if (!structured && c.trim()) return { answer: c.trim(), sources: [] } // plain text answer
      }
    } catch (e) {
      if (String(e).includes('Venice 40')) throw e
      console.log(JSON.stringify({ structured, error: String(e) }))
    }
  }
  return null
}

// --- Handler -------------------------------------------------------------------------------

const COLS = 'id, kind, title, body, original, parent, topic, purpose, key_points, why, url, created_at, due, done, item_type, thought_kind, word_status, hidden'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
  const key = Deno.env.get('VENICE_API_KEY')
  if (!key) return json({ error: 'VENICE_API_KEY is not set' }, 500)
  const { question, scope = 'everything', history = [], tz = 'UTC' } = await req.json().catch(() => ({}))
  if (typeof question !== 'string' || !question.trim()) return json({ error: 'question required' }, 400)
  const kinds = SCOPES[scope] ?? null

  const { createClient } = await import('npm:@supabase/supabase-js@2')
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: me } = await sb.auth.getUser()
  if (!me?.user) return json({ error: 'Sign in again.' }, 401)

  try {
    // 1. Index what is new or changed.
    const [{ data: entries, error: e1 }, { data: known, error: e2 }] = await Promise.all([
      sb.from('entries').select(COLS).limit(5000),
      sb.from('entry_embeddings').select('entry_id, hash').limit(5000),
    ])
    if (e1 || e2) throw new Error((e1 ?? e2)!.message)
    const byId = new Map((entries as Entry[]).map((e) => [e.id, e]))
    const hashes = new Map((known ?? []).map((k: { entry_id: string; hash: string }) => [k.entry_id, k.hash]))
    const todo = (entries as Entry[])
      .map((e) => ({ e, text: embedText(e) }))
      .filter(({ e, text }) => hashes.get(e.id) !== hashText(text))
      .slice(0, EMBED_MAX_PER_CALL)
    for (let i = 0; i < todo.length; i += EMBED_BATCH) {
      const batch = todo.slice(i, i + EMBED_BATCH)
      const vectors = await embed(key, batch.map((b) => b.text))
      const { error } = await sb.from('entry_embeddings').upsert(batch.map((b, j) => ({
        entry_id: b.e.id, user_id: me.user.id, hash: hashText(b.text), embedding: JSON.stringify(vectors[j]), updated_at: new Date().toISOString(),
      })))
      if (error) throw new Error(error.message)
    }
    console.log(JSON.stringify({ indexed: todo.length, total: entries?.length ?? 0 }))

    // 2. Search: meaning + words, and the last 8 days (for "how was my week").
    const [qv] = await embed(key, [question.slice(0, 2000)])
    const { data: hits, error: e3 } = await sb.rpc('search_entries', { query_embedding: JSON.stringify(qv), query_text: question, kinds, match_count: 14 })
    if (e3) throw new Error(e3.message)
    const since = new Date(Date.now() - 8 * 86_400_000).toISOString()
    const recent = (entries as Entry[])
      .filter((e) => e.created_at >= since && (!kinds || kinds.includes(e.kind)) && !e.hidden)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 16)
    const numbered: Entry[] = []
    for (const id of [...(hits ?? []).map((h: { id: string }) => h.id), ...recent.map((e) => e.id)]) {
      const e = byId.get(id)
      if (e && !numbered.includes(e)) numbered.push(e)
    }

    // 3. Answer from those sources only.
    const today = new Date().toLocaleDateString('en-US', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
    const sources = numbered.map((e, i) => sourceBlock(i + 1, e, tz)).join('\n\n') || 'No sources found.'
    const past = (Array.isArray(history) ? history : []).slice(-6)
      .filter((m: { role: string; content: string }) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m: { role: string; content: string }) => ({ role: m.role, content: m.content.slice(0, 1500) }))
    const out = await gemma(key, [
      { role: 'system', content: RULES },
      ...past,
      { role: 'user', content: `Today: ${today}\nSearching: ${scope}\n\nSources:\n${sources}\n\nQuestion: ${question}` },
    ])
    if (!out?.answer) return json({ error: 'Chat could not answer right now. Try again.' }, 502)
    const answer = String(out.answer)
    return json({
      answer: stripMarkers(answer),
      sources: citedIds(answer, numbered, out.sources),
      title: typeof out.title === 'string' ? out.title.trim().slice(0, 60) : null,
    })
  } catch (e) {
    console.log(JSON.stringify({ error: String(e) }))
    const msg = String(e)
    return json({ error: msg.includes('Venice 402') ? 'Venice is out of credits.' : 'Chat could not answer right now. Try again.' }, 502)
  }
})
