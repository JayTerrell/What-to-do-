import { db } from '../db'
import { useQueryResult } from '../useQuery'
import type { Cadence } from './payday'

export type Profile = {
  id: string
  name: string | null
  work_days: string // "12345" (0 = Sunday)
  work_start: string // "09:00"
  work_end: string
  checkin: string | null // null = off
  pay_cadence: Cadence | null
  pay_next: string | null
  pay_days: string | null
  onboarded_at: string | null
  reminders_on: number
  morning_time: string
  tz: string | null
  shuffle_midweek: string | null // '2' | '3' | '4' | 'off'
}

export const DEFAULTS: Omit<Profile, 'id'> = {
  name: null, work_days: '12345', work_start: '09:00', work_end: '17:00', checkin: '21:00',
  pay_cadence: null, pay_next: null, pay_days: null, onboarded_at: null,
  reminders_on: 0, morning_time: '08:00', tz: null, shuffle_midweek: '3',
}

/** The signed-in person's profile row, or undefined while it loads, or null if there is none yet. */
export function useProfile(): Profile | null | undefined {
  const rows = useQueryResult<Profile>('SELECT * FROM profile LIMIT 1')
  return rows === undefined ? undefined : (rows[0] ?? null)
}

/** Save some profile fields; creates the row on first save. Saved on the device first, synced later. */
export async function saveProfile(userId: string, patch: Partial<Omit<Profile, 'id'>>) {
  const keys = Object.keys(patch) as (keyof typeof patch)[]
  if (!keys.length) return
  await db.writeTransaction(async (tx) => {
    const existing = await tx.getOptional('SELECT id FROM profile WHERE id = ?', [userId])
    if (existing) {
      await tx.execute(`UPDATE profile SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...keys.map((k) => patch[k] ?? null), userId])
    } else {
      const row = { ...DEFAULTS, ...patch }
      const cols = Object.keys(row) as (keyof typeof row)[]
      await tx.execute(`INSERT INTO profile (id, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')})`, [userId, ...cols.map((k) => row[k] ?? null)])
    }
  })
}

const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
/** Monday-first order for pickers: [1..6, 0]. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]
export const dayLetter = (d: number) => WEEK[d]

export const isWorkDay = (p: Pick<Profile, 'work_days'>, date: Date) => p.work_days.includes(String(date.getDay()))

/** "Mon to Fri", "Mon, Wed, Fri", "None" */
export function workDaysLabel(days: string) {
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const set = WEEK_ORDER.filter((d) => days.includes(String(d)))
  if (!set.length) return 'None'
  const runs = set.map((d) => WEEK_ORDER.indexOf(d))
  const contiguous = runs.every((v, i) => i === 0 || v === runs[i - 1] + 1)
  return contiguous && set.length > 2 ? `${names[set[0]]} to ${names[set[set.length - 1]]}` : set.map((d) => names[d]).join(', ')
}

export const timeLabel = (t: string) =>
  new Date(`2000-01-01T${t}:00`).toLocaleTimeString('en-US', { hour: 'numeric', minute: t.endsWith(':00') ? undefined : '2-digit' })
