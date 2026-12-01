// Payday schedule: only the cadence and dates are stored, never amounts.
// Days are local calendar days "YYYY-MM-DD".

export type Cadence = 'weekly' | 'biweekly' | 'twice_monthly' | 'monthly' | 'none'

export type PaySchedule = {
  cadence: Cadence | null
  next: string | null // weekly / biweekly: any one payday; the rest follow from it
  days: string | null // twice_monthly "13,29"; monthly "29"
}

export const CADENCES: { value: Cadence; label: string; then: string }[] = [
  { value: 'weekly', label: 'Weekly', then: 'every week' },
  { value: 'biweekly', label: 'Every two weeks', then: 'every two weeks' },
  { value: 'twice_monthly', label: 'Twice a month', then: 'twice a month' },
  { value: 'monthly', label: 'Monthly', then: 'every month' },
  { value: 'none', label: "I'm not paid on a schedule", then: '' },
]

const iso = (d: Date) => d.toLocaleDateString('en-CA')
const at = (day: string) => new Date(`${day}T12:00:00`)
const lastDay = (y: number, m: number) => new Date(y, m + 1, 0).getDate()

/** Day `d` of month `m`, moved to the month's last day when the month is shorter (Feb 29 -> Feb 28). */
const dayInMonth = (y: number, m: number, d: number) => iso(new Date(y, m, Math.min(d, lastDay(y, m)), 12))

export const parseDays = (days: string | null) =>
  (days ?? '').split(',').map(Number).filter((d) => d >= 1 && d <= 31).sort((a, b) => a - b)

/** The next `count` paydays on or after `today`. Empty when there is no schedule. */
export function nextPaydays(s: PaySchedule, today: string, count = 4): string[] {
  const out: string[] = []
  if (s.cadence === 'weekly' || s.cadence === 'biweekly') {
    if (!s.next) return out
    const step = s.cadence === 'weekly' ? 7 : 14
    const d = at(s.next)
    const t = at(today)
    // Move the anchor to the first payday on or after today, in either direction.
    const gap = Math.floor((t.getTime() - d.getTime()) / 86_400_000)
    d.setDate(d.getDate() + Math.ceil(gap / step) * step)
    while (out.length < count) {
      out.push(iso(d))
      d.setDate(d.getDate() + step)
    }
    return out
  }
  if (s.cadence === 'twice_monthly' || s.cadence === 'monthly') {
    const days = parseDays(s.days)
    if (!days.length) return out
    const t = at(today)
    for (let i = 0; out.length < count && i < 36; i++) {
      const y = t.getFullYear()
      const m = t.getMonth() + i
      for (const d of days) {
        const day = dayInMonth(y, m, d)
        if (day >= today && !out.includes(day) && out.length < count) out.push(day)
      }
    }
    return out
  }
  return out
}

/** "today", "tomorrow", "in 3 days" */
export function inDays(day: string, today: string) {
  const n = Math.round((at(day).getTime() - at(today).getTime()) / 86_400_000)
  return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`
}

export const shortDate = (day: string) =>
  at(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '')

/** "1st", "13th", "29th" */
export const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]
  return `${n}${s}`
}
