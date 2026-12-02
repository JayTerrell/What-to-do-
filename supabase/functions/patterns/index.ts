// Supabase Edge Function: patterns
// Two small Gemma jobs (Venice, Private) for "What I noticed" and the monthly update. All numbers come from the app's rules.
//   {action: "tag", entries: [{id, text}], intentions: [...], topics: [...]}
//     -> {tags: [{id, themes: ["work", ...], intention: "Get out more" | null}]}
//   {action: "word", facts: [{id, title, draft}], headline?: "draft"}
//     -> {lines: {id: "sentence"}, headline: "sentence" | null}  (the app keeps a sentence only if every number survived)
// Deploy with "Verify JWT" ON.

const VENICE_URL = 'https://api.venice.ai/api/v1/chat/completions'
const MODEL = 'google-gemma-4-31b-it'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const TAG_RULES = `You tag journal entries and thoughts with their topics. Return JSON only:
{"tags": [{"id": "...", "themes": ["...", "..."], "intention": "..." or null}]}
- themes: 1 to 3 topics per entry, lowercase, 1 to 3 words each ("work", "sleep", "portfolio", "social life").
  Reuse a topic from the existing list whenever it fits, so the same thing always gets the same name.
  Name the subject, not the feeling: "work" not "work stress".
- intention: the title of one of their intentions, exactly as listed, only if the entry is clearly about it; else null.
- One tag object for every entry id given.`

const WORD_RULES = `You reword short observations about one person's own journal and thoughts, so they read naturally. Return JSON only:
{"lines": {"<id>": "..."}, "headline": "..." or null}
- Rewrite each draft as one or two plain sentences, speaking to them as "you".
- Keep every number exactly, written as digits. Do not add numbers, facts, causes or interpretations.
- Describe only. Never advise, suggest, diagnose or reassure.
- headline: only if a headline draft is given: one short sentence describing the overall shape of the period, from the facts given only.`

async function gemma(key: string, system: string, content: string, maxTokens: number) {
  const t0 = Date.now()
  for (const structured of [true, false]) {
    try {
      const res = await fetch(VENICE_URL, {
        method: 'POST', signal: AbortSignal.timeout(40_000),
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: MODEL, temperature: 0.2, max_tokens: maxTokens,
          messages: [{ role: 'system', content: system }, { role: 'user', content }],
          ...(structured
            ? { response_format: { type: 'json_object' }, venice_parameters: { include_venice_system_prompt: false, disable_thinking: true, strip_thinking_response: true } }
            : { venice_parameters: { include_venice_system_prompt: false } }),
        }),
      })
      const body = await res.text()
      console.log(JSON.stringify({ structured, status: res.status, ms: Date.now() - t0 }))
      if (res.status === 401 || res.status === 402) return { error: `Venice ${res.status}` }
      if (!res.ok) continue
      const c = String(JSON.parse(body).choices?.[0]?.message?.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '')
      return JSON.parse(c.slice(c.indexOf('{'), c.lastIndexOf('}') + 1))
    } catch (e) {
      console.log(JSON.stringify({ structured, error: String(e) }))
    }
  }
  return null
}

/** Clean the tags: known ids only, 1-3 short lowercase topics, intention only if it is one of theirs. */
export function cleanTags(raw: unknown, ids: string[], intentions: string[]) {
  const list = Array.isArray((raw as { tags?: unknown })?.tags) ? (raw as { tags: unknown[] }).tags : []
  const out: { id: string; themes: string[]; intention: string | null }[] = []
  for (const t of list as { id?: unknown; themes?: unknown; intention?: unknown }[]) {
    if (typeof t?.id !== 'string' || !ids.includes(t.id) || out.some((o) => o.id === t.id)) continue
    const themes = (Array.isArray(t.themes) ? t.themes : [])
      .filter((x): x is string => typeof x === 'string')
      .map((x) => x.trim().toLowerCase().replace(/[^a-z0-9 &'-]/g, '').replace(/\s+/g, ' '))
      .filter((x) => x && x.split(' ').length <= 3)
    out.push({ id: t.id, themes: [...new Set(themes)].slice(0, 3), intention: typeof t.intention === 'string' && intentions.includes(t.intention) ? t.intention : null })
  }
  return out
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
  const key = Deno.env.get('VENICE_API_KEY')
  if (!key) return json({ error: 'VENICE_API_KEY is not set' }, 500)
  const body = await req.json().catch(() => ({}))

  if (body.action === 'tag') {
    const entries = (Array.isArray(body.entries) ? body.entries : []).slice(0, 30)
      .filter((e: { id?: unknown; text?: unknown }) => typeof e?.id === 'string' && typeof e?.text === 'string')
    const intentions: string[] = (Array.isArray(body.intentions) ? body.intentions : []).filter((x: unknown) => typeof x === 'string').slice(0, 30)
    const topics: string[] = (Array.isArray(body.topics) ? body.topics : []).filter((x: unknown) => typeof x === 'string').slice(0, 80)
    if (!entries.length) return json({ tags: [] })
    const content = `Existing topics: ${topics.join(', ') || 'none yet'}
Their intentions: ${intentions.join(' | ') || 'none'}

Entries:
${entries.map((e: { id: string; text: string }) => `[${e.id}] ${e.text.slice(0, 1200)}`).join('\n\n')}`
    const out = await gemma(key, TAG_RULES, content, 1500)
    if (!out || out.error) return json({ error: out?.error ?? 'Gemma did not answer' }, 502)
    return json({ tags: cleanTags(out, entries.map((e: { id: string }) => e.id), intentions) })
  }

  if (body.action === 'word') {
    const facts = (Array.isArray(body.facts) ? body.facts : []).slice(0, 12)
      .filter((f: { id?: unknown; draft?: unknown }) => typeof f?.id === 'string' && typeof f?.draft === 'string')
    const content = `${facts.map((f: { id: string; title?: string; draft: string }) => `[${f.id}] ${f.title ?? ''}: ${f.draft}`).join('\n')}
${typeof body.headline === 'string' ? `\nHeadline draft: ${body.headline}` : '\nNo headline.'}`
    const out = await gemma(key, WORD_RULES, content, 1200)
    if (!out || out.error) return json({ error: out?.error ?? 'Gemma did not answer' }, 502)
    const lines: Record<string, string> = {}
    for (const f of facts) { const l = out.lines?.[f.id]; if (typeof l === 'string') lines[f.id] = l.trim().slice(0, 300) }
    return json({ lines, headline: typeof body.headline === 'string' && typeof out.headline === 'string' ? out.headline.trim().slice(0, 200) : null })
  }

  return json({ error: 'action must be "tag" or "word"' }, 400)
})
