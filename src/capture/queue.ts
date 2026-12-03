import { db } from '../db'
import { supabase } from '../supabase'
import { audioKeys, deleteAudio, getAudio, saveAudio } from './audioStore'
import type { Proposed } from './kinds'
import type { Recording } from './recorder'
import { labelWaiting } from '../vault/data'
import { defineWaiting } from '../words/data'

// Offline first: a capture is saved on the device (row + audio) before anything else.
// Transcription runs whenever there is a connection; rows sync to Supabase through PowerSync.

export async function saveCapture(userId: string, rec: Recording, mode: 'journal' | null = null) {
  const id = crypto.randomUUID()
  await saveAudio(id, rec.blob)
  await db.execute(
    "INSERT INTO captures (id, user_id, created_at, status, mode) VALUES (?, ?, ?, 'recorded', ?)",
    [id, userId, new Date().toISOString(), mode],
  )
  return id
}

/** Typed capture (computer search box): no audio, so it starts at the words and goes straight to sorting. */
export async function saveTypedCapture(userId: string, text: string, mode: 'journal' | null = null) {
  const id = crypto.randomUUID()
  await db.execute(
    "INSERT INTO captures (id, user_id, created_at, status, transcript, mode) VALUES (?, ?, ?, 'transcribed', ?, ?)",
    [id, userId, new Date().toISOString(), text, mode],
  )
  return id
}

class Skip extends Error {}

export async function speechToText(blob: Blob, name: string) {
  const form = new FormData()
  form.append('file', blob, `${name}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`)
  const { data, error } = await supabase.functions.invoke<{ text: string }>('transcribe', { body: form, timeout: 60_000 })
  if (error || !data) throw new Error(await describe(error))
  return data.text
}

async function transcribe(id: string) {
  const blob = await getAudio(id)
  if (!blob) throw new Skip() // recorded on another device; that device transcribes it
  const text = await speechToText(blob, id)
  await db.execute("UPDATE captures SET transcript = ?, status = 'transcribed' WHERE id = ? AND status = 'recorded'", [text, id])
  await deleteAudio(id).catch(() => {}) // audio is never kept once the words exist
}

/**
 * "Add more": transcribe the new piece now and append it; sorting starts over on the full text.
 * Add more needs a connection, so this audio is never stored.
 */
export async function appendToCapture(id: string, rec: Recording) {
  const text = await speechToText(rec.blob, `${id}-${Date.now()}`)
  const row = await db.getOptional<{ transcript: string | null }>('SELECT transcript FROM captures WHERE id = ?', [id])
  const joined = [row?.transcript?.trim(), text.trim()].filter(Boolean).join(' ')
  await setTranscript(id, joined)
}

/** Edit or extend the words: clears the old sort and queues a new one. */
export async function setTranscript(id: string, text: string) {
  await db.execute("UPDATE captures SET transcript = ?, proposal = NULL, status = 'transcribed' WHERE id = ?", [text, id])
  // The words screen starts the new sort; it watches this capture.
}

/** Delete a capture everywhere, including its audio on this device. */
export async function deleteCapture(id: string) {
  await db.execute('DELETE FROM captures WHERE id = ?', [id])
  await deleteAudio(id).catch(() => {})
}

// Ask Gemma to split a transcript into proposed items; the proposal waits on the capture for review.
async function route(id: string) {
  const row = await db.getOptional<{ transcript: string; mode: string | null }>('SELECT transcript, mode FROM captures WHERE id = ?', [id])
  if (!row) return
  const names = (kind: string) =>
    db.getAll<{ parent: string }>('SELECT DISTINCT parent FROM entries WHERE kind = ? AND parent IS NOT NULL', [kind])
      .then((r) => r.map((x) => x.parent))
  const [areas, projectItems, projects, lists, books] = await Promise.all([
    names('action'),
    names('project_item'),
    db.getAll<{ title: string }>("SELECT title FROM entries WHERE kind = 'project'").then((r) => r.map((x) => x.title)),
    names('list_item'),
    db.getAll<{ title: string }>("SELECT title FROM entries WHERE kind = 'list_item' AND lower(parent) = 'books'").then((r) => r.map((x) => x.title)),
  ])
  const today = new Date().toLocaleDateString('en-CA') + ' (' + new Date().toLocaleDateString('en-US', { weekday: 'long' }) + ')'
  const { data, error } = await supabase.functions.invoke<{ items: Proposed[] }>('route', {
    body: { transcript: row.transcript ?? '', mode: row.mode, today, now: new Date().toTimeString().slice(0, 5), parents: { areas, projects: [...new Set([...projects, ...projectItems])], lists, books } },
    timeout: 75_000, // the function itself gives up after 3 x 20s
  })
  if (error || !data) throw new Error(await describe(error))
  // Only keep the sort if the words did not change while Gemma was working.
  await db.execute(
    "UPDATE captures SET proposal = ?, status = 'routed' WHERE id = ? AND status = 'transcribed' AND IFNULL(transcript, '') = ?",
    [JSON.stringify(data.items), id, row.transcript ?? ''],
  )
}

// Turn a failed function call into one readable line (shown on You).
async function describe(error: unknown) {
  const ctx = (error as { context?: Response | Error })?.context
  // No reply at all: say why (timeout vs. network/crash) instead of a generic line.
  if (ctx instanceof Error) {
    return ctx.name === 'AbortError' || /abort|timeout/i.test(ctx.message)
      ? 'No reply in time (the server function is too slow or stuck)'
      : `No reply from the server function (${ctx.message})`
  }
  if (ctx && typeof ctx.json === 'function') {
    try {
      const res = ctx as Response
      const body = await res.json()
      return [body.error, body.detail].filter(Boolean).join(': ') || `HTTP ${res.status}`
    } catch {
      return `HTTP ${(ctx as Response).status}`
    }
  }
  return (error as Error)?.message ?? 'No transcript'
}

/** File a reviewed capture: one entry per proposed item, all saved on the device first. */
export async function fileCapture(captureId: string, userId: string, items: Proposed[]): Promise<string[]> {
  const filed: string[] = [] // ids of what was added (it glows on Today)
  const now = new Date().toISOString()
  const today = new Date().toLocaleDateString('en-CA')
  await db.writeTransaction(async (tx) => {
    for (const i of items) {
      const time = i.kind === 'action' ? (i.time ?? null) : null
      const due = i.kind === 'action' ? (i.due ?? (time ? today : null)) : null // a time with no day means today
      const itemType = i.kind === 'project_item' ? (i.item_type ?? 'task') : null
      const mind = i.kind === 'thought' || i.kind === 'journal'
      const original = mind ? (i.original ?? null) : null
      const mood = mind && typeof i.mood === 'number' ? i.mood : null
      const thoughtKind = i.kind === 'thought' ? (i.thought_kind ?? 'observation') : null
      const done = i.kind === 'list_item' && i.done ? 1 : 0
      if (i.kind === 'word') {
        // Saying a word you already have adds no copy.
        if (await tx.getOptional("SELECT id FROM entries WHERE kind = 'word' AND lower(title) = lower(?)", [i.title])) continue
        const wid = crypto.randomUUID()
        await tx.execute(
          "INSERT INTO entries (id, user_id, capture_id, created_at, kind, title, parent, original, purpose, word_status, done, starred, hidden, labels_fixed) VALUES (?, ?, ?, ?, 'word', ?, ?, ?, 'learn', 'queue', 0, 0, 0, 0)",
          [wid, userId, captureId, now, i.title, i.parent, i.original ?? null],
        )
        filed.push(wid)
        continue
      }
      // Saying the same list item again (e.g. "finished Dune") updates it instead of adding a copy.
      if (i.kind === 'list_item' && i.parent) {
        const same = await tx.getOptional<{ id: string }>(
          "SELECT id FROM entries WHERE kind = 'list_item' AND lower(parent) = lower(?) AND lower(title) = lower(?)", [i.parent, i.title])
        if (same) {
          await tx.execute('UPDATE entries SET done = ?, done_at = ? WHERE id = ?', [done, done ? now : null, same.id])
          continue
        }
      }
      const id = crypto.randomUUID()
      await tx.execute(
        'INSERT INTO entries (id, user_id, capture_id, created_at, kind, title, body, parent, due, time, url, item_type, done, done_at, original, mood, thought_kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [id, userId, captureId, now, i.kind, i.title, i.body, i.parent, due, time, i.url, itemType, done, done ? now : null, original, mood, thoughtKind],
      )
      filed.push(id)
    }
    await tx.execute("UPDATE captures SET status = 'filed' WHERE id = ?", [captureId])
  })
  void labelWaiting() // anything filed to the Vault gets its labels and key points
  void defineWaiting() // and words their definitions
  return filed
}

// ---------------------------------------------------------------------------
// Jobs. Every step is a per-capture job: the same capture is never processed twice at once,
// and the capture on screen is handled immediately, never behind older captures.

const inflight = new Map<string, Promise<void>>()
const once = (key: string, fn: () => Promise<void>) => {
  let p = inflight.get(key)
  if (!p) {
    p = fn().finally(() => inflight.delete(key))
    inflight.set(key, p)
  }
  return p
}

// Last background failure, for the line on You. Screens showing one capture use that capture's own error.
let lastError: string | null = null
const listeners = new Set<(e: string | null) => void>()
const report = (e: string | null) => {
  lastError = e
  listeners.forEach((l) => l(e))
}
export const onQueueError = (l: (e: string | null) => void) => {
  listeners.add(l)
  l(lastError)
  return () => listeners.delete(l)
}

/**
 * Sort one capture now (Gemma). Resolves when its proposal is saved.
 * Keyed by the words too: after an edit, a new sort starts instead of joining the stale one.
 */
export async function sortNow(id: string) {
  const row = await db.getOptional<{ transcript: string | null }>('SELECT transcript FROM captures WHERE id = ?', [id])
  return once(`sort:${id}:${row?.transcript ?? ''}`, () => route(id))
}

/** Transcribe one capture now, then sort it. */
export const transcribeNow = (id: string) =>
  once(`text:${id}`, async () => {
    await transcribe(id)
    void sortNow(id).catch(() => {}) // the screen shows its own sorting error
  })

/** Run `fn` over `ids`, at most `n` at a time. Returns the first error message, if any. */
async function pool(ids: string[], n: number, fn: (id: string) => Promise<void>) {
  let i = 0
  let failed: string | null = null
  const worker = async () => {
    while (i < ids.length) {
      const id = ids[i++]
      try {
        await fn(id)
      } catch (e) {
        if (!(e instanceof Skip)) failed ??= (e as Error).message
      }
    }
  }
  await Promise.all(Array.from({ length: n }, worker))
  return failed
}

let sweeping: Promise<void> | null = null

/**
 * Background sweep for leftovers (recorded offline, app closed mid-way). Two at a time, newest first.
 * Safe to call often (app start, reconnect, opening You).
 */
export function processQueue() {
  if (!navigator.onLine) return Promise.resolve()
  sweeping ??= (async () => {
    try {
      const ids = (status: string) =>
        db.getAll<{ id: string }>('SELECT id FROM captures WHERE status = ? ORDER BY created_at DESC', [status]).then((r) => r.map((x) => x.id))
      const t = await pool(await ids('recorded'), 2, (id) => once(`text:${id}`, () => transcribe(id)))
      const s = await pool(await ids('transcribed'), 2, sortNow)
      report(t ? `Transcribing: ${t}` : s ? `Sorting: ${s}` : null)
      await labelWaiting()
      await defineWaiting()
    } finally {
      sweeping = null
    }
  })()
  return sweeping
}

/** Delete any recording that is no longer waiting to be transcribed (including audio kept by older versions). */
export async function sweepAudio() {
  const waiting = new Set(
    (await db.getAll<{ id: string }>("SELECT id FROM captures WHERE status = 'recorded'")).map((r) => r.id),
  )
  for (const key of await audioKeys()) {
    const id = key.split('#')[0]
    if (!waiting.has(id) || key.includes('#')) await deleteAudio(key)
  }
}

export function startQueue() {
  sweepAudio().catch(() => {})
  processQueue()
  window.addEventListener('online', processQueue)
  return () => window.removeEventListener('online', processQueue)
}
