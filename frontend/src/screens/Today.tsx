import { useEffect, useMemo, useState } from 'react'
import { API_URL } from '../api'
import { Buddy, Face } from '../components/Avatar'
import CardList from '../components/CardList'
import Icon from '../components/Icon'
import Mascot from '../components/Mascot'
import { cardReady } from '../deck/library'
import Sheet from '../components/Sheet'
import { buildQueue, Code, daysToStart, keepsMissing, misses, NEW_KEY } from '../schedule'
import { useStore, type StudyCard } from '../store'

const ios = /iPhone|iPad/.test(navigator.userAgent)
const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export default function Today({ onStudy, onLibrary, onAccount }: { onStudy: (practice?: StudyCard[]) => void; onLibrary: (deck?: string) => void; onAccount: () => void }) {
  const { decks, cards, chosen, waiting, progress, version, saving, unsent, syncProblem, session } = useStore()
  const [now, setNow] = useState(Date.now)
  const [sheet, setSheet] = useState<'' | 'new' | 'missing'>('')
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000), seen = () => setNow(Date.now())
    document.addEventListener('visibilitychange', seen)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', seen) }
  }, [])
  const q = useMemo(() => buildQueue(progress, cards, now), [progress, cards, now, version])
  const done = useMemo(() => progress.answeredOn(now), [progress, now, version])

  // How far along each ticked topic is.
  const topics = useMemo(() => decks.flatMap((deck) => {
    const on = chosen.get(deck.id)!
    return deck.topics.map((t) => {
      const mine = [...t.cards].filter((c) => on.has(c))
      return { deck, t, total: mine.length, seen: mine.filter((c) => progress.state(deck.keys[c]).card).length }
    }).filter((x) => x.total)
  }), [decks, chosen, progress, version])

  const missing = useMemo(() => [...new Map(cards.filter((c) => keepsMissing(progress.state(c.key))).map((c) => [c.key, c])).values()], [cards, progress, version])
  // Ticked cards not seen yet, with or without their pictures.
  const unseen = useMemo(() => decks.reduce((n, d) => { for (const k of chosen.get(d.id)!) { const s = progress.state(d.keys[k]); if (!s.card && !s.paused) n++ } return n }, 0), [decks, chosen, progress, version])

  const deckWaiting = waiting ? decks.find((d) => [...chosen.get(d.id)!].some((k) => !cardReady(d, k))) : undefined
  const share = done + q.left ? done / (done + q.left) : 0

  return (
    <>
      <header className="head">
        <div>
          <p className="muted">{new Date(now).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1>{session ? `Hi, ${session.name}` : 'Today'}</h1>
        </div>
        <button className="face-button" onClick={onAccount} aria-label="Account"><Face user={session?.user} size={52} /></button>
      </header>

      {ios && !installed && (
        <section className="panel notice">
          <Icon name="share" />
          <p><strong>Add The Match to your Home Screen first.</strong> Tap Share, then Add to Home Screen. Decks added here in the browser won’t appear in the installed app.</p>
        </section>
      )}

      {!decks.length ? (
        <section className="hero words">
          <Mascot size={150} />
          <h2>Start with a deck</h2>
          <p>Add any Anki deck file, pick what you’re studying, and your cards appear here each day.</p>
          <button className="button light wide" onClick={() => onLibrary()}>Add a deck</button>
        </section>
      ) : (
        <section className={cards.length && q.left ? 'hero' : 'hero words'}>
          {!cards.length ? <>
            <Mascot mood={waiting ? 'sleepy' : 'happy'} size={130} />
            <h2>{waiting ? 'Almost ready' : 'What are you studying?'}</h2>
            <p>{waiting ? 'Your cards appear as soon as their pictures are saved on this device.' : 'Tick the topics you’re working on and today’s cards will be here.'}</p>
            <button className="button light wide" onClick={() => onLibrary(decks[0].id)}>{waiting ? 'See progress' : 'Choose topics'}</button>
          </> : q.left ? <>
            <Mascot mood={q.next ? 'happy' : 'sleepy'} size={118} />
            <p className="big">{q.left}</p>
            <p className="big-label">{q.left === 1 ? 'card left today' : 'cards left today'}</p>
            <p>{[q.review && `${q.review} to review`, q.fresh && `${q.fresh} new`].filter(Boolean).join(', ')}</p>
            {done > 0 && <div className="bar" role="img" aria-label={`${Math.round(share * 100)}% done`}><i style={{ transform: `scaleX(${share})` }} /></div>}
            {q.next ? <button className="button light wide" onClick={() => onStudy()}>{done ? 'Continue' : 'Start'}</button>
              : <p className="wait">Next card in {Math.max(1, Math.ceil((q.waitUntil! - now) / 6e4))} min</p>}
          </> : <>
            <Buddy user={session?.user} mood="excited" size={130} />
            <h2>Done for today!</h2>
            <p>{done ? `You answered ${done} ${done === 1 ? 'card' : 'cards'}. ` : ''}{progress.newPerDay && unseen ? 'New cards arrive at 4 am.' : 'See you tomorrow.'}</p>
          </>}
        </section>
      )}

      {waiting > 0 && cards.length > 0 && (
        <button className="panel row-button" onClick={() => onLibrary(deckWaiting?.id)}>
          <Icon name="picture" />
          <span><strong>{waiting.toLocaleString()} cards are waiting for pictures</strong><small>{saving ? `Saving ${Math.round((saving.done / saving.total) * 100)}%` : 'Tap to add them'}</small></span>
          <Icon name="next" size={18} />
        </button>
      )}

      {topics.length > 0 && <>
        <h3>Studying now</h3>
        <section className="list">
          {topics.map(({ deck, t, total, seen }) => (
            <button key={deck.id + t.path} className="topic-row" onClick={() => onLibrary(deck.id)}>
              <span><strong>{t.name}</strong><small>{seen.toLocaleString()} of {total.toLocaleString()} started</small></span>
              <span className="meter" aria-hidden="true"><i style={{ transform: `scaleX(${seen / total})` }} /></span>
            </button>
          ))}
        </section>
        <section className="list extras">
          <button className="topic-row" onClick={() => setSheet('new')}>
            <span><strong>New cards a day</strong><small>{finish(unseen, progress.newPerDay, progress.startedOn(now), now)}</small></span>
            <b>{progress.newPerDay}</b><Icon name="next" size={18} />
          </button>
          {missing.length > 0 && (
            <button className="topic-row" onClick={() => setSheet('missing')}>
              <span><strong>Cards you keep missing</strong><small>Extra practice, whenever you like</small></span>
              <b>{missing.length}</b><Icon name="next" size={18} />
            </button>
          )}
        </section>
      </>}
      {sheet === 'new' && <NewCards unseen={unseen} started={progress.startedOn(now)} now={now} onClose={() => setSheet('')} />}
      {sheet === 'missing' && missing.length > 0 && (
        <Sheet title="Cards you keep missing" onClose={() => setSheet('')}>
          <p className="muted">Forgotten 3 times or more. A card leaves this list once you get it right 3 times in a row in your daily cards.</p>
          <button className="button wide" onClick={() => { setSheet(''); onStudy(missing) }}>Practise {missing.length === 1 ? 'it' : `all ${missing.length}`}</button>
          <CardList cards={missing.map((c) => ({ ...c, note: `${c.topic}, missed ${misses(progress.state(c.key))} times` }))} />
        </Sheet>
      )}
      {API_URL && session && unsent > 0 && <p className="foot">{syncProblem === 'offline' ? 'Offline. Your answers are safe here and will sync later.' : syncProblem ? 'Couldn’t sync just now. Your answers are safe here.' : 'Syncing…'}</p>}
    </>
  )
}

/** When every ticked card will have been seen once, in words. */
function finish(unseen: number, perDay: number, started: number, now: number): string {
  if (!unseen) return 'You’ve seen every ticked card'
  const days = daysToStart(unseen, perDay, started)
  if (days === null) return 'Only cards you’ve already seen'
  if (!days) return 'You’ll have seen every ticked card today'
  const d = new Date(now)
  d.setDate(d.getDate() + days)
  return `You’ll have seen every ticked card by ${d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: d.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric' })}`
}

function NewCards({ unseen, started, now, onClose }: { unseen: number; started: number; now: number; onClose: () => void }) {
  const { progress, record } = useStore()
  const [n, setN] = useState(progress.newPerDay)
  return (
    <Sheet title="New cards a day" onClose={onClose}>
      <p className="amount">{n}</p>
      <input type="range" min={0} max={200} step={5} value={n} aria-label="New cards a day" onChange={(e) => setN(Number(e.target.value))} />
      <p className="muted centre">{finish(unseen, n, started, now)}. {n ? 'They’re shared evenly between your ticked topics. Cards you’ve already seen come on top.' : ''}</p>
      <button className="button wide" onClick={() => { if (n !== progress.newPerDay) record(NEW_KEY, Code.newPerDay, n); onClose() }}>Save</button>
    </Sheet>
  )
}
