// Supabase Edge Function: push
// Reminders by web push. Two actions:
//   {action: "key"}  -> the public push key (created and stored on first use; the private key never leaves the database)
//   {action: "tick"} -> called every 5 minutes by pg_cron; sends whatever is due, each reminder once
// Deploy with "Verify JWT" OFF (the timer has no sign-in). Both actions are safe to call: "tick" only sends
// reminders that are due and not yet sent. Uses the built-in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// ---------------------------------------------------------------------------
// Reminder rules (pure; tested with a mocked clock). Times are local to the person.

export type Item = { id: string; title: string; due: string; time: string | null }
export type State = {
  day: string // local YYYY-MM-DD
  minutes: number // local minutes since midnight
  weekday: number // 0 = Sunday
  morning: string // "08:00"
  checkin: string | null // "21:00" or null = off
  items: Item[] // open actions and project tasks with a day
  journaledToday: boolean
  sundayPlanNeeded: boolean
  shuffleToday: boolean // a Vault shuffle day and the Vault has something in it
  words: string[] // today's words (the daily two)
  wordsOpen: number // of those, not answered yet today
  patterns: string | null // "What I noticed is ready." on the day a new update is due
  sentToday: number
}
export type Reminder = { key: string; title: string; body: string; url: string }

export const MAX_PER_DAY = 5
export const WINDOW = 20 // minutes a reminder stays sendable after its time (the timer runs every 5)
const FINAL_AT = '18:00'
const SUNDAY_AT = '18:00'
const SHUFFLE_AT = '20:00' // only when the evening check-in is off
const BEFORE_TIMED = 10

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const clock = (t: string) => { const h = Number(t.slice(0, 2)); const m = t.slice(3, 5); return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}` }
const addDays = (day: string, n: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const due = (at: number, now: number) => now >= at && now - at < WINDOW

export function plan(s: State): Reminder[] {
  const out: Reminder[] = []
  const open = s.items.filter((i) => i.due <= addDays(s.day, 7))
  const today = open.filter((i) => i.due <= s.day) // includes carried-over: nothing is ever overdue
  // Rank like Focus: nearest deadline first (carried items count as due by end of today).
  const deadline = (i: Item) => (i.due < s.day ? `${s.day}T23:59` : `${i.due}T${i.time ?? '23:59'}`)
  const ranked = [...open].sort((a, b) => deadline(a).localeCompare(deadline(b)))

  // Morning summary: the count for today, the Focus top 3, then today's words.
  // On the day a Patterns update is ready, one more line.
  if (due(mins(s.morning), s.minutes) && (ranked.length || s.words.length || s.patterns)) {
    const n = today.length
    const lines = [ranked.slice(0, 3).map((i) => i.title).join(' · '), s.words.length ? `Words: ${s.words.join(', ')}` : '', s.patterns ?? '']
    const only = !ranked.length && !s.words.length
    out.push({
      key: `morning:${s.day}`,
      title: only ? s.patterns! : !ranked.length ? "Today's words" : n === 0 ? 'Nothing due today' : n === 1 ? 'One thing today' : `${n} things today`,
      body: (only ? ['Tap to read it.'] : lines).filter(Boolean).join('\n'),
      url: only ? (s.patterns!.startsWith('Your') ? '/patterns?monthly' : '/patterns') : '/',
    })
  }
  // Timed items: 10 minutes before.
  for (const i of open.filter((x) => x.due === s.day && x.time)) {
    const at = Math.max(0, mins(i.time!) - BEFORE_TIMED)
    if (due(at, s.minutes)) out.push({ key: `timed:${i.id}:${s.day}`, title: i.title, body: `At ${clock(i.time!)}`, url: '/' })
  }
  // Final hours: one nudge at 6 PM for what is still open today without a time.
  const left = today.filter((i) => !i.time || i.due < s.day)
  if (due(mins(FINAL_AT), s.minutes) && left.length) {
    out.push({ key: `final:${s.day}`, title: left.length === 1 ? 'Still open today' : `${left.length} still open today`, body: left.slice(0, 3).map((i) => i.title).join(' · '), url: '/' })
  }
  // Evening check-in, unless you already journaled today.
  // On shuffle days the Vault shuffle rides along with it, and so do today's words (one notification, not two).
  if (s.checkin && !s.journaledToday && due(mins(s.checkin), s.minutes)) {
    const extra = [s.shuffleToday && "tonight's shuffle", s.wordsOpen > 0 && "today's words"].filter(Boolean).join(' and ')
    out.push(extra
      ? { key: `checkin:${s.day}`, title: "How'd today go?", body: `Plus ${extra}.`, url: '/mind' }
      : { key: `checkin:${s.day}`, title: "How'd today go?", body: 'Tap to add a journal entry.', url: '/capture?journal=1' })
  } else if (s.shuffleToday && due(mins(s.checkin ?? SHUFFLE_AT), s.minutes)) {
    out.push({ key: `shuffle:${s.day}`, title: "Tonight's shuffle", body: 'A few things from your Vault.', url: '/mind' })
  }
  // Sunday plan, if a season is running and next week is not planned yet.
  if (s.weekday === 0 && s.sundayPlanNeeded && due(mins(SUNDAY_AT), s.minutes)) {
    out.push({ key: `sunday:${s.day}`, title: 'Sunday plan', body: "Score this week and pick next week's tactics.", url: '/season?plan=1' })
  }
  return out.slice(0, Math.max(0, MAX_PER_DAY - s.sentToday))
}

/** Today's words: copy of src/words/rules.ts todaysWords (keep in step). Two a day, oldest first, 5 days each. */
export type Word = { id: string; title: string; created_at: string; word_status: string | null; word_since: string | null; used_on: string | null }
export function todaysWords(words: Word[], day: string) {
  const days = (from: string) => Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000)
  return words
    .filter((w) => ((w.word_status ?? 'queue') === 'queue' && !(w.word_since && days(w.word_since) >= 5)) || (w.word_status === 'used' && w.used_on === day))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .slice(0, 2)
}

/** "What I noticed" is ready every other Monday from Nov 16 (two-week windows from Nov 2); the monthly update on the 1st. */
export function patternsDue(day: string): 'noticed' | 'monthly' | null {
  const days = Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse('2026-11-02T12:00:00Z')) / 86_400_000)
  if (day.endsWith('-01')) return 'monthly'
  return days >= 14 && days % 14 === 0 ? 'noticed' : null
}

/** Local day, minutes and weekday for a time zone. */
export function localNow(date: Date, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
  }).formatToParts(date).map((x) => [x.type, x.value]))
  return {
    day: `${p.year}-${p.month}-${p.day}`,
    minutes: Number(p.hour) * 60 + Number(p.minute),
    weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday),
  }
}

// ---------------------------------------------------------------------------

async function keys(sb: any, webpush: any) {
  const { data } = await sb.from('push_config').select('public_key, private_key').eq('id', 1).maybeSingle()
  if (data) return data
  const k = webpush.generateVAPIDKeys()
  await sb.from('push_config').upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey })
  const { data: saved } = await sb.from('push_config').select('public_key, private_key').eq('id', 1).single()
  return saved
}

async function tick(sb: any, webpush: any) {
  const now = new Date()
  const { data: people } = await sb.from('profile').select('id, tz, morning_time, checkin, shuffle_midweek').eq('reminders_on', 1)
  let sent = 0
  for (const p of people ?? []) {
    const L = localNow(now, p.tz || 'UTC')
    const [{ data: subs }, { data: items }, { data: journal }, { data: seasons }, { data: sentRows }] = await Promise.all([
      sb.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', p.id),
      sb.from('entries').select('id, title, due, time, kind, item_type').eq('user_id', p.id).eq('done', 0).not('due', 'is', null).in('kind', ['action', 'project_item']),
      sb.from('entries').select('created_at').eq('user_id', p.id).eq('kind', 'journal').gte('created_at', new Date(now.getTime() - 36 * 3_600_000).toISOString()),
      sb.from('seasons').select('id, start').eq('user_id', p.id).is('ended_at', null),
      sb.from('sent_reminders').select('key').eq('user_id', p.id).gte('sent_at', new Date(now.getTime() - 36 * 3_600_000).toISOString()),
    ])
    const { data: wordRows } = await sb.from('entries').select('id, title, created_at, word_status, word_since, word_answered, done_at').eq('user_id', p.id).eq('kind', 'word').in('word_status', ['queue', 'used'])
    const words = todaysWords((wordRows ?? []).map((w: any) => ({ ...w, used_on: w.done_at ? localNow(new Date(w.done_at), p.tz || 'UTC').day : null })), L.day)
    // A Patterns line only if there were journal entries or thoughts in the period it covers.
    const pd = patternsDue(L.day)
    let patterns: string | null = null
    if (pd) {
      const from = pd === 'monthly' ? new Date(now.getTime() - 32 * 86_400_000) : new Date(now.getTime() - 15 * 86_400_000)
      const { data: wrote } = await sb.from('entries').select('id').eq('user_id', p.id).in('kind', ['journal', 'thought']).gte('created_at', from.toISOString()).limit(1)
      const month = new Date(`${addDays(L.day, -1)}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' })
      if (wrote?.length) patterns = pd === 'monthly' ? `Your ${month} update is ready.` : 'What I noticed is ready.'
    }
    const midweek = p.shuffle_midweek || '3'
    let shuffleToday = false
    if (midweek !== 'off' && (L.weekday === 6 || String(L.weekday) === midweek)) {
      const { data: vault } = await sb.from('entries').select('id').eq('user_id', p.id).eq('kind', 'vault').eq('hidden', 0).limit(1)
      shuffleToday = !!vault?.length
    }
    if (!subs?.length) continue
    const nextMonday = addDays(L.day, 1)
    const season = (seasons ?? []).sort((a: any, b: any) => b.start.localeCompare(a.start))[0]
    let sundayPlanNeeded = false
    if (season && L.weekday === 0) {
      const week = Math.round((Date.parse(`${nextMonday}T12:00:00Z`) - Date.parse(`${season.start}T12:00:00Z`)) / (7 * 86_400_000)) + 1
      const { data: planned } = await sb.from('tactic_weeks').select('id').eq('user_id', p.id).eq('week', nextMonday).limit(1)
      sundayPlanNeeded = week >= 1 && week <= 12 && !planned?.length
    }
    const state: State = {
      day: L.day, minutes: L.minutes, weekday: L.weekday, morning: p.morning_time || '08:00', checkin: p.checkin,
      items: (items ?? []).filter((i: any) => i.kind === 'action' || (i.item_type ?? 'task') === 'task'),
      journaledToday: (journal ?? []).some((j: any) => localNow(new Date(j.created_at), p.tz || 'UTC').day === L.day),
      sundayPlanNeeded,
      shuffleToday,
      words: words.filter((w: any) => w.word_status !== 'used').map((w) => w.title),
      patterns,
      wordsOpen: words.filter((w: any) => w.word_status !== 'used' && w.word_answered !== L.day).length,
      sentToday: (sentRows ?? []).filter((r: any) => r.key.endsWith(`:${L.day}`)).length,
    }
    for (const r of plan(state)) {
      // Claim the reminder first so two overlapping runs can never send it twice.
      const { data: claimed } = await sb.from('sent_reminders').upsert({ user_id: p.id, key: r.key }, { onConflict: 'user_id,key', ignoreDuplicates: true }).select('key')
      if (!claimed?.length) continue
      for (const s of subs) {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: r.title, body: r.body, url: r.url, tag: r.key }))
          sent++
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode
          if (code === 404 || code === 410) await sb.from('push_subscriptions').delete().eq('id', s.id) // phone unsubscribed
          console.log(JSON.stringify({ push_error: code ?? String(e) }))
        }
      }
    }
  }
  return sent
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const { action } = await req.json().catch(() => ({ action: null }))
  const { createClient } = await import('npm:@supabase/supabase-js@2')
  const webpush = (await import('npm:web-push@3.6.7')).default
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const k = await keys(sb, webpush)
  if (action === 'key') return json({ publicKey: k.public_key })
  if (action === 'tick') {
    webpush.setVapidDetails('https://what-to-do-one-tau.vercel.app', k.public_key, k.private_key)
    const sent = await tick(sb, webpush)
    console.log(JSON.stringify({ tick: new Date().toISOString(), sent }))
    return json({ sent })
  }
  return json({ error: 'action must be "key" or "tick"' }, 400)
})
