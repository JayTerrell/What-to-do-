// Supabase Edge Function: vault
// Labels one saved item at save time: reads the link (title, description, article text; YouTube via oEmbed),
// then Gemma (Venice, Private) sets format, topic, purpose, a clean title and 2-3 key points.
// Secrets (passwords, API keys) are flagged and never labeled or stored.
// Also looks up Words: {define: "reticent", sentence?} -> {definition, examples} (a plain definition and 1-2 example sentences).

const VENICE_URL = 'https://api.venice.ai/api/v1/chat/completions'
const MODEL = 'google-gemma-4-31b-it'
const FORMATS = ['video', 'social', 'article', 'prompt', 'list', 'note', 'code', 'research']
const PURPOSES = ['use', 'learn', 'explore', 'reflect']

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// --- Pure helpers (tested offline) ---------------------------------------------------------

/** Looks like a password, token or API key? Those never belong in the Vault. */
export function looksSecret(text: string) {
  const t = text.trim()
  if (/\b(password|passwd|api[_ -]?key|secret[_ -]?key|private[_ -]?key|access[_ -]?token|bearer)\b\s*[:=]/i.test(t)) return true
  if (/\b(sk|pk|rk)_(live|test)_[A-Za-z0-9]{12,}/.test(t)) return true // Stripe-style keys
  if (/\b(ghp|gho|github_pat|xox[abp])_[A-Za-z0-9_]{12,}/.test(t)) return true // GitHub / Slack tokens
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(t)) return true
  if (/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/.test(t)) return true // JWT
  return false
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&nbsp;/g, ' ')

/** Title, description, site and readable text from a page's HTML. */
export function readPage(html: string) {
  const meta = (name: string) => {
    const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']*)["']`, 'i'))
      ?? html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${name}["']`, 'i'))
    return m ? decode(m[1]).trim() : ''
  }
  const title = meta('og:title') || decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').trim()
  const description = meta('og:description') || meta('description')
  const site = meta('og:site_name')
  const body = (html.match(/<article[\s\S]*?<\/article>/i)?.[0] ?? html.match(/<body[\s\S]*<\/body>/i)?.[0] ?? '')
  const text = decode(body.replace(/<(script|style|nav|header|footer|aside|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 6000)
  return { title, description, site, text }
}

export const isYouTube = (url: string) => /(^|\.)(youtube\.com|youtu\.be)$/i.test(safeHost(url))
export const safeHost = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' } }

export function clean(raw: any, topics: string[]) {
  const pick = (v: unknown, list: string[], fallback: string) => (typeof v === 'string' && list.includes(v.toLowerCase()) ? v.toLowerCase() : fallback)
  const topic = typeof raw.topic === 'string' && raw.topic.trim() ? raw.topic.trim() : 'General'
  // Reuse an existing topic when only the case differs.
  const same = topics.find((t) => t.toLowerCase() === topic.toLowerCase())
  return {
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 160) : null,
    format: pick(raw.format, FORMATS, 'note'),
    topic: same ?? topic.slice(0, 40),
    purpose: pick(raw.purpose, PURPOSES, 'learn'),
    key_points: (Array.isArray(raw.key_points) ? raw.key_points : []).filter((p: unknown) => typeof p === 'string' && p.trim()).slice(0, 3).map((p: string) => p.trim()),
  }
}

const RULES = `You label one item someone saved to their personal knowledge Vault. Return JSON only.
- title: a short clear title (keep the original if it is good). No quotes around it.
- format: one of video, social, article, prompt, list, note, code, research.
- topic: one or two words (AI, Business, Design, Books, Music, Money, Vibe coding...). Reuse one of their existing topics when it fits.
- purpose: how it should come back to them. use = a tool or prompt for work they do; learn = something to study; explore = something to enjoy when in the mood (books, films, music, places); reflect = an idea about life to think about.
- key_points: 2 or 3 short points taken ONLY from the given content. If the content is just a title, give fewer points or none. Never invent.
Follow the examples of labels they corrected.`

const DEFINE_RULES = `You explain one English word or phrase to a reader who met it in a book. Return JSON only:
{"definition": "...", "examples": ["...", "..."]}
- definition: one short plain sentence, the meaning that fits their sentence if one is given. No part-of-speech labels, no etymology.
- examples: two short everyday sentences that use the word naturally, as someone might say it at work or with friends.`

/** Ask Gemma (Venice, Private) for JSON; tries structured output first, then plain. Null if it does not answer. */
async function gemma(key: string, system: string, content: string, maxTokens: number): Promise<Record<string, unknown> | { error: string } | null> {
  const t0 = Date.now()
  for (const structured of [true, false]) {
    try {
      const res = await fetch(VENICE_URL, {
        method: 'POST',
        signal: AbortSignal.timeout(25_000),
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
  const key = Deno.env.get('VENICE_API_KEY')
  if (!key) return json({ error: 'VENICE_API_KEY is not set' }, 500)
  const { url, text, why, topics = [], examples = [], define, sentence } = await req.json().catch(() => ({}))

  // Words: a definition and two example sentences.
  if (typeof define === 'string' && define.trim()) {
    const out = await gemma(key, DEFINE_RULES, `Word: ${define.trim().slice(0, 80)}\nTheir sentence: ${typeof sentence === 'string' ? sentence.slice(0, 400) : 'none'}`, 300)
    if (!out) return json({ error: 'Gemma did not answer' }, 502)
    if ('error' in out) return json(out, 502)
    const examples = Array.isArray(out.examples) ? out.examples.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, 2) : []
    return json({ definition: String(out.definition ?? '').trim(), examples })
  }
  if (looksSecret(`${url ?? ''} ${text ?? ''}`)) return json({ secret: true })

  // Read the link: YouTube oEmbed for videos, the page itself otherwise. Short time limits; labeling still works without it.
  let page = { title: '', description: '', site: '', text: '' }
  if (typeof url === 'string' && /^https?:\/\//.test(url)) {
    try {
      if (isYouTube(url)) {
        const o = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(6000) }).then((r) => r.json())
        page = { title: o.title ?? '', description: `YouTube video by ${o.author_name ?? 'unknown'}`, site: 'YouTube', text: '' }
      } else {
        const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LifeOS/1.0)', Accept: 'text/html' } })
        if ((r.headers.get('content-type') ?? '').includes('html')) page = readPage(await r.text())
      }
    } catch (e) {
      console.log(JSON.stringify({ fetch_failed: safeHost(url), why: String(e) }))
    }
  }

  const content = `Link: ${url ?? 'none'}
Site: ${page.site || safeHost(url ?? '') || 'none'}
Page title: ${page.title || 'unknown'}
Description: ${page.description || 'none'}
Their words: ${text ?? 'none'}
Why they saved it: ${why ?? 'not said'}
Page text: ${page.text || 'none'}

Existing topics: ${topics.join(', ') || 'none'}
Labels they corrected before: ${JSON.stringify(examples).slice(0, 2000)}`

  const out = await gemma(key, RULES, content, 700)
  if (!out) return json({ error: 'Gemma did not answer' }, 502)
  if ('error' in out) return json(out, 502)
  const labels = clean(out, topics)
  return json({ ...labels, title: labels.title || page.title || text || url, source: page.site || safeHost(url ?? '') || null })
})
