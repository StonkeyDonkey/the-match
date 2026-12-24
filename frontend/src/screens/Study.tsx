import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Buddy } from '../components/Avatar'
import CardFrame from '../components/CardFrame'
import Icon from '../components/Icon'
import Sheet from '../components/Sheet'
import { useDayTotal } from '../dayTotal'
import { prepareCard, type Ready } from '../deck/prepare'
import { buildQueue, choices, Code, type Ev } from '../schedule'
import { useStore, type StudyCard } from '../store'

const NAMES = ['Forgot', 'Hard', 'Got it', 'Easy']

/** Today's cards, or extra practice with a given list. Practice never changes when a card comes back. */
export default function Study({ practice, onClose }: { practice?: StudyCard[]; onClose: () => void }) {
  const { session, cards, progress, record, version, syncNow, say } = useStore()
  const [now, setNow] = useState(Date.now)
  const [forced, setForced] = useState<StudyCard | null>(null) // the card an undo brings back
  const [back, setBack] = useState(false)
  const [menu, setMenu] = useState(false)
  const [zoom, setZoom] = useState('')
  const [ready, setReady] = useState<{ card: StudyCard; r: Ready } | null>(null)
  const [round, setRound] = useState(practice || []) // practice cards still to go
  const history = useRef<{ e?: Ev; card: StudyCard; round: StudyCard[] }[]>([])
  const cache = useRef(new Map<string, { card: StudyCard; r: Promise<Ready> }>())

  const q = useMemo(() => (practice ? { next: round[0] || null, then: round[1] || null, left: round.length, review: round.length, fresh: 0, waitUntil: null } : buildQueue(progress, cards, now)), [practice, round, progress, cards, now, version])
  const card = forced || q.next
  const done = useMemo(() => (practice ? practice.length - round.length : progress.answeredOn(now)), [practice, round, progress, now, version])

  // Closing the phone in the middle still counts what was done. Runs before the store's own sync on hiding.
  const tell = useDayTotal(), count = useRef(() => {})
  useEffect(() => { count.current = () => { if (!practice) tell(done, q.left) }; if (!q.left) count.current() })
  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') count.current() }
    document.addEventListener('visibilitychange', hide, true)
    return () => document.removeEventListener('visibilitychange', hide, true)
  }, [])

  const prepare = useCallback((c: StudyCard) => {
    let hit = cache.current.get(c.key)
    if (!hit) {
      cache.current.set(c.key, hit = { card: c, r: prepareCard(c.deck, c.k) })
      for (const [key, old] of cache.current) if (cache.current.size > 4) { cache.current.delete(key); old.r.then((r) => r.release(), () => {}) } else break
    }
    return hit.r
  }, [])

  // The card appears only once all of it, pictures included, is loaded.
  const key = card?.key
  useEffect(() => {
    if (!card) return
    let gone = false
    prepare(card).then((r) => { if (!gone) setReady({ card, r }) }, () => {
      if (gone) return
      cache.current.delete(card.key)
      say('This card couldn’t be opened. Remove the deck and add it again.')
    })
    // Have the likely next one ready too.
    const after = q.next === card ? q.then : q.next
    if (after) prepare(after).catch(() => {})
    return () => { gone = true }
  }, [key])
  useEffect(() => () => { cache.current.forEach((c) => c.r.then((r) => r.release(), () => {})); syncNow() }, [])
  useEffect(() => { // while waiting for a 10-minute card
    if (card) return
    const t = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(t)
  }, [card])

  const shown = ready && ready.card.key === key ? ready : null
  const options = useMemo(() => (card ? choices(progress, card.key, now) : []), [key, now, version])

  function act(code: number) {
    if (!card) return
    history.current.push({ e: practice && code < Code.pause ? undefined : record(card.key, code), card, round })
    if (practice) setRound(code === Code.forgot ? [...round.slice(1), card] : round.slice(1))
    setForced(null); setBack(false); setMenu(false); setNow(Date.now())
  }
  const reveal = () => { if (shown) setBack(true) }
  const grade = (g: number) => { if (shown && back) act(g) }
  function undo() {
    const last = history.current.pop()
    if (!last) return
    if (last.e) record(last.card.key, Code.undo, last.e[0])
    if (practice) setRound(last.round)
    else setForced(last.card)
    setBack(false); setNow(Date.now())
  }
  function onKey(e: KeyboardEvent) {
    if (menu || zoom) { if (e.key === 'Escape') { setMenu(false); setZoom('') } return }
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === ' ' || e.key === 'Enter') { if ((e.target as Element).closest?.('button, summary')) return; e.preventDefault(); if (back) grade(3); else reveal() }
    else if (/^[1-4]$/.test(e.key)) grade(Number(e.key))
    else if (e.key === 'u' || e.key === 'z') undo()
    else if (e.key === 'Escape') onClose()
  }
  const keys = useRef(onKey)
  useEffect(() => { keys.current = onKey })
  useEffect(() => {
    const k = (e: KeyboardEvent) => keys.current(e)
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [])

  const total = done + q.left
  return (
    <div className="study">
      <header>
        <button className="round" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        <div className="study-progress">
          <div className="bar" role="img" aria-label={`${done} done, ${q.left} left`}><i style={{ transform: `scaleX(${total ? done / total : 1})` }} /></div>
          <small>{q.left} left</small>
          {!practice && q.left > 0 && <small>{q.fresh} new, {q.review} seen before</small>}
        </div>
        <button className="round" onClick={undo} disabled={!history.current.length} aria-label="Undo"><Icon name="undo" /></button>
        <button className="round" onClick={() => setMenu(true)} disabled={!card} aria-label="More"><Icon name="more" /></button>
      </header>

      {card ? <>
        {!practice && (progress.state(card.key).card ? <p className="kind">Seen before</p> : <p className="kind new">New card</p>)}
        <div className={shown ? 'paper' : 'paper loading'}>
          <CardFrame html={shown ? (back ? shown.r.back : shown.r.front) : ''} css={shown?.r.css || ''} onTap={reveal} onPicture={setZoom} onKey={(e) => keys.current(e)} />
        </div>
        <footer>
          {!back ? <button className="button wide" onClick={reveal} disabled={!shown}>Show answer</button> : (
            <div className={practice ? 'grades two' : 'grades'}>
              {practice ? [1, 3].map((g) => <button key={g} className={'grade g' + g} onClick={() => grade(g)}><strong>{g === 1 ? 'Missed it' : 'Knew it'}</strong><small>{g === 1 ? 'see it again' : 'next card'}</small></button>)
                : options.map(({ grade: g, wait }) => <button key={g} className={'grade g' + g} onClick={() => grade(g)}><strong>{NAMES[g - 1]}</strong><small>{wait}</small></button>)}
            </div>
          )}
        </footer>
      </> : (
        <div className="finished">
          <Buddy user={session?.user} mood={q.waitUntil ? 'tired' : 'excited'} size={170} />
          <h1>{practice ? 'Nice practice!' : q.waitUntil ? 'Take a short break' : 'Done for today!'}</h1>
          <p className="muted">{practice ? 'These cards still come back on their usual days.' : q.waitUntil ? `${q.left} ${q.left === 1 ? 'card comes' : 'cards come'} back in ${Math.max(1, Math.ceil((q.waitUntil - now) / 6e4))} min.` : `You answered ${done} ${done === 1 ? 'card' : 'cards'}.`}</p>
          <button className="button" onClick={onClose}>Back to Today</button>
        </div>
      )}

      {menu && card && (
        <Sheet title="This card" onClose={() => setMenu(false)}>
          {!practice && <button className="option" onClick={() => act(Code.skip)}><strong>Skip until tomorrow</strong><small>It comes back at 4 am.</small></button>}
          <button className="option" onClick={() => act(Code.pause)}><strong>Pause this card</strong><small>You won’t see it until you resume it in Library.</small></button>
        </Sheet>
      )}
      {zoom && <Zoom src={zoom} onClose={() => setZoom('')} />}
    </div>
  )
}

function Zoom({ src, onClose }: { src: string; onClose: () => void }) {
  const [big, setBig] = useState(false)
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => close.current?.focus(), [])
  return (
    <div className="zoom" role="dialog" aria-modal="true" aria-label="Picture">
      <div className="zoom-scroll"><img src={src} alt="" className={big ? 'big' : ''} onClick={() => setBig(!big)} /></div>
      <button ref={close} className="round" onClick={onClose} aria-label="Close picture"><Icon name="close" /></button>
      <p>{big ? 'Tap to fit' : 'Tap to enlarge'}</p>
    </div>
  )
}
