import { useEffect, useMemo, useState } from 'react'
import { API_URL } from '../api'
import { Buddy, Face } from '../components/Avatar'
import Icon from '../components/Icon'
import Mascot from '../components/Mascot'
import { cardReady } from '../deck/library'
import { buildQueue } from '../schedule'
import { useStore } from '../store'

const ios = /iPhone|iPad/.test(navigator.userAgent)
const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export default function Today({ onStudy, onLibrary, onAccount }: { onStudy: () => void; onLibrary: (deck?: string) => void; onAccount: () => void }) {
  const { decks, cards, chosen, waiting, progress, version, saving, unsent, syncProblem, session } = useStore()
  const [now, setNow] = useState(Date.now)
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
            {q.next ? <button className="button light wide" onClick={onStudy}>{done ? 'Continue' : 'Start'}</button>
              : <p className="wait">Next card in {Math.max(1, Math.ceil((q.waitUntil! - now) / 6e4))} min</p>}
          </> : <>
            <Buddy user={session?.user} mood="excited" size={130} />
            <h2>Done for today!</h2>
            <p>{done ? `You answered ${done} ${done === 1 ? 'card' : 'cards'}. ` : ''}New cards arrive at 4 am.</p>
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
      </>}
      {API_URL && session && unsent > 0 && <p className="foot">{syncProblem === 'offline' ? 'Offline. Your answers are safe here and will sync later.' : syncProblem ? 'Couldn’t sync just now. Your answers are safe here.' : 'Syncing…'}</p>}
    </>
  )
}
