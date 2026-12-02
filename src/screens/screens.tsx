import { useEffect, useState } from 'react'
import { db, type Entry } from '../db'
import { navigate } from '../router'
import { ThoughtRow } from '../mind/MindScreens'
import { doThisWeekend, ensureShuffle, PURPOSES, purposeOf } from '../vault/data'
import { isShuffleDay, SLOTS, slotOf } from '../vault/shuffle'
import { useProfile } from '../profile/profile'
import { IconSearch } from '../shell/icons'
import { TodaysWords, useWords } from '../words/WordsScreen'
import { ensureInsights, parse, type Insight, type NoticedData } from '../patterns/data'
import { periodLabel } from '../patterns/rules'
import { dayOf } from '../today/rules'
import { useNow } from '../today/useNow'
import { useQuery } from '../useQuery'

export function Mind({ userId }: { userId: string }) {
  const now = useNow()
  const today = dayOf(now)
  const journal = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'journal' AND date(created_at, 'localtime') = ? ORDER BY created_at", [today])
  const thoughts = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'thought' ORDER BY created_at DESC LIMIT 3")
  const vault = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'vault' AND hidden = 0 ORDER BY created_at DESC")
  const vaultCount = vault.length
  const words = useWords()
  useEffect(() => { ensureInsights(userId) }, [userId])
  const last = journal.at(-1)
  return (
    <div className="screen mind">
      <h1 className="title">Mind</h1>

      <form className="mind-ask" onSubmit={(e) => { e.preventDefault(); const q = new FormData(e.currentTarget).get('q')?.toString().trim(); if (q) navigate('/chat', `?q=${encodeURIComponent(q)}`) }}>
        <IconSearch />
        <input name="q" placeholder="What was that video about premium brands?" aria-label="Ask your Mind" />
      </form>

      <Noticed />
      <Shuffle userId={userId} today={today} weekday={now.getDay()} />

      <div className="card journal-card">
        <button className="journal-open" onClick={() => navigate('/journal')}>
          <div className="row-head">
            <span className="ov">Journal · today</span>
            {journal.length > 0 && <span className="muted small">{journal.length} {journal.length === 1 ? 'entry' : 'entries'}</span>}
          </div>
          <span className="journal-prompt">How'd today go?</span>
          {last && <span className="dest">Last entry {new Date(last.created_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>}
        </button>
        <TodaysWords words={words.todays} today={words.today} />
      </div>

      {thoughts.length > 0 && (
        <section className="section tight">
          <div className="row-head" style={{ alignItems: 'center' }}><h2 className="ov">Thoughts</h2><button className="link-btn" onClick={() => navigate('/thoughts')}>All</button></div>
          {thoughts.map((t) => <ThoughtRow key={t.id} t={t} today={today} showDay />)}
        </section>
      )}

      {words.all.some((w) => w.word_status !== 'dropped') && (
        <section className="section tight">
          <div className="row-head" style={{ alignItems: 'center' }}><h2 className="ov">Words</h2><button className="link-btn" onClick={() => navigate('/words')}>All</button></div>
          {words.all.filter((w) => w.word_status !== 'dropped').slice(0, 3).map((w) => (
            <div key={w.id} className="th">
              <button className="th-main" onClick={() => navigate('/words', `?id=${w.id}`)}>
                <span className="tag" style={{ color: w.word_status === 'used' ? 'var(--muted)' : '#c9b8e8' }}>{[w.word_status === 'used' ? 'Used' : 'Learn', w.parent].filter(Boolean).join(' · ')}</span>
                <span className="th-title">{w.title}</span>
              </button>
            </div>
          ))}
        </section>
      )}

      {vaultCount > 0 && (
        <section className="section">
          <div className="row-head" style={{ alignItems: 'center' }}><h2 className="ov">Vault</h2><button className="link-btn" onClick={() => navigate('/vault')}>Browse {vaultCount}</button></div>
          <div className="tiles three">
            {PURPOSES.filter((p) => vault.some((v) => v.purpose === p.value)).map((p) => {
              const mine = vault.filter((v) => v.purpose === p.value)
              const kinds = [...new Set(mine.map((v) => v.format).filter(Boolean))].slice(0, 2).map((f) => (f === 'video' ? 'videos' : f === 'list' ? 'lists' : f === 'article' ? 'articles' : f === 'prompt' ? 'prompts' : f === 'research' ? 'research' : `${f}s`))
              return (
                <button key={p.value} className="tile" onClick={() => navigate('/vault', `?purpose=${p.value}`)}>
                  <span className="tile-title" style={{ color: p.color }}>{p.label}</span>
                  <span className="tile-sub">{kinds.join(', ') || `${mine.length} saved`}</span>
                </button>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}

/** A new "What I noticed": shown on Mind until you open it. */
function Noticed() {
  const i = useQuery<Insight>("SELECT * FROM insights WHERE kind = 'noticed' AND seen_at IS NULL ORDER BY period_start DESC LIMIT 1")[0]
  if (!i) return null
  const d = parse<NoticedData>(i)
  return (
    <button className="card noticed-card" onClick={() => navigate('/patterns', `?id=${i.id}`)}>
      <span className="ov">What I noticed · {periodLabel(i.period_start, i.period_end)}</span>
      <span className="noticed-line">{d.facts[0]?.line ?? `${d.entries} ${d.entries === 1 ? 'entry' : 'entries'} in these two weeks.`}</span>
    </button>
  )
}

/** Tonight's shuffle: on Saturday and one midweek day, 2 or 3 things from the Vault. */
function Shuffle({ userId, today, weekday }: { userId: string; today: string; weekday: number }) {
  const profile = useProfile()
  const on = profile !== undefined && isShuffleDay(weekday, profile?.shuffle_midweek ?? '3')
  const items = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'vault' AND hidden = 0 AND shuffled_on = ? ORDER BY created_at", [today])
  const [added, setAdded] = useState<string[]>([])
  useEffect(() => { if (on) ensureShuffle(today).catch(() => {}) }, [on, today])
  if (!on || !items.length) return null
  const shown = [...items].sort((a, b) => SLOTS.indexOf(slotOf(a.purpose)) - SLOTS.indexOf(slotOf(b.purpose))).slice(0, 3)
  const open = (e: Entry) => {
    db.execute('UPDATE entries SET opened_at = ? WHERE id = ?', [new Date().toISOString(), e.id])
    if (e.url) window.open(e.url, '_blank', 'noreferrer')
    else navigate('/vault', `?id=${e.id}`)
  }
  return (
    <section className="card shuffle">
      <div className="row-head"><h2 className="ov">Tonight's shuffle</h2><span className="muted small">{shown.length} from your Vault</span></div>
      {shown.map((e) => {
        const slot = slotOf(e.purpose)
        const color = slot === 'wildcard' ? '#e8e2d4' : purposeOf(slot)?.color
        const saved = new Date(e.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        return (
          <div key={e.id} className="sh">
            <span className="tag" style={{ color }}>{slot === 'wildcard' ? 'Wildcard' : purposeOf(slot)?.label} · saved {saved}</span>
            <button className="sh-title" onClick={() => navigate('/vault', `?id=${e.id}`)}>{e.title}</button>
            <div className="sh-acts">
              <button className="act" onClick={() => open(e)}>Open</button>
              <button className="act" disabled={added.includes(e.id)} onClick={async () => { await doThisWeekend(userId, e); setAdded((a) => [...a, e.id]) }}>{added.includes(e.id) ? 'Added to Saturday' : 'This weekend'}</button>
              <button className="act" onClick={() => db.execute('UPDATE entries SET hidden = 1 WHERE id = ?', [e.id])}>Not useful</button>
            </div>
          </div>
        )
      })}
    </section>
  )
}
