// Supabase Edge Function: route
// Turns one transcript into a list of proposed items for the review screen.
// Model: Gemma 4 31B on Venice (Private). Key: Supabase secret VENICE_API_KEY.

const VENICE_URL = 'https://api.venice.ai/api/v1/chat/completions'
const MODEL = 'google-gemma-4-31b-it'

const KINDS = ['action', 'project', 'project_item', 'list_item', 'intention', 'thought', 'journal', 'vault', 'word'] as const

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const RULES = `You file a person's spoken brain dump into a life organizer. Split the transcript into separate items. Return JSON only.

Kinds:
- action: one step that can be finished in one sitting ("I need to call NTTA"). parent = the life area it belongs to (e.g. Car, Apartment, Health, Money, Work, Family). due = date if one is said or clearly implied ("today", "Friday", "this week" = the coming Sunday), else null. time = clock time if said ("at 12:15" = 12:15, "at 3" = 15:00 unless it is clearly morning), or a clear part of day ("morning" = 09:00, "lunch" = 12:00, "afternoon" = 14:00, "evening" = 18:00, "tonight" = 20:00), else null. A time with no day means today.
- project: something wanted with a finish line, bigger than one sitting ("I want to redo the kitchen"). title = the project name.
- project_item: something for a project. parent = project name. item_type = "task" for a step or thing to get ("add a rug for the living room" -> parent "Refurnish apartment"), "idea" for an idea or maybe ("idea for the kitchen: open shelves", "maybe an air fryer"), "note" for information to remember about it ("note for the kitchen: the counter is 84 inches").
- list_item: something for a collection to draw from (books, films, music, places). parent = the list name, e.g. "Japanese jazz". Books go in the list "Books": title = the book title only. done = true if they finished it ("finished Dune", "I read Dune"), false if they are reading it or want to.
- intention: a way they want to live, no checklist ("I want to get out more").
- thought: anything else on their mind. thought_kind = observation, realization, frustration, worry, idea or plan. parent = the existing project or intention it is about, if clearly about one, else null.
- journal: reflection on how their day went, or anything after "journal:".
- vault: a link or piece of knowledge to save ("save this video"). url if one is said.
- word: a vocabulary word to learn, said after "word" or "new word" ("word: reticent", "new word laconic from Dune"). title = the word only, lowercase unless a proper noun. parent = the book they met it in, if said (reuse a title from the Books list when it fits). original = the sentence they met it in, if they read one out, else null.

Rules:
- Reuse an existing parent name from the provided lists when it fits; otherwise make a short new one.
- title: short, in their words, no trailing period. For thought: a one-line summary.
- original: only for thought and journal: the exact words from the transcript for this item, unchanged (keep filler and mistakes). For word: the sentence they met it in, if said.
- mood: only for thought and journal: how the words feel, from -2 (very negative) to 2 (very positive), 0 neutral. Judge only what was said.
- body: only for thought and journal. Their words, cleaned up faithfully: fix grammar, punctuation and capitalization, remove filler (um, like, you know), false starts and accidental repeats, split long rambles into paragraphs. Never summarize, shorten, reorder, add, soften or interpret. Keep slang and voice. Mark an unclear word as [?].
- question: only when an item could reasonably be two kinds. Give the best guess as kind and set question to the two kinds, best guess first. At most 2 questions in total. Otherwise null.
- Do not invent items that were not said. Empty transcript or no content -> no items.`

// Journal mode: the whole recording is one journal entry. No splitting, no other kinds.
const JOURNAL_RULES = `The person is journaling about their day. Return JSON only: one item, kind "journal".
- title: "Journal entry".
- original: the whole transcript, unchanged.
- body: their words, cleaned up faithfully: fix grammar, punctuation and capitalization, remove filler (um, like, you know), false starts and accidental repeats, split long rambles into paragraphs where the subject changes. Finish a broken sentence only where the meaning is obvious. Never summarize, shorten, reorder, add, soften or interpret. Keep slang and voice. Mark an unclear word as [?].
- mood: how the entry feels, from -2 (very negative) to 2 (very positive), 0 neutral. Judge only what was said.
- every other field null.`

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'title', 'body', 'parent', 'due', 'time', 'url', 'item_type', 'done', 'original', 'mood', 'thought_kind', 'question'],
        properties: {
          kind: { type: 'string', enum: KINDS },
          title: { type: 'string' },
          body: { type: ['string', 'null'] },
          parent: { type: ['string', 'null'] },
          due: { type: ['string', 'null'], description: 'YYYY-MM-DD' },
          time: { type: ['string', 'null'], description: 'HH:MM, 24-hour' },
          url: { type: ['string', 'null'] },
          item_type: { type: ['string', 'null'], enum: ['task', 'idea', 'note', null] },
          done: { type: ['boolean', 'null'] },
          original: { type: ['string', 'null'] },
          mood: { type: ['integer', 'null'] },
          thought_kind: { type: ['string', 'null'], enum: ['observation', 'realization', 'frustration', 'worry', 'idea', 'plan', null] },
          question: { type: ['array', 'null'], items: { type: 'string', enum: KINDS } },
        },
      },
    },
  },
}

type Item = { kind: string; title: string; body: string | null; parent: string | null; due: string | null; time: string | null; url: string | null; item_type: string | null; done: boolean | null; original: string | null; mood: number | null; thought_kind: string | null; question: string[] | null }

const THOUGHT_KINDS = ['observation', 'realization', 'frustration', 'worry', 'idea', 'plan']
const mind = (kind: string) => kind === 'thought' || kind === 'journal'

function parse(content: string): Item[] {
  const text = content.replace(/<think>[\s\S]*?<\/think>/g, '')
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  const data = JSON.parse(text.slice(start, end + 1))
  const items = Array.isArray(data.items) ? data.items : []
  let questions = 0
  return items
    .filter((i: Item) => KINDS.includes(i.kind as never) && typeof i.title === 'string' && i.title.trim())
    .map((i: Item) => {
      const q = Array.isArray(i.question) && i.question.length === 2 && questions < 2 ? i.question : null
      if (q) questions++
      return {
        kind: i.kind,
        title: i.title.trim(),
        body: i.kind === 'thought' || i.kind === 'journal' ? (i.body ?? '').trim() || null : null,
        parent: i.parent?.trim() || null,
        due: /^\d{4}-\d{2}-\d{2}$/.test(i.due ?? '') ? i.due : null,
        time: i.kind === 'action' && /^\d{2}:\d{2}$/.test(i.time ?? '') ? i.time : null,
        url: i.url?.trim() || null,
        item_type: i.kind === 'project_item' && ['task', 'idea', 'note'].includes(i.item_type ?? '') ? i.item_type : i.kind === 'project_item' ? 'task' : null,
        done: i.kind === 'list_item' ? i.done === true : null,
        original: mind(i.kind) || i.kind === 'word' ? i.original?.trim() || null : null,
        mood: mind(i.kind) && Number.isFinite(i.mood) ? Math.max(-2, Math.min(2, Math.round(Number(i.mood)))) : null,
        thought_kind: i.kind === 'thought' && THOUGHT_KINDS.includes(i.thought_kind ?? '') ? i.thought_kind : i.kind === 'thought' ? 'observation' : null,
        question: q,
      }
    })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
  const key = Deno.env.get('VENICE_API_KEY')
  if (!key) return json({ error: 'VENICE_API_KEY is not set' }, 500)

  const { transcript, today, now, parents, mode } = await req.json().catch(() => ({}))
  const journal = mode === 'journal'
  const rules = journal ? JOURNAL_RULES : RULES
  if (typeof transcript !== 'string') return json({ error: 'transcript required' }, 400)
  if (!transcript.trim()) return json({ items: [] })

  const context = `Today is ${today}. The time now is ${now ?? 'unknown'}.
Existing areas: ${(parents?.areas ?? []).join(', ') || 'none'}
Existing projects: ${(parents?.projects ?? []).join(', ') || 'none'}
Existing lists: ${(parents?.lists ?? []).join(', ') || 'none'}
Books already listed: ${(parents?.books ?? []).join(', ') || 'none'}

Transcript:
${transcript}`

  // Attempts, in order. Each is capped at 20s so the function always answers.
  // Every attempt is logged with its status and time (Supabase > Edge Functions > route > Logs).
  const ATTEMPTS = [
    { name: 'structured, no thinking', structured: true, noThinking: true },
    { name: 'structured', structured: true, noThinking: false },
    { name: 'plain json, no thinking', structured: false, noThinking: true },
  ]
  const timing: { attempt: string; status: number | string; ms: number }[] = []

  for (const a of ATTEMPTS) {
    const t0 = Date.now()
    let status: number | string = 'error'
    try {
      const res = await fetch(VENICE_URL, {
        method: 'POST',
        signal: AbortSignal.timeout(20_000),
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: MODEL,
          temperature: 0.2,
          max_tokens: 1500,
          messages: [
            { role: 'system', content: a.structured ? rules : `${rules}\n\nReply with JSON matching: ${JSON.stringify(SCHEMA)}` },
            { role: 'user', content: context },
          ],
          ...(a.structured && { response_format: { type: 'json_schema', json_schema: { name: 'filing', strict: true, schema: SCHEMA } } }),
          venice_parameters: a.noThinking
            ? { include_venice_system_prompt: false, disable_thinking: true, strip_thinking_response: true }
            : { include_venice_system_prompt: false },
        }),
      })
      status = res.status
      const body = await res.text()
      timing.push({ attempt: a.name, status, ms: Date.now() - t0 })
      console.log(JSON.stringify({ attempt: a.name, status, ms: Date.now() - t0, detail: res.ok ? undefined : body.slice(0, 300) }))
      // Out of credit or bad key: retrying with other settings won't help.
      if (res.status === 401 || res.status === 402) return json({ error: `Venice ${res.status}`, detail: body.slice(0, 300), timing }, 502)
      if (!res.ok) continue
      const content = String(JSON.parse(body).choices?.[0]?.message?.content ?? '')
      let items = parse(content)
      // Journal mode always files exactly one journal entry, with the whole recording as the original.
      if (journal) {
        const one = items.find((i) => i.kind === 'journal') ?? items[0]
        items = [{ ...(one ?? {}), kind: 'journal', title: 'Journal entry', body: one?.body || transcript.trim(), original: transcript.trim(),
          mood: one?.mood ?? null, parent: null, due: null, time: null, url: null, item_type: null, done: null, thought_kind: null, question: null } as Item]
      }
      return json({ items, model: MODEL, timing })
    } catch (e) {
      const why = (e as Error).name === 'TimeoutError' ? 'timeout' : (e as Error).message
      timing.push({ attempt: a.name, status: why, ms: Date.now() - t0 })
      console.log(JSON.stringify({ attempt: a.name, status: why, ms: Date.now() - t0 }))
    }
  }
  return json({ error: 'Gemma did not answer', detail: timing.map((t) => `${t.attempt}: ${t.status} in ${(t.ms / 1000).toFixed(1)}s`).join('; '), timing }, 502)
})
