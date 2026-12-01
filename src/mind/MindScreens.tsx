import { useState } from 'react'
import { db, type Entry } from '../db'
import { back, navigate, param, replace } from '../router'
import { confirmDelete } from '../shell/confirm'
import { THOUGHT_KINDS, thoughtKind } from '../capture/kinds'
import { addDays, dayOf } from '../today/rules'
import { useNow } from '../today/useNow'
import { useQuery } from '../useQuery'
import { useDesktop } from '../shell/useMediaQuery'

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const at = (day: string) => new Date(`${day}T12:00:00`)

/** "Today", "Yesterday", "Sunday", "Nov 12" */
function dayLabel(day: string, today: string) {
  if (day === today) return 'Today'
  if (day === addDays(today, -1)) return 'Yesterday'
  if (day >= addDays(today, -6)) return at(day).toLocaleDateString('en-US', { weekday: 'long' })
  return at(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** "Sunday" -> "Sun"; Today, Yesterday and dates stay as they are. */
const shortDay = (label: string) => (/^[A-Z][a-z]+day$/.test(label) && label !== 'Yesterday' ? label.slice(0, 3) : label)

/** One thought: kind · time · linked project, summary, cleaned words. Tap for the original and to change the kind. */
export function ThoughtRow({ t, today, showDay }: { t: Entry; today: string; showDay?: boolean }) {
  const [open, setOpen] = useState(false)
  const k = thoughtKind(t.thought_kind)
  const day = dayOf(new Date(t.created_at))
  const tag = [k.label, showDay ? `${shortDay(dayLabel(day, today))} ${time(t.created_at)}` : time(t.created_at), t.parent].filter(Boolean).join(' · ')
  return (
    <div className="th">
      <button className="th-main" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="tag" style={{ color: k.color }}>{tag}</span>
        <span className="th-title">{t.title}</span>
        {t.body && <span className="th-body">{t.body}</span>}
      </button>
      {open && (
        <div className="th-more">
          <div className="choices wrap">
            {THOUGHT_KINDS.map((x) => (
              <button key={x.value} className={x.value === k.value ? 'pill on' : 'pill'} aria-pressed={x.value === k.value}
                onClick={() => db.execute('UPDATE entries SET thought_kind = ? WHERE id = ?', [x.value, t.id])}>{x.label}</button>
            ))}
          </div>
          {t.original && (
            <div className="original">
              <span className="ov">What you said</span>
              <p>{t.original}</p>
            </div>
          )}
          <button className="link-btn danger-text" onClick={async () => { if (await confirmDelete(`Delete "${t.title}"?`)) await db.execute('DELETE FROM entries WHERE id = ?', [t.id]) }}>Delete thought</button>
        </div>
      )}
    </div>
  )
}

/** /thoughts: every thought by day, filtered by kind. */
export function ThoughtsScreen() {
  const today = dayOf(useNow())
  const [picked, setFilter] = useState<string | null>(null)
  const all = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'thought' ORDER BY created_at DESC")
  const kinds = THOUGHT_KINDS.filter((k) => all.some((t) => (t.thought_kind ?? 'observation') === k.value))
  // If the filtered kind no longer has thoughts (e.g. you just changed the last one), fall back to All.
  const filter = picked && kinds.some((k) => k.value === picked) ? picked : null
  const shown = filter ? all.filter((t) => (t.thought_kind ?? 'observation') === filter) : all
  const days = [...new Set(shown.map((t) => dayOf(new Date(t.created_at))))]
  return (
    <div className="capture">
      <div className="glow" aria-hidden="true" />
      <header className="onb-top"><button className="icon-btn" aria-label="Back" onClick={() => back('/mind')}>‹</button><h1 className="title settings-title">Thoughts</h1><span /></header>
      <div className="capture-body detail">
        {kinds.length > 1 && (
          <div className="choices wrap">
            <button className={!filter ? 'pill on' : 'pill'} aria-pressed={!filter} onClick={() => setFilter(null)}>All</button>
            {kinds.map((k) => <button key={k.value} className={filter === k.value ? 'pill on' : 'pill'} aria-pressed={filter === k.value} onClick={() => setFilter(k.value)}>{k.label}</button>)}
          </div>
        )}
        {days.map((d) => (
          <section key={d} className="section tight">
            <h2 className="ov">{dayLabel(d, today)}</h2>
            {shown.filter((t) => dayOf(new Date(t.created_at)) === d).map((t) => <ThoughtRow key={t.id} t={t} today={today} />)}
          </section>
        ))}
        {all.length > 0 && <p className="muted small">Words are cleaned up, never rewritten. Tap any thought for the original.</p>}
      </div>
    </div>
  )
}

/** /journal?day=: one day's entries, each with Show original. */
export function JournalScreen() {
  const today = dayOf(useNow())
  const day = param('day') ?? today
  const entries = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'journal' AND date(created_at, 'localtime') = ? ORDER BY created_at", [day])
  const [openId, setOpenId] = useState<string | null>(null)
  const go = (d: string) => replace('/journal', d === today ? '' : `?day=${d}`)
  const desktop = useDesktop()
  return (
    <div className="capture">
      <div className="glow" aria-hidden="true" />
      <header className="capture-top"><button className="back-link" onClick={() => back('/mind')}>← Mind</button></header>
      <div className={`capture-body detail${desktop ? ' dt-journal' : ''}`}>
        {desktop && <JournalMonth day={day} today={today} onPick={go} />}
        <div className="screen">
        <div className="day-nav">
          <button className="icon-btn round-btn" aria-label="Previous day" onClick={() => go(addDays(day, -1))}>‹</button>
          <div className="day-nav-mid">
            <span className="cal-title">{at(day).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</span>
            {entries.length > 0 && <span className="muted small">{entries.length} {entries.length === 1 ? 'entry' : 'entries'}</span>}
          </div>
          <button className="icon-btn round-btn" aria-label="Next day" disabled={day >= today} onClick={() => go(addDays(day, 1))}>›</button>
        </div>
        {entries.map((e) => (
          <div key={e.id} className="journal">
            <div className="row-head">
              <span className="tag">{time(e.created_at)}</span>
            </div>
            <p>{e.body || e.title}</p>
            {e.original && (
              <button className="link-btn" aria-expanded={openId === e.id} onClick={() => setOpenId(openId === e.id ? null : e.id)}>{openId === e.id ? 'Hide original' : 'Show original'}</button>
            )}
            {openId === e.id && (
              <div className="original">
                <span className="ov">What you said</span>
                <p>{e.original}</p>
                <button className="link-btn danger-text" onClick={async () => { if (await confirmDelete('Delete this entry?')) await db.execute('DELETE FROM entries WHERE id = ?', [e.id]) }}>Delete entry</button>
              </div>
            )}
          </div>
        ))}
        {day === today && <button className="ghost" onClick={() => navigate('/capture', '?journal=1')}>Add an entry</button>}
        </div>
      </div>
    </div>
  )
}

/** Desktop Journal: the month, with days that have entries marked. Mood stays hidden until Patterns. */
function JournalMonth({ day, today, onPick }: { day: string; today: string; onPick: (d: string) => void }) {
  const first = `${day.slice(0, 8)}01`
  const count = new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0).getDate()
  const lead = new Date(`${first}T12:00:00`).getDay()
  const days = useQuery<{ d: string }>("SELECT DISTINCT date(created_at, 'localtime') AS d FROM entries WHERE kind = 'journal' AND date(created_at, 'localtime') BETWEEN ? AND ?", [first, addDays(first, count - 1)])
  const has = new Set(days.map((x) => x.d))
  return (
    <div className="card cal month">
      <div className="cal-head">
        <button className="icon-btn round-btn" aria-label="Previous month" onClick={() => onPick(addDays(first, -1))}>‹</button>
        <span className="cal-title">{at(first).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
        <button className="icon-btn round-btn" aria-label="Next month" disabled={addDays(first, count) > today} onClick={() => onPick(addDays(first, count))}>›</button>
      </div>
      <div className="cal-grid">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i} className="cal-dow">{d}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const d = addDays(first, i)
          return (
            <button key={d} disabled={d > today} aria-pressed={d === day} aria-label={`${at(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}${has.has(d) ? ', has entries' : ''}`}
              className={`cal-day${d === day ? ' on' : ''}${d === today ? ' today' : ''}${has.has(d) ? ' has' : ''}`} onClick={() => onPick(d)}>{i + 1}</button>
          )
        })}
      </div>
    </div>
  )
}
