import { db } from '../db'
import { supabase } from '../supabase'
import { getAudio, saveAudio } from './audioStore'
import type { Proposed } from './kinds'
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

class Skip extends Error {}

async function transcribe(id: string) {
  const blob = await getAudio(id)
  if (!blob) throw new Skip() // recorded on another device; that device transcribes it
  const form = new FormData()
  form.append('file', blob, `${id}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`)
  const { data, error } = await supabase.functions.invoke<{ text: string }>('transcribe', { body: form, timeout: 60_000 })
  if (error || !data) throw new Error(await describe(error))
  await db.execute("UPDATE captures SET transcript = ?, status = 'transcribed' WHERE id = ?", [data.text, id])
  // Audio stays on the device for now; Journal (v1.5) uploads and keeps it.
}

// Ask Gemma to split a transcript into proposed items; the proposal waits on the capture for review.
async function route(id: string) {
  const row = await db.getOptional<{ transcript: string }>('SELECT transcript FROM captures WHERE id = ?', [id])
  if (!row) return
  const names = (kind: string) =>
    db.getAll<{ parent: string }>('SELECT DISTINCT parent FROM entries WHERE kind = ? AND parent IS NOT NULL', [kind])
      .then((r) => r.map((x) => x.parent))
  const [areas, projectItems, projects, lists] = await Promise.all([
    names('action'),
    names('project_item'),
    db.getAll<{ title: string }>("SELECT title FROM entries WHERE kind = 'project'").then((r) => r.map((x) => x.title)),
    names('list_item'),
  ])
  const today = new Date().toLocaleDateString('en-CA') + ' (' + new Date().toLocaleDateString('en-US', { weekday: 'long' }) + ')'
  const { data, error } = await supabase.functions.invoke<{ items: Proposed[] }>('route', {
    body: { transcript: row.transcript ?? '', today, parents: { areas, projects: [...new Set([...projects, ...projectItems])], lists } },
    timeout: 90_000,
  })
  if (error || !data) throw new Error(await describe(error))
  await db.execute("UPDATE captures SET proposal = ?, status = 'routed' WHERE id = ?", [JSON.stringify(data.items), id])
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

/** File a reviewed capture: one entry per proposed item, all saved on the device first. */
export async function fileCapture(captureId: string, userId: string, items: Proposed[]) {
  const now = new Date().toISOString()
  await db.writeTransaction(async (tx) => {
    for (const i of items) {
      await tx.execute(
        'INSERT INTO entries (id, user_id, capture_id, created_at, kind, title, body, parent, due, url, done) VALUES (uuid(), ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)',
        [userId, captureId, now, i.kind, i.title, i.body, i.parent, i.due, i.url],
      )
    }
    await tx.execute("UPDATE captures SET status = 'filed' WHERE id = ?", [captureId])
  })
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

/**
 * Two passes so a slow AI step never holds up the words:
 * 1. transcribe every recorded capture, 2. route every transcribed one.
 * Safe to call often; one run at a time; stops a pass at the first failure and retries on the next trigger.
 */
export function processQueue() {
  if (!navigator.onLine) return Promise.resolve()
  running ??= (async () => {
    try {
      const pass = async (status: string, step: (id: string) => Promise<void>) => {
        const rows = await db.getAll<{ id: string }>('SELECT id FROM captures WHERE status = ? ORDER BY created_at DESC', [status])
        for (const r of rows) {
          try {
            await step(r.id)
            setError(null)
          } catch (e) {
            if (e instanceof Skip) continue
            setError((e as Error).message)
            console.warn(`Capture ${status} step failed, will retry`, e)
            return
          }
        }
      }
      await pass('recorded', transcribe)
      await pass('transcribed', route)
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
