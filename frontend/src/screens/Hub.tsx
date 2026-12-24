import { useMemo, useRef, useState } from 'react'
import { api } from '../api'
import { Face } from '../components/Avatar'
import Icon from '../components/Icon'
import Mascot from '../components/Mascot'
import Notify from '../components/Notify'
import Sheet from '../components/Sheet'
import { board, newId, nudges, week, type Post } from '../hub'
import { keepPhoto, photoUrl, shrink, usePhoto } from '../photos'
import { countdown, status } from '../plan'
import { dayOf } from '../schedule'
import { useStore } from '../store'

const EMOJI = ['❤️', '👏', '😂', '💪', '🎉']
const NUDGES = ['Time for your cards!', 'You’ve got this. Just 10 cards?', 'Study together tonight?', 'So proud of you. Keep going!']

function ago(t: number): string {
  const min = Math.floor((Date.now() - t) / 6e4)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })
}

export default function Hub() {
  const { session, outline, plans, version, syncProblem } = useStore()
  const [writing, setWriting] = useState(false)
  const [nudging, setNudging] = useState<{ id: string; name: string } | null>(null)
  const [open, setOpen] = useState('')
  const today = dayOf(Date.now()), me = session?.user || ''
  const people = outline?.people || [], users = people.map((p) => p.id)
  const name = (id: string) => (id === me ? 'You' : people.find((p) => p.id === id)?.name || '')
  const posts = useMemo(() => board(plans, users), [plans, outline, version])
  const pokes = nudges(plans, users, me, Date.now() - 864e5)
  const post = posts.find((p) => p.ref === open)

  if (!session || !outline) return (
    <>
      <header className="head"><h1>Hub</h1></header>
      <section className="hero words"><Mascot mood="sleepy" size={130} /><h2>{session ? 'Getting the hub' : 'Sign in first'}</h2><p>{!session ? 'The hub is shared between the three of you, so it needs the server.' : syncProblem ? 'Connect to the internet once, then you can read it offline too.' : 'This takes a few seconds the first time.'}</p></section>
    </>
  )
  return (
    <>
      <header className="head"><h1>Hub</h1></header>
      <div className="cols rail"><div>
      {pokes.map((n) => (
        <section key={n.user + n.key} className={'poke p' + n.user}>
          <Face user={n.user} size={44} />
          <div><strong>{name(n.user)} nudged you</strong><p>{n.text}</p><small>{ago(n.t)}</small></div>
          <button className="button soft" onClick={() => setNudging({ id: n.user, name: name(n.user) })}>Reply</button>
        </section>
      ))}
      <Notify ask />

      <h3>Today</h3>
      <section className="list">
        {[...people].sort((a, b) => Number(b.id === me) - Number(a.id === me)).map((p) => {
          const cards = plans.get(p.id, 'day:' + today), exam = countdown(plans.get(p.id, 'exam'), today), days = week(plans, p.id, today), full = days.filter((d) => d === 1).length
          const block = plans.blocks(p.id, outline.blocks, today).filter((b) => b.start <= today && b.done < b.items.length).sort((a, b) => a.end - b.end)[0]
          return (
            <div key={p.id} className={'mate p' + p.id}>
              <Face user={p.id} size={48} />
              <div>
                <strong>{name(p.id)}</strong>
                <small>{!cards ? 'No cards yet today' : cards[1] ? `${cards[0]} of ${cards[1]} cards` : 'No cards due today'}</small>
                {block && <small className={block.behind || today > block.end ? 'late' : ''}>{block.name}: {status(block, today).toLowerCase()}</small>}
                {exam && <small>{exam}</small>}
                <span className="week" role="img" aria-label={`All cards done on ${full} of the last 7 days`}>{days.map((d, i) => <i key={i} className={d === 1 ? 'full' : d ? 'some' : ''} />)}</span>
              </div>
              {p.id !== me && <button className="button soft" aria-label={`Nudge ${p.name}`} onClick={() => setNudging(p)}>Nudge</button>}
            </div>
          )
        })}
      </section>
      <p className="foot">The dots are the last 7 days. A full dot means all cards done.</p>

      </div><div>
      <h3>Board</h3>
      <button className="panel compose" onClick={() => setWriting(true)}><Face user={me} size={40} /><span>Write something</span><Icon name="picture" /></button>
      {!posts.length && <section className="list gap"><p className="empty">No posts yet. Say hi, or share a photo of your notes.</p></section>}
      {posts.map((p) => (
        <article key={p.ref} className={'post p' + p.user}>
          <Head user={p.user} name={name(p.user)} t={p.t} />
          {p.text && <p className="post-text">{p.text}</p>}
          {p.photo && <Photo id={p.photo} />}
          <Likes post={p} />
          {p.comments.slice(-2).map((c) => <p key={c.user + c.key} className="said"><strong>{name(c.user)}</strong> {c.text}</p>)}
          <button className="link" onClick={() => setOpen(p.ref)}><Icon name="comment" size={18} />{!p.comments.length ? 'Comment' : p.comments.length === 1 ? '1 comment' : `${p.comments.length} comments`}</button>
        </article>
      ))}
      </div></div>

      {writing && <Write onClose={() => setWriting(false)} />}
      {nudging && <Nudge to={nudging} onClose={() => setNudging(null)} />}
      {post && <Thread post={post} name={name} onClose={() => setOpen('')} />}
    </>
  )
}

function Head({ user, name, t }: { user: string; name: string; t: number }) {
  return <header className="by"><Face user={user} size={40} /><span><strong>{name}</strong><small>{ago(t)}</small></span></header>
}

function Photo({ id }: { id: string }) {
  const { session } = useStore()
  const src = usePhoto(id, session!.token)
  const [big, setBig] = useState(false)
  if (!src) return <div className="photo wait">{src === null ? 'This photo will load when you’re online.' : ''}</div>
  return <>
    <button className="photo" aria-label="Open photo" onClick={() => setBig(true)}><img src={src} alt="" /></button>
    {big && <div className="zoom" onKeyDown={(e) => { if (e.key === 'Escape') setBig(false) }} role="dialog" aria-modal="true" aria-label="Photo"><div className="zoom-scroll" onClick={() => setBig(false)}><img src={src} alt="" /></div><button className="round" autoFocus aria-label="Close" onClick={() => setBig(false)}><Icon name="close" /></button></div>}
  </>
}

function Likes({ post }: { post: Post }) {
  const { session, recordPlan } = useStore()
  const mine = post.likes.find((l) => l.user === session!.user)?.emoji
  return (
    <div className="likes" role="group" aria-label="Reactions">
      {EMOJI.map((e) => {
        const n = post.likes.filter((l) => l.emoji === e).length
        return <button key={e} aria-pressed={mine === e} aria-label={`${e}${n ? `, ${n}` : ''}`} onClick={() => recordPlan([['like:' + post.ref, mine === e ? null : [e]]])}>{e}{n > 0 && <b>{n}</b>}</button>
      })}
    </div>
  )
}

function Thread({ post, name, onClose }: { post: Post; name: (id: string) => string; onClose: () => void }) {
  const { session, recordPlan, syncNow } = useStore()
  const [text, setText] = useState('')
  const [sure, setSure] = useState(false)
  const me = session!.user
  const send = () => { if (!text.trim()) return; recordPlan([[`say:${post.ref}:${newId()}`, [text.trim()]]]); setText(''); syncNow() }
  const remove = () => {
    onClose()
    recordPlan([[post.key, null]])
    if (post.photo) api.dropPhoto(session!.token, post.photo).catch(() => {})
    syncNow()
  }
  return (
    <Sheet title="Comments" onClose={onClose}>
      {!post.comments.length && <p className="muted">Be the first to comment.</p>}
      <div className="thread">
        {post.comments.map((c) => (
          <div key={c.user + c.key} className={'p' + c.user}>
            <Head user={c.user} name={name(c.user)} t={c.t} />
            <p>{c.text}</p>
            {c.user === me && <button className="link" aria-label="Remove comment" onClick={() => { recordPlan([[c.key, null]]); syncNow() }}><Icon name="close" size={18} /></button>}
          </div>
        ))}
      </div>
      <form className="say" onSubmit={(e) => { e.preventDefault(); send() }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Add a comment" aria-label="Comment" enterKeyHint="send" />
        <button className="button" disabled={!text.trim()}>Send</button>
      </form>
      {post.user === me && (sure
        ? <button className="button red wide" onClick={remove}>Remove this post for everyone</button>
        : <button className="link danger" onClick={() => setSure(true)}>Remove post</button>)}
    </Sheet>
  )
}

function Write({ onClose }: { onClose: () => void }) {
  const { session, recordPlan, syncNow, say } = useStore()
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState('')
  const [busy, setBusy] = useState(false)
  const pick = useRef<HTMLInputElement>(null)
  async function choose(file?: File) {
    if (!file) return
    setBusy(true)
    try { setPhoto(await shrink(file)) } catch { say('That picture can’t be opened. Try another one.') }
    setBusy(false)
  }
  async function post() {
    setBusy(true)
    let id = ''
    if (photo) {
      try { id = (await api.addPhoto(session!.token, photo)).id } catch { setBusy(false); return say('The photo couldn’t be sent. Check your internet connection and try again.') }
      keepPhoto(id, photo)
    }
    recordPlan([['post:' + newId(), id ? [text.trim(), id] : [text.trim()]]])
    syncNow()
    onClose()
  }
  return (
    <Sheet title="New post" onClose={onClose}>
      <textarea className="write" rows={4} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="What’s on your mind?" aria-label="Post" />
      {photo && <div className="photo"><img src={photoUrl(photo)} alt="Your photo" /><button className="round" aria-label="Remove photo" onClick={() => setPhoto('')}><Icon name="close" /></button></div>}
      <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => { choose(e.target.files?.[0]); e.target.value = '' }} />
      <div className="pair ends">
        <button className="button soft" disabled={busy} onClick={() => pick.current!.click()}>{photo ? 'Change photo' : 'Add a photo'}</button>
        <button className="button" disabled={busy || (!text.trim() && !photo)} onClick={post}>{busy && photo ? 'Sending' : 'Post'}</button>
      </div>
    </Sheet>
  )
}

function Nudge({ to, onClose }: { to: { id: string; name: string }; onClose: () => void }) {
  const { recordPlan, syncNow, say } = useStore()
  const [text, setText] = useState('')
  const send = (words: string) => {
    if (!words.trim()) return
    recordPlan([[`nudge:${to.id}:${newId()}`, [words.trim()]]])
    syncNow()
    say(navigator.onLine ? `Nudge sent to ${to.name}.` : `You’re offline. ${to.name} gets it when you’re back online.`)
    onClose()
  }
  return (
    <Sheet title={`Nudge ${to.name}`} onClose={onClose}>
      {NUDGES.map((n) => <button key={n} className="option" onClick={() => send(n)}><strong>{n}</strong></button>)}
      <form className="say" onSubmit={(e) => { e.preventDefault(); send(text) }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Or write your own" aria-label="Your own message" enterKeyHint="send" />
        <button className="button" disabled={!text.trim()}>Send</button>
      </form>
    </Sheet>
  )
}
