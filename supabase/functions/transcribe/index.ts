// Supabase Edge Function: transcribe
// Receives one audio recording from the signed-in user and returns the text from Venice.
// The Venice key stays here (Supabase secret VENICE_API_KEY), never in the app.
// Supabase checks the user's sign-in token before this code runs (JWT verification on).

const VENICE_URL = 'https://api.venice.ai/api/v1/audio/transcriptions'
const MODEL = 'stt-xai-v1' // Private on Venice. $0.00003 per second.
const MAX_BYTES = 25 * 1024 * 1024

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  const key = Deno.env.get('VENICE_API_KEY')
  if (!key) return json({ error: 'VENICE_API_KEY is not set' }, 500)

  let file: File | null = null
  try {
    const form = await req.formData()
    const f = form.get('file')
    if (f instanceof File) file = f
  } catch {
    return json({ error: 'Send multipart form data with a "file" field' }, 400)
  }
  if (!file || file.size === 0) return json({ error: 'No audio' }, 400)
  if (file.size > MAX_BYTES) return json({ error: 'Recording too large' }, 413)

  const out = new FormData()
  out.append('file', file, file.name || 'audio.webm')
  out.append('model', MODEL)
  out.append('response_format', 'json')

  const res = await fetch(VENICE_URL, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: out })
  if (!res.ok) return json({ error: `Venice ${res.status}`, detail: (await res.text()).slice(0, 500) }, 502)

  const data = await res.json()
  return json({ text: String(data.text ?? '').trim(), model: MODEL })
})
