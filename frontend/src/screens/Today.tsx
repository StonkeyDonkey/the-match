import { useEffect, useMemo, useState } from 'react'
import { API_URL } from '../api'
import { Buddy, Face } from '../components/Avatar'
import CardList from '../components/CardList'
import Icon from '../components/Icon'
import Mascot, { Title } from '../components/Mascot'
import { chosenCards } from '../chosen'
import { useDayTotal } from '../dayTotal'
import { cardReady } from '../deck/library'
import Sheet from '../components/Sheet'
import { awayFor, buildQueue, Code, dayOf, daysToStart, editToday, keepsMissing, misses, MIX_KEY, NEW_KEY, type Queue } from '../schedule'
import { matching } from '../match'
import { countdown, sayDay, status, suggestPerDay } from '../plan'
import { countFeels, feel, FEELS, FEEL_NAMES } from '../stats'
import { useStore, type StudyCard } from '../store'

const ios = /iPhone|iPad/.test(navigator.userAgent)
const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export default function Today({ onStudy, onLibrary, onPlan, onStatistics, onAccount }: { onStudy: (practice?: StudyCard[]) => void; onLibrary: (deck?: string) => void; onPlan: () => void; onStatistics: () => void; onAccount: () => void }) {
  const { decks, cards, chosen, waiting, progress, version, saving, unsent, syncProblem, session, plans, outline } = useStore()
  const [now, setNow] = useState(Date.now)
  const [sheet, setSheet] = useState<'' | 'today' | 'easy' | 'new' | 'missing'>('')
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000), seen = () => setNow(Date.now())
    document.addEventListener('visibilitychange', seen)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', seen) }
  }, [])
  const q = useMemo(() => buildQueue(progress, cards, now), [progress, cards, now, version])
  const full = useMemo(() => buildQueue(progress, cards, now, true), [progress, cards, now, version])
  const postponed = full.left - q.left
  const feels = useMemo(() => countFeels(progress, q.due), [progress, q])
  const done = useMemo(() => progress.answeredOn(now), [progress, now, version])
  const started = useMemo(() => progress.answered().length > 0, [progress, version])

  // How far along each ticked topic is.
  const topics = useMemo(() => decks.flatMap((deck) => deck.topics.map((t) => {
    const mine = [...chosenCards([t], progress)] // not those of a topic that only shares cards with a ticked one
    return { deck, t, total: mine.length, seen: mine.filter((c) => progress.state(deck.keys[c]).card).length }
  }).filter((x) => x.total)), [decks, progress, version])

  const missing = useMemo(() => [...new Map(cards.filter((c) => keepsMissing(progress.state(c.key))).map((c) => [c.key, c])).values()], [cards, progress, version])
  // Ticked cards not seen yet, with or without their pictures.
  const unseen = useMemo(() => decks.reduce((n, d) => { for (const k of chosen.get(d.id)!) { const s = progress.state(d.keys[k]); if (!s.card && !s.paused) n++ } return n }, 0), [decks, chosen, progress, version])

  const today = dayOf(now)
  const plan = useMemo(() => (session && outline ? plans.blocks(session.user, outline.blocks, today).filter((b) => b.start <= today && b.done < b.items.length) : []), [plans, session, outline, today, version])

  // Today isn't on screen while studying, so this also runs right after.
  const tell = useDayTotal()
  useEffect(() => tell(done, q.left), [tell, done, q.left, today])
  const exam = session ? countdown(plans.get(session.user, 'exam'), today) : ''

  const deckWaiting = waiting ? decks.find((d) => [...chosen.get(d.id)!].some((k) => !cardReady(d, k))) : undefined
  const share = done + q.left ? done / (done + q.left) : 0

  return (
    <>
      <Title width={124} />
      <header className="head">
        <div>
          <p className="muted">{new Date(now).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1>{session ? `Hi, ${session.name}` : 'Today'}</h1>
          {exam && <p className="exam">{exam}</p>}
        </div>
        <button className="face-button" onClick={onAccount} aria-label="Account"><Face user={session?.user} size={52} /></button>
      </header>

      {ios && !installed && (
        <section className="panel notice">
          <Icon name="share" />
          <p><strong>Add The Match to your Home Screen first.</strong> Tap Share, then Add to Home Screen. Decks added here in the browser won’t appear in the installed app.</p>
        </section>
      )}

      <div className="cols"><div>
      {!decks.length ? (
        <section className="hero words">
          <Mascot size={150} />
          <h2>Start with a deck</h2>
          <p>Add any Anki deck file, pick what you’re studying, and your cards appear here each day.</p>
          <button className="button light wide" onClick={() => onLibrary()}>Add a deck</button>
        </section>
      ) : (
        <section className={cards.length && q.left ? 'hero' : 'hero words'}>
          {full.left > 0 && <button className="edit" onClick={() => setSheet('today')} aria-label="Edit today’s cards">Edit</button>}
          {!cards.length ? <>
            <Mascot mood={waiting ? 'sleepy' : 'happy'} size={130} />
            <h2>{waiting ? 'Almost ready' : 'What are you studying?'}</h2>
            <p>{waiting ? 'Your cards appear as soon as their pictures are saved on this device.' : 'Tick the topics you’re working on and today’s cards will be here.'}</p>
            <button className="button light wide" onClick={() => onLibrary(decks[0].id)}>{waiting ? 'See progress' : 'Choose topics'}</button>
          </> : q.left ? <>
            <Mascot mood={q.next ? 'happy' : 'sleepy'} size={118} />
            <p className="big">{q.left}</p>
            <p className="big-label">{q.left === 1 ? 'card left today' : 'cards left today'}</p>
            <ul className="kinds"><li><b>{q.fresh}</b> new</li><li><b>{q.review}</b> seen before</li>{postponed > 0 && <li><b>{postponed}</b> postponed</li>}</ul>
            {feels.early < q.review && <p className="feels">Seen before: {[...FEELS].reverse().filter((f) => feels[f]).map((f) => `${feels[f]} ${FEEL_NAMES[f].toLowerCase()}`).join(' · ')}</p>}
            {done > 0 && <div className="bar" role="img" aria-label={`${Math.round(share * 100)}% done`}><i style={{ transform: `scaleX(${share})` }} /></div>}
            {q.next ? <button className="button light wide" onClick={() => onStudy()}>{done ? 'Continue' : 'Start'}</button>
              : <p className="wait">Next card in {Math.max(1, Math.ceil((q.waitUntil! - now) / 6e4))} min</p>}
          </> : <>
            <Buddy user={session?.user} mood="excited" size={130} />
            <h2>Done for today!</h2>
            <p>{done ? `You answered ${done} ${done === 1 ? 'card' : 'cards'}. ` : ''}{postponed > 0 ? `${postponed} postponed. ` : ''}{progress.newPerDay && unseen ? 'New cards arrive at 4 am.' : 'See you tomorrow.'}</p>
          </>}
        </section>
      )}

      {feels.easy > 0 && (
        <button className="panel row-button" onClick={() => setSheet('easy')}>
          <Icon name="today" />
          <span><strong>{Math.round((feels.easy / q.review) * 100)}% of today’s seen-before cards are easy for you</strong><small>Busy day? Postpone {feels.easy === 1 ? 'that one' : `those ${feels.easy}`}</small></span>
          <Icon name="next" size={18} />
        </button>
      )}

      {waiting > 0 && cards.length > 0 && (
        <button className="panel row-button" onClick={() => onLibrary(deckWaiting?.id)}>
          <Icon name="picture" />
          <span><strong>{waiting.toLocaleString()} cards are waiting for pictures</strong><small>{saving ? `Saving ${Math.round((saving.done / saving.total) * 100)}%` : 'Tap to add them'}</small></span>
          <Icon name="next" size={18} />
        </button>
      )}

      {plan.length > 0 && <>
        <h3>Your plan</h3>
        <section className="list">
          {plan.map((b) => {
            const n = b.items.filter((i) => !i.done && i.day <= today).length
            return (
              <button key={b.name} className="topic-row" onClick={onPlan}>
                <span><strong>{b.name}</strong><small>{n ? `${n} ${n === 1 ? 'topic' : 'topics'} to read today` : 'Nothing left to read today'}</small></span>
                <small className={b.behind || today > b.end ? 'pill late' : 'pill'}>{status(b, today)}</small>
              </button>
            )
          })}
        </section>
      </>}
      </div><div>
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
            <span><strong>New cards a day</strong><small>{finish(unseen, progress.newPerDay, progress.newPerDay - Math.max(0, progress.newOn(now) - progress.startedOn(now)), now)}</small></span>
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
      {started && <section className="list extras">
        <button className="topic-row" onClick={onStatistics}>
          <span><strong>Your statistics</strong><small>Which cards are easy or hard for you, and how it’s going</small></span>
          <Icon name="next" size={18} />
        </button>
      </section>}
      </div></div>
      {(sheet === 'today' || sheet === 'easy') && <EditToday q={q} full={full} easy={sheet === 'easy'} onClose={() => setSheet('')} />}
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

const WAITS = [1, 2, 3, 7, 14]
const inDays = (n: number) => (n === 1 ? 'Tomorrow' : n === 7 ? 'In a week' : n === 14 ? 'In 2 weeks' : `In ${n} days`)

/** `easy` opens it with the easy cards already postponed. */
function EditToday({ q, full, easy, onClose }: { q: Queue<StudyCard>; full: Queue<StudyCard>; easy: boolean; onClose: () => void }) {
  const { progress, cards, record } = useStore()
  const tell = useDayTotal()
  const [n, setN] = useState(q.fresh)
  // Hard ones first and easy ones last, so the slider postpones easy cards first.
  const [line] = useState(() => { const rank = new Map(full.due.map((c) => [c.key, FEELS.indexOf(feel(progress.state(c.key)))])); return [...full.due].sort((a, b) => rank.get(a.key)! - rank.get(b.key)!) })
  const [easyKeys] = useState(() => line.filter((c) => feel(progress.state(c.key)) === 'easy').map((c) => c.key))
  // Postponed cards and in how many days each comes back. The one put off last is the first the slider brings back.
  const [away, setAway] = useState(() => {
    const m = new Map(line.map((c): [string, number] => [c.key, awayFor(progress, c.key, Date.now())]).filter(([, days]) => days).reverse().sort((a, b) => b[1] - a[1]))
    if (easy) for (const key of easyKeys) if (!m.has(key)) m.set(key, 1)
    return m
  })
  const allEasy = easyKeys.length > 0 && easyKeys.every((key) => away.has(key))
  const [list, setList] = useState<StudyCard[] | null>(null)
  const r = full.review - away.size, tomorrow = [...away.values()].every((days) => days === 1)
  const change = (edit: (m: Map<string, number>) => void) => { const m = new Map(away); edit(m); setAway(m) }
  const slide = (to: number) => change((m) => {
    if (to < r) line.filter((c) => !m.has(c.key)).slice(to).reverse().forEach((c) => m.set(c.key, 1))
    else [...m.keys()].reverse().slice(0, to - r).forEach((key) => m.delete(key))
  })
  function save() {
    const now = Date.now(), changes = editToday(progress, cards, now, n, away)
    changes.forEach(([key, code]) => record(key, code))
    if (changes.length) tell(progress.answeredOn(now), buildQueue(progress, cards, now).left, true)
    onClose()
  }
  return (
    <Sheet title={list ? 'Choose cards' : 'Today’s cards'} onClose={onClose}>
      {!list ? <>
      <label className="slide"><span>New <b>{n}</b></span><input type="range" min={0} max={full.fresh} value={n} disabled={!full.fresh} onChange={(e) => setN(Number(e.target.value))} /></label>
      <label className="slide"><span>Seen before <b>{r}</b></span><input type="range" min={0} max={full.review} value={r} disabled={!full.review} onChange={(e) => slide(Number(e.target.value))} /></label>
      {easyKeys.length > 0 && <div className="easy-ones">
        <button className="tick" role="checkbox" aria-checked={allEasy} onClick={() => change((m) => easyKeys.forEach((key) => { if (allEasy) m.delete(key); else if (!m.has(key)) m.set(key, 1) }))}>
          <span className={allEasy ? 'box all' : 'box'}>{allEasy && <Icon name="check" size={16} />}</span>
          <span>Postpone {easyKeys.length === 1 ? 'the easy one' : `the ${easyKeys.length} easy ones`}</span>
        </button>
        {allEasy && <Wait days={away.get(easyKeys[0])!} label="The easy ones come back" onChange={(days) => change((m) => easyKeys.forEach((key) => m.set(key, days)))} />}
      </div>}
      <p className="muted centre">{away.size ? `${away.size} seen before ${tomorrow ? (away.size === 1 ? 'moves to tomorrow' : 'move to tomorrow') : 'postponed'}. ` : ''}{n < full.fresh ? `${full.fresh - n} new will come another day. ` : ''}{tomorrow ? 'This only changes today.' : ''}</p>
      {full.review > 0 && <button className="link choose" onClick={() => setList([...full.due.filter((c) => away.has(c.key)), ...full.due.filter((c) => !away.has(c.key))])}>Choose specific cards<Icon name="next" size={16} /></button>}
      </> : <>
        <button className="link back" autoFocus onClick={() => setList(null)}><Icon name="back" size={20} />Back</button>
        <p className="muted">Untick a seen-before card to postpone it, then choose when it comes back. {r} today, {away.size} postponed.</p>
        <CardList cards={list.map((c) => ({ ...c, note: FEEL_NAMES[feel(progress.state(c.key))] }))} ticked={(c) => !away.has(c.key)} onAction={(c) => change((m) => { if (!m.delete(c.key)) m.set(c.key, 1) })} side={(c, question) => {
          const days = away.get(c.key)
          return days && <Wait days={days} label={`Comes back: ${question}`} onChange={(to) => change((m) => m.set(c.key, to))} />
        }} />
      </>}
      <div className="stay"><button className="button wide" onClick={save}>Save</button></div>
    </Sheet>
  )
}

const Wait = ({ days, label, onChange }: { days: number; label: string; onChange: (days: number) => void }) => (
  <select value={days} aria-label={label} onChange={(e) => onChange(Number(e.target.value))}>
    {WAITS.concat(WAITS.includes(days) ? [] : days).sort((a, b) => a - b).map((d) => <option key={d} value={d}>{inDays(d)}</option>)}
  </select>
)

function NewCards({ unseen, started, now, onClose }: { unseen: number; started: number; now: number; onClose: () => void }) {
  const { progress, record, plans, outline, session, decks, cards } = useStore()
  const [n, setN] = useState(progress.newPerDay)
  const [mixing, setMixing] = useState(progress.mixing)
  // The block with the nearest deadline that still has unseen cards.
  const advice = useMemo(() => {
    if (!session || !outline) return null
    const today = dayOf(now), left = new Map<string, number>()
    for (const c of cards) left.set(c.part, (left.get(c.part) || 0) + (progress.state(c.key).card ? 0 : 1)) // seen ones too, to keep the topics in study order
    for (const b of plans.blocks(session.user, outline.blocks, today).filter((b) => b.end >= today).sort((a, b) => a.end - b.end)) {
      const tops = new Set(decks.flatMap((d) => matching(d.name, d.topics, b.name).map((m) => m.top.name)))
      const own = new Set(cards.filter((c) => tops.has(c.topic)).map((c) => c.part))
      const need = suggestPerDay(left, own, b.end - Math.max(today, b.start) + 1, mixing)
      if (need) return { block: b.name, end: b.end, n: Math.ceil(need / 5) * 5 }
    }
    return null
  }, [mixing])
  return (
    <Sheet title="New cards a day" onClose={onClose}>
      <p className="amount">{n}</p>
      <input type="range" min={0} max={200} step={5} value={n} aria-label="New cards a day" onChange={(e) => setN(Number(e.target.value))} />
      <p className="muted centre">{finish(unseen, n, started, now)}. {n ? 'Cards you’ve already seen come on top.' : ''}</p>
      {advice && (advice.n > 200
        ? <p className="advice">Your {advice.block} cards would need more than 200 new cards a day to be done by {sayDay(advice.end)}. Move the deadline, or tick fewer topics.</p>
        : <button className="option advice" onClick={() => setN(advice.n)}><strong>Suggested: {advice.n} a day</strong><small>To see all your {advice.block} cards by your deadline, {sayDay(advice.end)}</small></button>)}
      <h3>Take them from</h3>
      <div className="switch" role="group" aria-label="Take new cards from">
        <button aria-pressed={mixing} onClick={() => setMixing(true)}>All topics, mixed</button>
        <button aria-pressed={!mixing} onClick={() => setMixing(false)}>One at a time</button>
      </div>
      <p className="muted small">{mixing ? 'A few from each topic you ticked, in order inside each one.' : 'One ticked topic is finished before the next one starts.'}</p>
      <button className="button wide" onClick={() => { if (n !== progress.newPerDay) record(NEW_KEY, Code.newPerDay, n); if (mixing !== progress.mixing) record(MIX_KEY, mixing ? Code.tick : Code.untick); onClose() }}>Save</button>
    </Sheet>
  )
}
