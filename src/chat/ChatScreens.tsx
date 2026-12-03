import { useEffect, useRef, useState } from 'react'
import type { Chat, ChatMessage, Entry } from '../db'
import { speechToText } from '../capture/queue'
import { startRecording } from '../capture/recorder'
import { useProfile } from '../profile/profile'
import { back, navigate, param, replace } from '../router'
import { confirmDelete } from '../shell/confirm'
import { IconBack, IconChats, IconMic, IconSend } from '../shell/icons'
import { Orb } from '../shell/Orb'
import { Working } from '../shell/Working'
import { useDesktop } from '../shell/useMediaQuery'
import { useQuery } from '../useQuery'
import { answerWaiting, ask, chatWhen, deleteChat, renameChat, retry, SCOPES, sourceChip, sourceLink, type Scope } from './data'

type ChatRow = Chat & { last: string | null }
const CHATS = `SELECT c.*, (SELECT content FROM chat_messages m WHERE m.chat_id = c.id AND m.role = 'assistant' ORDER BY m.created_at DESC LIMIT 1) AS last
  FROM chats c ORDER BY c.updated_at DESC`

/** /chat: Ask home (greeting, starters, recent chats). /chat?id= one chat. /chat?q= asks that right away (Mind's box). */
export function ChatScreen({ userId }: { userId: string }) {
  const id = param('id')
  const q = param('q')
  const desktop = useDesktop()
  const [scope, setScope] = useState<Scope>('everything')
  const started = useRef(false)
  useEffect(() => { answerWaiting(userId).catch(() => {}) }, [userId])
  useEffect(() => {
    if (q && !id && !started.current) {
      started.current = true
      ask(userId, null, q, 'everything').then((chat) => replace('/chat', `?id=${chat}`))
    }
  }, [q, id, userId])
  const send = async (text: string) => {
    const chat = await ask(userId, id, text, scope)
    if (!id) replace('/chat', `?id=${chat}`)
  }
  const composer = <Composer key={id ?? 'new'} onSend={send} scope={scope} setScope={setScope} placeholder={id ? 'Reply' : 'Ask anything'} />

  if (desktop) {
    return (
      <div className="ask-web">
        <ChatList current={id} />
        <div className="ask-main">
          {id ? <Conversation id={id} userId={userId} /> : <Home />}
          {composer}
        </div>
      </div>
    )
  }
  return (
    <div className="ask">
      <div className="glow" aria-hidden="true" />
      <button className="back-pill" onClick={() => back('/')}><IconBack />Back</button>
      {id ? <Conversation id={id} userId={userId} /> : <><Home /><Recent /></>}
      {composer}
    </div>
  )
}

function Home() {
  const profile = useProfile()
  const topic = useQuery<{ topic: string }>("SELECT topic FROM entries WHERE kind = 'vault' AND topic IS NOT NULL AND hidden = 0 GROUP BY topic ORDER BY count(*) DESC LIMIT 1")[0]?.topic
  const project = useQuery<{ title: string }>("SELECT title FROM entries WHERE kind = 'project' ORDER BY created_at DESC LIMIT 1")[0]?.title
  const starters = ['How was my week?', topic && `What did I save about ${topic}?`, project && `What's left on ${project}?`].filter((s): s is string => !!s)
  const first = profile?.name?.trim().split(/\s+/)[0]
  return (
    <div className="ask-home">
      <span className="ov ask-label">Ask</span>
      <div className="ask-hello">
        <Orb size={92} />
        <h1 className="ask-title">What's on your mind{first ? `, ${first}` : ''}?</h1>
      </div>
      <div className="ask-starters">
        {starters.map((s) => <button key={s} className="starter" onClick={() => navigate('/chat', `?q=${encodeURIComponent(s)}`)}>{s}</button>)}
      </div>
    </div>
  )
}

/** Recent chats, with Search (phone home). */
function Recent() {
  const chats = useQuery<ChatRow>(CHATS)
  const [search, setSearch] = useState<string | null>(null)
  if (!chats.length) return null
  const s = search?.trim().toLowerCase()
  const shown = s ? chats.filter((c) => `${c.title} ${c.last ?? ''}`.toLowerCase().includes(s)) : chats.slice(0, 8)
  return (
    <section className="section ask-recent">
      <div className="row-head" style={{ alignItems: 'baseline' }}>
        <h2 className="ov">Recent chats</h2>
        <button className="link-btn" onClick={() => setSearch(search === null ? '' : null)}>{search === null ? 'Search' : 'Done'}</button>
      </div>
      {search !== null && <input className="ask-search" autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chats" aria-label="Search chats" />}
      {shown.map((c) => <ChatLink key={c.id} c={c} />)}
    </section>
  )
}

function ChatLink({ c, on }: { c: ChatRow; on?: boolean }) {
  const desktop = useDesktop()
  return (
    <button className={`chat-link${on ? ' on' : ''}`} onClick={() => navigate('/chat', `?id=${c.id}`, desktop ? 'soft' : 'forward')}>
      <span className="chat-link-top"><span className="chat-link-title">{c.title}</span><span className="chat-link-when">{chatWhen(c.updated_at)}</span></span>
      {c.last && <span className="chat-link-last">{c.last.replace(/^> /gm, '')}</span>}
    </button>
  )
}

/** Computer: chat list on the left (web board). */
function ChatList({ current }: { current: string | null }) {
  const chats = useQuery<ChatRow>(CHATS)
  const [search, setSearch] = useState('')
  const s = search.trim().toLowerCase()
  const shown = s ? chats.filter((c) => `${c.title} ${c.last ?? ''}`.toLowerCase().includes(s)) : chats
  const groups = [...new Set(shown.map((c) => chatWhen(c.updated_at)))]
  return (
    <aside className="ask-list">
      <div className="row-head" style={{ alignItems: 'center' }}><span className="ov ask-label">Ask</span><button className="link-btn" onClick={() => navigate('/chat')}>New chat</button></div>
      {chats.length > 6 && <input className="ask-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chats" aria-label="Search chats" />}
      {groups.map((g) => (
        <section key={g} className="ask-group">
          <h2 className="ov">{g}</h2>
          {shown.filter((c) => chatWhen(c.updated_at) === g).map((c) => <ChatLink key={c.id} c={c} on={c.id === current} />)}
        </section>
      ))}
    </aside>
  )
}

function Conversation({ id, userId }: { id: string; userId: string }) {
  const chat = useQuery<Chat>('SELECT * FROM chats WHERE id = ?', [id])[0]
  const messages = useQuery<ChatMessage>('SELECT * FROM chat_messages WHERE chat_id = ? ORDER BY created_at', [id])
  const sourceIds = messages.flatMap((m) => { try { return JSON.parse(m.sources ?? '[]') as string[] } catch { return [] } })
  const entries = useQuery<Entry>(`SELECT * FROM entries WHERE id IN (${sourceIds.map(() => '?').join(', ') || "''"})`, sourceIds)
  const [renaming, setRenaming] = useState<string | null>(null)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [messages.length, messages.at(-1)?.status])
  if (!chat) return <div className="ask-convo" />
  const remove = async () => { if (await confirmDelete(`Delete "${chat.title}"? Its messages are deleted for good.`)) { await deleteChat(id); replace('/chat') } }
  return (
    <div className="ask-convo">
      <header className="ask-head">
        <button className="icon-btn" aria-label="All chats" onClick={() => navigate('/chat', '', 'back')}><IconChats /></button>
        {renaming !== null ? (
          <form onSubmit={(e) => { e.preventDefault(); if (renaming.trim()) renameChat(id, renaming); setRenaming(null) }} className="ask-rename">
            <input autoFocus value={renaming} onChange={(e) => setRenaming(e.target.value)} onBlur={() => { if (renaming.trim()) renameChat(id, renaming); setRenaming(null) }} aria-label="Chat name" />
          </form>
        ) : (
          <button className="ask-chat-title" onClick={() => setRenaming(chat.title)} aria-label={`${chat.title}. Tap to rename`}>{chat.title}</button>
        )}
      </header>
      <div className="ask-msgs">
        {messages.map((m) => m.role === 'user' ? (
          <div key={m.id} className="ask-q-wrap">
            <div className="ask-q">{m.content}</div>
            {m.status === 'pending' && (navigator.onLine ? <Working inline label="Looking through your notes" /> : <span className="muted small">Waiting for a connection. I'll answer when you're back online.</span>)}
            {m.status === 'error' && <span className="ask-err">{m.error} <button className="link-btn" onClick={() => retry(userId, m.id)}>Try again</button></span>}
          </div>
        ) : (
          <Answer key={m.id} m={m} entries={entries} />
        ))}
        <button className="link-btn danger-text ask-delete" onClick={remove}>Delete chat</button>
        <div ref={end} />
      </div>
    </div>
  )
}

/** An answer: paragraphs, your exact words as quotes, and source chips that open the item. */
function Answer({ m, entries }: { m: ChatMessage; entries: Entry[] }) {
  const ids: string[] = (() => { try { return JSON.parse(m.sources ?? '[]') } catch { return [] } })()
  const sources = ids.map((i) => entries.find((e) => e.id === i)).filter((e): e is Entry => !!e)
  const blocks = m.content.split(/\n+/).map((l) => l.trim()).filter(Boolean)
  return (
    <div className="ask-a">
      {blocks.map((b, i) => b.startsWith('>') ? <blockquote key={i}>{b.replace(/^>\s*/, '')}</blockquote> : <p key={i}>{b}</p>)}
      {sources.length > 0 && (
        <div className="ask-chips">
          {sources.map((e) => {
            const c = sourceChip(e)
            return <button key={e.id} className="src-chip" onClick={() => navigate(...sourceLink(e))}><b>{c.label}</b>{c.detail}</button>
          })}
        </div>
      )}
    </div>
  )
}

/** "Searching Everything ▾", the message box, voice and send. */
function Composer({ onSend, scope, setScope, placeholder }: { onSend: (t: string) => Promise<void>; scope: Scope; setScope: (s: Scope) => void; placeholder: string }) {
  const [text, setText] = useState('')
  const [picking, setPicking] = useState(false)
  const [voice, setVoice] = useState<'idle' | 'rec' | 'busy'>('idle')
  const [error, setError] = useState('')
  const rec = useRef<Awaited<ReturnType<typeof startRecording>> | null>(null)
  const submit = async () => {
    const t = text.trim()
    if (!t) return
    setText('')
    await onSend(t)
  }
  const mic = async () => {
    setError('')
    if (voice === 'idle') {
      try { rec.current = await startRecording(); setVoice('rec') } catch { setError('The microphone is not available.') }
      return
    }
    if (voice !== 'rec' || !rec.current) return
    setVoice('busy')
    try {
      const r = await rec.current.stop()
      const words = await speechToText(r.blob, `chat-${Date.now()}`)
      setText((t) => [t.trim(), words.trim()].filter(Boolean).join(' '))
    } catch {
      setError(navigator.onLine ? 'Could not hear that. Try again or type it.' : 'Voice needs a connection. Type it instead.')
    } finally {
      rec.current = null
      setVoice('idle')
    }
  }
  return (
    <div className="ask-compose">
      <div className="ask-scope">
        <span className="muted small">Searching</span>
        {picking ? SCOPES.map((s) => (
          <button key={s.value} className={`scope-chip${s.value === scope ? ' on' : ''}`} onClick={() => { setScope(s.value); setPicking(false) }}>{s.label}</button>
        )) : (
          <button className="scope-chip" aria-label={`Searching ${SCOPES.find((s) => s.value === scope)!.label}. Change`} onClick={() => setPicking(true)}>{SCOPES.find((s) => s.value === scope)!.label} ▾</button>
        )}
      </div>
      {error && <span className="ask-err">{error}</span>}
      <form className="ask-box" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={voice === 'rec' ? 'Listening... tap the mic to stop' : voice === 'busy' ? 'Writing down what you said...' : placeholder} aria-label="Message" />
        <button type="button" className={`ask-voice${voice === 'rec' ? ' on' : ''}`} aria-label={voice === 'rec' ? 'Stop and use what I said' : 'Voice'} onClick={mic} disabled={voice === 'busy'}><IconMic size={20} /></button>
        <button type="submit" className="ask-send" aria-label="Send" disabled={!text.trim()}><IconSend /></button>
      </form>
    </div>
  )
}
