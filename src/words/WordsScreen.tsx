import { useEffect, useState } from 'react'
import { db, type Entry } from '../db'
import { back, param } from '../router'
import { confirmDelete } from '../shell/confirm'
import { dayOf } from '../today/rules'
import { useNow } from '../today/useNow'
import { useQuery } from '../useQuery'
import { defineWaiting, dropWord, notYet, requeue, setBook, syncWordQueue, unanswer, usedIt, withUsedOn } from './data'
import { todaysWords } from './rules'

const LEARN = '#c9b8e8'
const short = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const examples = (w: Entry): string[] => { try { return JSON.parse(w.key_points || '[]') } catch { return [] } }

/** All words, with today's two first. Keeps the queue current and looks up missing definitions. */
export function useWords() {
  const today = dayOf(useNow())
  const rows = useQuery<Entry>("SELECT * FROM entries WHERE kind = 'word' ORDER BY created_at DESC")
  useEffect(() => { syncWordQueue(today).catch(() => {}) }, [today, rows.length])
  const all = withUsedOn(rows)
  return { today, all, todays: todaysWords(all, today) }
}

/** One tap per word: "Used it" or "Not yet". Tap the answer again to undo it. */
export function TodaysWords({ words, today }: { words: Entry[]; today: string }) {
  if (!words.length) return null
  return (
    <div className="tw">
      {words.map((w) => {
        const used = w.word_status === 'used'
        const later = !used && w.word_answered === today
        return (
          <div key={w.id} className="tw-row">
            <span className="tw-text">
              <span className="tw-word">{w.title}</span>
              {w.body && <span className="tw-def">{w.body}</span>}
            </span>
            {used || later ? (
              <button className="act on" aria-label={`${w.title}: ${used ? 'used it' : 'not yet'}. Tap to undo`} onClick={() => unanswer(w.id)}>{used ? 'Used it' : 'Not yet'}</button>
            ) : (
              <span className="tw-acts">
                <button className="act" onClick={() => usedIt(w.id)}>Used it</button>
                <button className="act" onClick={() => notYet(w.id, today)}>Not yet</button>
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** /words (?id= opens one): today's two, all words with their book, Still learning. */
export function WordsScreen() {
  const { today, all, todays } = useWords()
  const openId = param('id')
  const books = useQuery<{ title: string }>("SELECT DISTINCT title FROM entries WHERE kind = 'list_item' AND lower(parent) = 'books' ORDER BY title")
  useEffect(() => { defineWaiting().catch(() => {}) }, [all.length])
  const main = all.filter((w) => w.word_status !== 'learning' && w.word_status !== 'dropped')
  const learning = all.filter((w) => w.word_status === 'learning')
  return (
    <div className="capture">
      <div className="glow" aria-hidden="true" />
      <header className="onb-top"><button className="icon-btn" aria-label="Back" onClick={() => back('/mind')}>‹</button><h1 className="title settings-title">Words</h1><span /></header>
      <div className="capture-body detail">
        {todays.length > 0 && (
          <section className="section tight">
            <h2 className="ov">Today</h2>
            <TodaysWords words={todays} today={today} />
          </section>
        )}
        {main.length > 0 && (
          <section className="section tight">
            <h2 className="ov">Words</h2>
            {main.map((w) => <WordRow key={w.id} w={w} books={books.map((b) => b.title)} startOpen={w.id === openId} />)}
          </section>
        )}
        {learning.length > 0 && (
          <section className="section tight">
            <h2 className="ov">Still learning</h2>
            {learning.map((w) => <WordRow key={w.id} w={w} books={books.map((b) => b.title)} startOpen={w.id === openId} />)}
          </section>
        )}
      </div>
    </div>
  )
}

function WordRow({ w, books, startOpen }: { w: Entry; books: string[]; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen)
  const [book, setBookText] = useState(w.parent ?? '')
  const tag = [w.word_status === 'used' && w.done_at ? `Used ${short(w.done_at)}` : 'Learn', w.parent, short(w.created_at)].filter(Boolean).join(' · ')
  return (
    <div className="th">
      <button className="th-main" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="tag" style={{ color: w.word_status === 'used' ? 'var(--muted)' : LEARN }}>{tag}</span>
        <span className="th-title">{w.title}</span>
        {w.body && <span className="th-body">{w.body}</span>}
      </button>
      {open && (
        <div className="th-more">
          {examples(w).map((x, i) => <p key={i} className="example">"{x}"</p>)}
          {w.original && (
            <div className="original">
              <span className="ov">Where you met it</span>
              <p>{w.original}</p>
            </div>
          )}
          <label className="field">
            <span className="ov">Book</span>
            <input value={book} list={`books-${w.id}`} placeholder="Pick or type a book" onChange={(e) => setBookText(e.target.value)} onBlur={() => book !== (w.parent ?? '') && setBook(w.id, book)} />
            <datalist id={`books-${w.id}`}>{books.map((b) => <option key={b} value={b} />)}</datalist>
          </label>
          <div className="choices wrap">
            {w.word_status === 'learning' && <button className="pill" onClick={() => requeue(w.id)}>Back in the queue</button>}
            {w.word_status !== 'used' && <button className="pill" onClick={() => dropWord(w.id)}>Not going to use this</button>}
          </div>
          <button className="link-btn danger-text" onClick={async () => { if (await confirmDelete(`Delete "${w.title}"?`)) await db.execute('DELETE FROM entries WHERE id = ?', [w.id]) }}>Delete word</button>
        </div>
      )}
    </div>
  )
}
