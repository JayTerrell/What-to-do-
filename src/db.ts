import { PowerSyncDatabase, Schema, Table, column } from '@powersync/web'

// Foundations sync-test table (0001). No longer shown in the app; kept so its sync stream stays valid.
const items = new Table({
  user_id: column.text,
  text: column.text,
  done: column.integer,
  created_at: column.text,
})

// Mic captures (supabase/migrations/0002_captures.sql). Audio stays on the device (src/capture/audioStore.ts).
const captures = new Table({
  user_id: column.text,
  created_at: column.text,
  status: column.text, // recorded -> transcribed -> routed -> filed
  transcript: column.text,
  proposal: column.text, // JSON Proposed[] from the route function, shown on the review screen
  mode: column.text, // 'journal' = the whole recording is one journal entry
})

// Everything filed from the review screen (supabase/migrations/0003_entries.sql). See src/capture/kinds.ts.
const entries = new Table(
  {
    user_id: column.text,
    capture_id: column.text,
    created_at: column.text,
    kind: column.text,
    title: column.text,
    body: column.text,
    parent: column.text,
    due: column.text, // YYYY-MM-DD
    time: column.text, // HH:MM, for "at a time" actions
    url: column.text,
    done: column.integer,
    done_at: column.text, // when it was checked off (Today keeps it crossed out until tomorrow)
    item_type: column.text, // project items: task (default) | idea | note
    opened_at: column.text, // projects: when you last opened it ("Added since your last visit")
    original: column.text, // thoughts and journal: your exact words for this item ("Show original")
    mood: column.integer, // thoughts and journal: -2..2, scored at save time (Patterns needs a baseline)
    thought_kind: column.text, // observation | realization | frustration | worry | idea | plan
    // Vault (0010)
    format: column.text, // video | social | article | prompt | list | note | code | research (null = not labeled yet)
    topic: column.text,
    purpose: column.text, // use | learn | explore | reflect
    key_points: column.text, // JSON array
    why: column.text,
    starred: column.integer,
    hidden: column.integer, // "Not useful"
    pinned_to: column.text, // entry id of a task or project
    labels_fixed: column.integer,
    shuffled_on: column.text, // day it was last in the Vault shuffle (0011)
    // Words (0012)
    word_status: column.text, // queue | learning | used | dropped
    word_since: column.text, // day it first came up in the daily two
    word_answered: column.text, // day you last tapped "Not yet"
    // Patterns (0014)
    themes: column.text, // journal and thoughts: JSON array of topics, set by the patterns function
    about_intention: column.text, // title of the intention it is about, if any
  },
  { indexes: { kind: ['kind'] } },
)

// Rhythm and payday (supabase/migrations/0005_profile.sql). One row, id = user id. See src/profile/.
const profile = new Table({
  name: column.text,
  work_days: column.text,
  work_start: column.text,
  work_end: column.text,
  checkin: column.text,
  pay_cadence: column.text,
  pay_next: column.text,
  pay_days: column.text,
  onboarded_at: column.text,
  reminders_on: column.integer, // 1 = send reminders (0009)
  morning_time: column.text, // morning summary, "08:00"
  tz: column.text, // your time zone, so the server sends at your local times
  shuffle_midweek: column.text, // Vault shuffle: Saturday plus '2' | '3' | '4', or 'off' (0011)
})

// Seasons (supabase/migrations/0007_seasons.sql). See src/season/.
const seasons = new Table({ user_id: column.text, created_at: column.text, start: column.text, ended_at: column.text })
const goals = new Table({
  user_id: column.text, season_id: column.text, created_at: column.text, title: column.text, short: column.text,
  link_kind: column.text, link_name: column.text, position: column.integer,
})
const tactics = new Table({
  user_id: column.text, goal_id: column.text, created_at: column.text, title: column.text, per_week: column.integer,
  start_week: column.text, end_week: column.text,
})
const tactic_weeks = new Table({ user_id: column.text, tactic_id: column.text, week: column.text, planned: column.integer })
const tactic_logs = new Table({ user_id: column.text, tactic_id: column.text, week: column.text, done_at: column.text })

// Chat (supabase/migrations/0013_chat.sql). See src/chat/.
const chats = new Table({ user_id: column.text, created_at: column.text, updated_at: column.text, title: column.text, titled: column.integer })
const chat_messages = new Table(
  {
    user_id: column.text, chat_id: column.text, created_at: column.text,
    role: column.text, // user | assistant
    content: column.text,
    scope: column.text, // user messages: everything | vault | journal | thoughts | life | words
    status: column.text, // user messages: pending | answered | error
    error: column.text,
    sources: column.text, // assistant messages: JSON array of entry ids
  },
  { indexes: { chat: ['chat_id'] } },
)

// Patterns (supabase/migrations/0014_patterns.sql). See src/patterns/.
const insights = new Table({ user_id: column.text, created_at: column.text, kind: column.text, period_start: column.text, period_end: column.text, data: column.text, seen_at: column.text })

// Suggestions (supabase/migrations/0015_suggestions.sql). See src/suggest/.
const suggestion_answers = new Table({ user_id: column.text, created_at: column.text, key: column.text, answer: column.text })

export const schema = new Schema({ items, captures, entries, profile, seasons, goals, tactics, tactic_weeks, tactic_logs, chats, chat_messages, insights, suggestion_answers })

export type Chat = { id: string; created_at: string; updated_at: string; title: string; titled: number }
export type ChatMessage = {
  id: string; chat_id: string; created_at: string; role: 'user' | 'assistant'; content: string
  scope: string | null; status: 'pending' | 'answered' | 'error' | null; error: string | null; sources: string | null
}

export type Capture = {
  id: string
  user_id: string
  created_at: string
  status: 'recorded' | 'transcribed' | 'routed' | 'filed'
  transcript: string | null
  proposal: string | null
  mode: 'journal' | null
}

export type Entry = {
  id: string
  capture_id: string | null
  created_at: string
  kind: import('./capture/kinds').Kind
  title: string
  body: string | null
  parent: string | null
  due: string | null
  time: string | null
  url: string | null
  done: number
  done_at: string | null
  item_type: 'task' | 'idea' | 'note' | null
  opened_at: string | null
  original: string | null
  mood: number | null
  thought_kind: string | null
  format: string | null
  topic: string | null
  purpose: string | null
  key_points: string | null
  why: string | null
  starred: number
  hidden: number
  pinned_to: string | null
  labels_fixed: number
  shuffled_on: string | null
  word_status: string | null
  word_since: string | null
  word_answered: string | null
  themes: string | null
  about_intention: string | null
}

export const db = new PowerSyncDatabase({
  schema,
  database: { dbFilename: 'life-os.db' },
})

