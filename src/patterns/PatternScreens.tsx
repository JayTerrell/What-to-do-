import { useEffect, useState } from 'react'
import type { Entry } from '../db'
import { ThoughtRow } from '../mind/MindScreens'
import { back, navigate, param } from '../router'
import { dayOf } from '../today/rules'
import { useQuery } from '../useQuery'
import { markSeen, parse, type Insight, type MonthlyData, type NoticedData, type WordedFact } from './data'
import { periodLabel, type MoodPoint } from './rules'

const MOOD = '#c9b8e8' // line color from the Patterns and Monthly boards
const TOPIC = ['#6ab5da', '#79cfc9', '#62c2a4', '#c9b8e8'] // Monthly board, in this order
const LATEST = "SELECT * FROM insights WHERE kind = ? ORDER BY period_start DESC, created_at DESC LIMIT 1"

/** /patterns: What I noticed (latest, or ?id=). ?monthly (latest, or ?id=). ?ev=<insight id>&f=<fact id> the entries behind one. */
export function PatternsScreen() {
  const id = param('id')
  const ev = param('ev')
  const kind = param('monthly') !== null ? 'monthly' : 'noticed'
  const byId = useQuery<Insight>('SELECT * FROM insights WHERE id = ?', [id ?? ev ?? ''])[0]
  const latest = useQuery<Insight>(LATEST, [kind])[0]
  const insight = id || ev ? byId : latest
  useEffect(() => { if (insight && !ev) markSeen(insight.id) }, [insight?.id, ev])
  if (!insight) return <div className="capture" />
  if (ev) return <Evidence insight={insight} factId={param('f') ?? ''} />
  return insight.kind === 'monthly' ? <MonthlyView i={insight} /> : <NoticedView i={insight} />
}

function NoticedView({ i }: { i: Insight }) {
  const d = parse<NoticedData>(i)
  const monthly = useQuery<Insight>(LATEST, ['monthly'])[0]
  const earlier = useQuery<Insight>('SELECT * FROM insights WHERE id != ? ORDER BY period_start DESC LIMIT 12', [i.id])
  return (
    <div className="capture patterns">
      <div className="glow lilac" aria-hidden="true" />
      <div className="capture-body detail pt-body">
        <header className="pt-head">
          <button className="icon-btn" aria-label="Back" onClick={() => back('/mind')}>‹</button>
          <div className="pt-titles">
            <h1 className="pt-title">What I noticed</h1>
            <span className="muted small">{periodLabel(i.period_start, i.period_end)} · every two weeks</span>
          </div>
        </header>
        {d.mood.points.length > 0 && (
          <section className="card pt-card">
            <div className="pt-row"><h2 className="ov">Mood by entry</h2><span className="pt-tag">{d.mood.usual !== null ? `Average ${d.mood.avg?.toFixed(1)} · your usual ${d.mood.usual.toFixed(1)}` : `Average ${d.mood.avg?.toFixed(1)}`}</span></div>
            <MoodChart points={d.mood.points} usual={d.mood.usual} start={i.period_start} end={i.period_end} />
            <span className="pt-tag">{[d.mood.usual !== null ? 'Dashed line is your own baseline.' : 'Still learning your normal.', d.mood.lowestDay && `Lowest day: ${d.mood.lowestDay}.`].filter(Boolean).join(' ')}</span>
          </section>
        )}
        {d.facts.map((f) => <FactCard key={f.id} f={f} insightId={i.id} />)}
        {d.facts.length === 0 && d.mood.points.length === 0 && <p className="muted">{d.entries} {d.entries === 1 ? 'entry' : 'entries'} in these two weeks.</p>}
        <p className="pt-foot">Descriptions only, with the entries behind each one. No advice unless you ask.</p>
        {monthly && <button className="ev" onClick={() => navigate('/patterns', `?monthly&id=${monthly.id}`)}>Open the monthly update →</button>}
        <Earlier list={earlier} />
      </div>
    </div>
  )
}

function MonthlyView({ i }: { i: Insight }) {
  const d = parse<MonthlyData>(i)
  const entries = useQuery<{ id: string; created_at: string; mood: number | null }>(
    "SELECT id, created_at, mood FROM entries WHERE kind IN ('journal', 'thought') AND mood IS NOT NULL AND date(created_at, 'localtime') BETWEEN ? AND ? ORDER BY created_at", [i.period_start, i.period_end])
  const daily = [...entries.reduce((m, e) => m.set(dayOf(new Date(e.created_at)), [...(m.get(dayOf(new Date(e.created_at))) ?? []), (e.mood! + 2) * 2.5]), new Map<string, number[]>())]
    .map(([day, v]) => ({ at: `${day}T12:00:00`, v: v.reduce((a, b) => a + b, 0) / v.length }))
  const max = Math.max(...d.topics.map((t) => t.pct), 1)
  return (
    <div className="capture patterns">
      <div className="glow lilac" aria-hidden="true" />
      <div className="capture-body detail pt-body">
        <button className="back-link" onClick={() => back('/mind')}>← Mind</button>
        <div className="pt-titles">
          <span className="ov" style={{ color: MOOD }}>{d.month} in review · {d.entries} {d.entries === 1 ? 'entry' : 'entries'}</span>
          {d.headline && <h1 className="pt-headline">{d.headline}</h1>}
        </div>
        {(d.moodFact || daily.length > 1) && (
          <section className="card pt-card">
            <h2 className="ov">Mood</h2>
            {daily.length > 1 && <MoodChart points={daily} usual={null} start={i.period_start} end={i.period_end} monthly />}
            {d.moodFact && <><p className="pt-line">{d.moodFact.line}</p><Ev f={d.moodFact} insightId={i.id} those /></>}
            {d.learning && <span className="pt-tag">Still learning your normal.</span>}
          </section>
        )}
        {d.topics.length > 0 && (
          <section className="card pt-card">
            <h2 className="ov">What you thought about most</h2>
            {d.topics.map((t, n) => (
              <button key={t.name} className="pt-topic" onClick={() => navigate('/patterns', `?ev=${i.id}&f=topic:${encodeURIComponent(t.name)}`)}>
                <span className="hl"><span>{t.name}</span><span className="muted">{t.pct}%</span></span>
                <span className="hb" style={{ width: `${(t.pct / max) * 100}%`, background: TOPIC[n] }} />
              </button>
            ))}
          </section>
        )}
        {d.resolved && <section className="card pt-card"><h2 className="ov">Started stressful, then resolved</h2><p className="pt-line">{d.resolved.line}</p><Ev f={d.resolved} insightId={i.id} /></section>}
        {d.intentions.length > 0 && (
          <section className="card pt-card">
            <h2 className="ov">Intentions</h2>
            <p className="pt-line">{d.intentions.map((f) => f.line).join(' ')}</p>
            {d.intentions.some((f) => f.evidence.length) && <button className="ev" onClick={() => navigate('/patterns', `?ev=${i.id}&f=intentions`)}>See the entries →</button>}
          </section>
        )}
        {(d.words.added.length > 0 || d.words.used.length > 0) && (
          <p className="pt-line">
            Added <button className="ev inline" onClick={() => navigate('/patterns', `?ev=${i.id}&f=words:added`)}>{d.words.added.length} {d.words.added.length === 1 ? 'word' : 'words'}</button>,
            used <button className="ev inline" onClick={() => navigate('/patterns', `?ev=${i.id}&f=words:used`)}>{d.words.used.length}</button>.
          </p>
        )}
        <p className="pt-foot">Built from your Journal and Thoughts. Descriptions only, no advice. Ask if you want suggestions.</p>
      </div>
    </div>
  )
}

function FactCard({ f, insightId }: { f: WordedFact; insightId: string }) {
  return (
    <section className="card pt-card">
      <div className="pt-row"><h2 className="ov">{f.title}</h2>{f.tag && <span className="pt-tag">{f.tag}</span>}</div>
      <p className="pt-line">{f.line}</p>
      <Ev f={f} insightId={insightId} />
    </section>
  )
}

/** "See the 6 entries →" (thoughts when they are all thoughts). */
function Ev({ f, insightId, those }: { f: WordedFact; insightId: string; those?: boolean }) {
  const kinds = useQuery<{ kind: string }>(`SELECT kind FROM entries WHERE id IN (${f.evidence.map(() => '?').join(', ') || "''"})`, f.evidence)
  if (!f.evidence.length) return null
  const noun = kinds.length && kinds.every((k) => k.kind === 'thought') ? 'thoughts' : 'entries'
  return <button className="ev" onClick={() => navigate('/patterns', `?ev=${insightId}&f=${encodeURIComponent(f.id)}`)}>See {those ? 'those' : 'the'} {f.evidence.length === 1 ? (noun === 'thoughts' ? 'thought' : 'entry') : `${f.evidence.length} ${noun}`} →</button>
}

/** The receipts: the entries (or words) behind one observation. */
function Evidence({ insight, factId }: { insight: Insight; factId: string }) {
  const d = parse<NoticedData & MonthlyData>(insight)
  const facts = [...(d.facts ?? []), d.moodFact, d.resolved, ...(d.intentions ?? [])].filter((f): f is WordedFact => !!f)
  const ids = factId === 'intentions' ? (d.intentions ?? []).flatMap((f) => f.evidence)
    : factId.startsWith('topic:') ? d.topics?.find((t) => t.name === factId.slice(6))?.evidence ?? []
    : factId === 'words:added' ? d.words?.added ?? [] : factId === 'words:used' ? d.words?.used ?? []
    : facts.find((f) => f.id === factId)?.evidence ?? []
  const fact = facts.find((f) => f.id === factId)
  const rows = useQuery<Entry>(`SELECT * FROM entries WHERE id IN (${ids.map(() => '?').join(', ') || "''"}) ORDER BY created_at`, ids)
  const today = dayOf(new Date())
  const title = factId.startsWith('words:') ? (factId === 'words:used' ? 'Words you used' : 'Words you added') : fact?.title ?? (factId.startsWith('topic:') ? factId.slice(6) : 'Intentions')
  return (
    <div className="capture">
      <div className="glow lilac" aria-hidden="true" />
      <header className="onb-top"><button className="icon-btn" aria-label="Back" onClick={() => back('/patterns')}>‹</button><h1 className="title settings-title">{title}</h1><span /></header>
      <div className="capture-body detail">
        {fact && <p className="pt-line">{fact.line}</p>}
        <section className="section tight">
          {rows.map((e) => e.kind === 'thought' ? <ThoughtRow key={e.id} t={e} today={today} showDay /> : <EvidenceRow key={e.id} e={e} />)}
          {rows.length < ids.length && <p className="muted small">{ids.length - rows.length} deleted since.</p>}
        </section>
      </div>
    </div>
  )
}

function EvidenceRow({ e }: { e: Entry }) {
  const [open, setOpen] = useState(false)
  const when = new Date(e.created_at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  if (e.kind === 'word') {
    return <div className="th"><button className="th-main" onClick={() => navigate('/words', `?id=${e.id}`)}><span className="tag" style={{ color: MOOD }}>Word · {when}</span><span className="th-title">{e.title}</span>{e.body && <span className="th-body">{e.body}</span>}</button></div>
  }
  return (
    <div className="th">
      <button className="th-main" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="tag" style={{ color: MOOD }}>Journal · {when}</span>
        <span className={open ? 'pt-line' : 'th-body'}>{e.body || e.original}</span>
      </button>
      {open && <button className="link-btn" onClick={() => navigate('/journal', `?day=${dayOf(new Date(e.created_at))}`)}>Open that day</button>}
    </div>
  )
}

function Earlier({ list }: { list: Insight[] }) {
  if (!list.length) return null
  return (
    <section className="section tight pt-earlier">
      <h2 className="ov">Earlier</h2>
      {list.map((x) => (
        <button key={x.id} className="chat-link" onClick={() => navigate('/patterns', x.kind === 'monthly' ? `?monthly&id=${x.id}` : `?id=${x.id}`)}>
          <span className="chat-link-top">
            <span className="chat-link-title">{x.kind === 'monthly' ? `${parse<MonthlyData>(x).month} in review` : 'What I noticed'}</span>
            <span className="chat-link-when">{periodLabel(x.period_start, x.period_end)}</span>
          </span>
        </button>
      ))}
    </section>
  )
}

/** Mood per entry (or per day in the monthly view) on the 0-10 scale, with your usual as a dashed line. Tap or hover a point. */
function MoodChart({ points, usual, start, end, monthly }: { points: MoodPoint[]; usual: number | null; start: string; end: string; monthly?: boolean }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 348, H = 120, L = 12, R = 336, T = 10, B = 92
  const t0 = Date.parse(`${start}T00:00:00`), t1 = Date.parse(`${end}T23:59:59`)
  const x = (iso: string) => L + ((Date.parse(iso) - t0) / (t1 - t0)) * (R - L)
  const y = (v: number) => B - (v / 10) * (B - T)
  const pts = points.map((p) => ({ ...p, cx: x(p.at), cy: y(p.v) }))
  const label = (iso: string) => new Date(iso).toLocaleString('en-US', monthly ? { month: 'short', day: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  const lo = pts.reduce((a, b) => (b.v < a.v ? b : a), pts[0])
  const nearest = (px: number) => pts.reduce((best, p, n) => (Math.abs(p.cx - px) < Math.abs(pts[best].cx - px) ? n : best), 0)
  const h = hover === null ? null : pts[hover]
  return (
    <div className="pt-chart">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" style={{ display: 'block', touchAction: 'pan-y' }}
        aria-label={`Mood ${monthly ? 'by day' : 'by entry'}, ${pts.length} ${monthly ? 'days' : 'entries'}, lowest ${lo.v.toFixed(1)} on ${label(lo.at)}${usual !== null ? `, your usual ${usual}` : ''}. Scale 0 to 10.`}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(nearest(((e.clientX - r.left) / r.width) * W)) }}
        onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(nearest(((e.clientX - r.left) / r.width) * W)) }}
        onPointerLeave={() => setHover(null)}>
        <line x1={L} x2={R} y1={B} y2={B} stroke="rgba(255,255,255,.08)" />
        {usual !== null && <line x1={L} x2={R} y1={y(usual)} y2={y(usual)} stroke="rgba(255,255,255,.28)" strokeDasharray="3 5" />}
        {pts.length > 1 && <polyline points={pts.map((p) => `${p.cx},${p.cy}`).join(' ')} fill="none" stroke={MOOD} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
        {h && <line x1={h.cx} x2={h.cx} y1={T} y2={B} stroke="rgba(255,255,255,.18)" />}
        {pts.map((p, n) => <circle key={n} cx={p.cx} cy={p.cy} r={n === hover ? 5 : 4} fill={MOOD} stroke="#14181b" strokeWidth={2} />)}
        <text x={L} y={H - 8} fontSize={11} fill="rgba(255,255,255,.5)">{new Date(`${start}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</text>
        <text x={R} y={H - 8} fontSize={11} fill="rgba(255,255,255,.5)" textAnchor="end">{new Date(`${end}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</text>
      </svg>
      {h && <span className="pt-tip" style={{ left: `${(h.cx / W) * 100}%` }}>{label(h.at)} · {h.v.toFixed(1)}</span>}
    </div>
  )
}
