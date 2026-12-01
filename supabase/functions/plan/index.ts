// Supabase Edge Function: plan
// Proposes season goals (12 Week Year) with weekly tactics, from what is already in Life.
// Model: Gemma 4 31B on Venice (Private). Key: Supabase secret VENICE_API_KEY.

const VENICE_URL = 'https://api.venice.ai/api/v1/chat/completions'
const MODEL = 'google-gemma-4-31b-it'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const RULES = `You help a person pick goals for a 12-week season (the 12 Week Year method). Return JSON only.

Propose 2 to 4 goals drawn ONLY from what they already have (projects, intentions, areas with things due). Do not invent new life goals.
Each goal:
- title: a clear finish line reachable in 12 weeks, in plain words ("Kitchen set up, cooking 3 nights a week", "Out with people once a week").
- short: one or two lowercase-friendly words for status lines ("Kitchen", "social").
- link_kind: "project" or "intention" (what it comes from), link_name: that project or intention's exact name.
- tactics: 1 to 3 repeating weekly actions that drive it, each with per_week (1 to 7). Small and concrete ("Cook dinner at home" x3, "Buy 2 kitchen items" x1, "Text someone to make plans" x1).`

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['goals'],
  properties: {
    goals: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['title', 'short', 'link_kind', 'link_name', 'tactics'],
        properties: {
          title: { type: 'string' }, short: { type: 'string' },
          link_kind: { type: ['string', 'null'], enum: ['project', 'intention', null] }, link_name: { type: ['string', 'null'] },
          tactics: {
            type: 'array',
            items: { type: 'object', additionalProperties: false, required: ['title', 'per_week'], properties: { title: { type: 'string' }, per_week: { type: 'integer' } } },
          },
        },
      },
    },
  },
}

type Goal = { title: string; short: string; link_kind: string | null; link_name: string | null; tactics: { title: string; per_week: number }[] }

function parse(content: string): Goal[] {
  const text = content.replace(/<think>[\s\S]*?<\/think>/g, '')
  const data = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  return (Array.isArray(data.goals) ? data.goals : [])
    .filter((g: Goal) => typeof g.title === 'string' && g.title.trim())
    .slice(0, 4)
    .map((g: Goal) => ({
      title: g.title.trim(),
      short: (g.short || g.title).trim(),
      link_kind: g.link_kind === 'project' || g.link_kind === 'intention' ? g.link_kind : null,
      link_name: g.link_name?.trim() || null,
      tactics: (Array.isArray(g.tactics) ? g.tactics : [])
        .filter((t) => typeof t.title === 'string' && t.title.trim())
        .slice(0, 3)
        .map((t) => ({ title: t.title.trim(), per_week: Math.min(7, Math.max(1, Math.round(Number(t.per_week) || 1))) })),
    }))
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
  const key = Deno.env.get('VENICE_API_KEY')
  if (!key) return json({ error: 'VENICE_API_KEY is not set' }, 500)

  const { projects, intentions, areas } = await req.json().catch(() => ({}))
  const context = `Projects (with open tasks): ${JSON.stringify(projects ?? [])}
Intentions: ${JSON.stringify(intentions ?? [])}
Areas with things due: ${JSON.stringify(areas ?? [])}`

  const ATTEMPTS = [
    { name: 'structured, no thinking', structured: true, noThinking: true },
    { name: 'plain json, no thinking', structured: false, noThinking: true },
    { name: 'plain json', structured: false, noThinking: false },
  ]
  const timing: { attempt: string; status: number | string; ms: number }[] = []
  for (const a of ATTEMPTS) {
    const t0 = Date.now()
    try {
      const res = await fetch(VENICE_URL, {
        method: 'POST',
        signal: AbortSignal.timeout(25_000),
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: MODEL, temperature: 0.3, max_tokens: 1500,
          messages: [
            { role: 'system', content: a.structured ? RULES : `${RULES}\n\nReply with JSON matching: ${JSON.stringify(SCHEMA)}` },
            { role: 'user', content: context },
          ],
          ...(a.structured && { response_format: { type: 'json_schema', json_schema: { name: 'season', strict: true, schema: SCHEMA } } }),
          venice_parameters: a.noThinking ? { include_venice_system_prompt: false, disable_thinking: true, strip_thinking_response: true } : { include_venice_system_prompt: false },
        }),
      })
      const body = await res.text()
      timing.push({ attempt: a.name, status: res.status, ms: Date.now() - t0 })
      console.log(JSON.stringify({ attempt: a.name, status: res.status, ms: Date.now() - t0, detail: res.ok ? undefined : body.slice(0, 300) }))
      if (res.status === 401 || res.status === 402) return json({ error: `Venice ${res.status}`, detail: body.slice(0, 300), timing }, 502)
      if (!res.ok) continue
      return json({ goals: parse(String(JSON.parse(body).choices?.[0]?.message?.content ?? '')), model: MODEL, timing })
    } catch (e) {
      const why = (e as Error).name === 'TimeoutError' ? 'timeout' : (e as Error).message
      timing.push({ attempt: a.name, status: why, ms: Date.now() - t0 })
      console.log(JSON.stringify({ attempt: a.name, status: why, ms: Date.now() - t0 }))
    }
  }
  return json({ error: 'Gemma did not answer', detail: timing.map((t) => `${t.attempt}: ${t.status}`).join('; '), timing }, 502)
})
