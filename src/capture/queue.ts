import { db } from '../db'
import { supabase } from '../supabase'
import { getAudio, saveAudio } from './audioStore'
import type { Recording } from './recorder'

// Offline first: a capture is saved on the device (row + audio) before anything else.
// Transcription runs whenever there is a connection; rows sync to Supabase through PowerSync.

export async function saveCapture(userId: string, rec: Recording) {
  const id = crypto.randomUUID()
  await saveAudio(id, rec.blob)
  await db.execute(
    "INSERT INTO captures (id, user_id, created_at, status) VALUES (?, ?, ?, 'recorded')",
    [id, userId, new Date().toISOString()],
  )
  return id
}

async function transcribe(id: string) {
  const blob = await getAudio(id)
  if (!blob) return // recorded on another device; that device transcribes it
  const form = new FormData()
  form.append('file', blob, `${id}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`)
  const { data, error } = await supabase.functions.invoke<{ text: string }>('transcribe', { body: form })
  if (error || !data) throw new Error(await describe(error))
  await db.execute("UPDATE captures SET transcript = ?, status = 'transcribed' WHERE id = ?", [data.text, id])
  // Audio stays on the device for now; Journal (v1.5) uploads and keeps it.
}

// Turn a failed function call into one readable line (shown on You).
async function describe(error: unknown) {
  const ctx = (error as { context?: Response })?.context
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body = await ctx.json()
      return [body.error, body.detail].filter(Boolean).join(': ') || `HTTP ${ctx.status}`
    } catch {
      return `HTTP ${ctx.status}`
    }
  }
  return (error as Error)?.message ?? 'No transcript'
}

// Last transcription error, for the Captures list. Cleared on the next success.
let lastError: string | null = null
const listeners = new Set<(e: string | null) => void>()
const setError = (e: string | null) => {
  lastError = e
  listeners.forEach((l) => l(e))
}
export const onTranscribeError = (l: (e: string | null) => void) => {
  listeners.add(l)
  l(lastError)
  return () => listeners.delete(l)
}

let running: Promise<void> | null = null

/** Transcribe every capture still waiting. Safe to call often; runs one pass at a time. */
export function processQueue() {
  if (!navigator.onLine) return Promise.resolve()
  running ??= (async () => {
    try {
      const rows = await db.getAll<{ id: string }>(
        "SELECT id FROM captures WHERE status = 'recorded' ORDER BY created_at",
      )
      for (const r of rows) {
        try {
          await transcribe(r.id)
          setError(null)
        } catch (e) {
          setError((e as Error).message)
          console.warn('Transcription failed, will retry', e)
          break // likely offline or service down; try again on the next trigger
        }
      }
    } finally {
      running = null
    }
  })()
  return running
}

export function startQueue() {
  processQueue()
  window.addEventListener('online', processQueue)
  return () => window.removeEventListener('online', processQueue)
}
