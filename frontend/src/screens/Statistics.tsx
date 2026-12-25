import { useMemo, useState, type ReactNode } from 'react'
import Icon from '../components/Icon'
import { sayDay } from '../plan'
import { dayOf } from '../schedule'
import { coming, statistics, tough, FEEL_NAMES, type Feel } from '../stats'
import { useStore } from '../store'

const GROUPS: [Feel, string][] = [
  ['easy', 'Easy on 2 days or right 3 days in a row, with no Forgot or Hard since'],
  ['middle', 'Seen on 2 days or more, neither easy nor hard'],
  ['hard', 'Forgot or Hard on 2 of the last 3 days, or one you keep missing'],
  ['early', 'Seen on only one day'],
]
const BUTTONS = ['forgot', 'hard', 'got', 'easy'], BUTTON_NAMES = ['Forgot', 'Hard', 'Got it', 'Easy']
const ENOUGH = 10 // answers before a percentage means anything
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
const share = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : '–')
const cardsWord = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'card' : 'cards'}`

/** What someone's own answers say about their cards. Only they ever see it. */
export default function Statistics({ onBack }: { onBack: () => void }) {
  const { progress, cards, decks, version } = useStore()
  const [now] = useState(Date.now)
  const s = useMemo(() => statistics(progress, now), [progress, now, version])
  const next = useMemo(() => coming(progress, cards, now), [progress, cards, now, version])
  const topics = useMemo(() => {
    const all = new Map<string, Set<string>>()
    for (const d of decks) for (const t of d.topics) if (!t.extra) {
      const keys = all.get(t.name) || new Set<string>()
      for (const c of t.cards) keys.add(d.keys[c])
      all.set(t.name, keys)
    }
    return tough(all, progress)
  }, [decks, progress, version])
  const today = dayOf(now), [week, before] = s.weeks

  return (
    <>
      <button className="link back" onClick={onBack}><Icon name="back" size={20} />Today</button>
      <header className="head"><div>
        <h1>Your statistics</h1>
        <p className="muted">From your own answers. Only you can see this.</p>
      </div></header>
      {!s.started ? <section className="panel"><p className="muted">Answer a few cards and your statistics start here.</p></section> : (
        <div className="cols"><div>
          <h3>Your cards</h3>
          <section className="panel">
            <p className="muted">How the {cardsWord(s.started)} you’ve started {s.started === 1 ? 'has' : 'have'} been for you.</p>
            <Split parts={GROUPS.map(([id]) => [id, FEEL_NAMES[id], s.feels[id]])} />
            <table className="shares">
              <thead className="unseen"><tr><th>Group</th><th>Share</th><th>Cards</th></tr></thead>
              <tbody>{GROUPS.map(([id, what]) => <tr key={id}><th scope="row"><Swatch id={id} />{FEEL_NAMES[id]}<small>{what}</small></th><td><b>{share(s.feels[id], s.started)}</b></td><td>{s.feels[id].toLocaleString()}</td></tr>)}</tbody>
            </table>
          </section>

          <h3>Your memory</h3>
          <section className="panel figures">
            <div>
              <strong>How often you remember</strong>
              {s.asked >= ENOUGH ? <><p className="figure">{share(s.right, s.asked)}</p><small>{s.right.toLocaleString()} of {s.asked.toLocaleString()} times a card came back on a later day, in the last 30 days. The card timing aims for around 90%, so forgetting some is part of it.</small></>
                : <><p className="figure">–</p><small>This appears once {ENOUGH} cards have come back on a later day. So far: {s.asked}.</small></>}
            </div>
            <div>
              <strong>What you likely remember now</strong>
              <p className="figure">{Math.round(s.known).toLocaleString()}</p>
              <small>of the {cardsWord(s.started)} you’ve started. An estimate, from how long ago you saw each one and how it went.</small>
            </div>
          </section>

          <h3>Topics that need more time</h3>
          {topics.length ? <section className="list">{topics.map((t) => (
            <div key={t.name} className="topic-row"><span><strong>{t.name}</strong><small>{t.hard} of {cardsWord(t.started)} you’ve started {t.hard === 1 ? 'is' : 'are'} hard</small></span><span className="meter tough" aria-hidden="true"><i style={{ transform: `scaleX(${t.hard / t.started})` }} /></span></div>
          ))}</section> : <section className="panel"><p className="muted">None yet. Topics with hard cards show up here.</p></section>}
        </div><div>
          <h3>How it’s been feeling</h3>
          <section className="panel">
            <p className="muted">Your first answer to each card each day.</p>
            {([['Last 7 days', week], ['The 7 days before', before]] as const).map(([name, w]) => sum(w) > 0 && <div key={name}><small className="bar-name">{name}</small><Split parts={[3, 2, 1, 0].map((i) => [BUTTONS[i], BUTTON_NAMES[i], w[i]])} /></div>)}
            {sum(week) + sum(before) > 0 ? <table className="shares">
              <thead><tr><th><span className="unseen">Button</span></th><th>Last 7</th><th>Before</th></tr></thead>
              <tbody>{[3, 2, 1, 0].map((i) => <tr key={i}><th scope="row"><Swatch id={BUTTONS[i]} />{BUTTON_NAMES[i]}</th><td><b>{share(week[i], sum(week))}</b></td><td>{share(before[i], sum(before))}</td></tr>)}</tbody>
            </table> : <p>No answers in the last two weeks.</p>}
          </section>

          <h3>Your days</h3>
          <section className="panel">
            <Columns title="Answers in the last 14 days" unit={['answer', 'answers']} values={s.days} first={today - 13} ends={['2 weeks ago', 'Today']} />
          </section>
          <section className="panel">
            <Columns title="Coming back in the next 14 days" unit={['card', 'cards']} values={next} first={today + 1} ends={['Tomorrow', 'In 2 weeks']} />
            <small>Seen-before cards only. Today’s answers and new cards add to these.</small>
          </section>
          <p className="foot">Extra practice isn’t counted.</p>
        </div></div>
      )}
    </>
  )
}

const Swatch = ({ id }: { id: string }) => <i className={'swatch is-' + id} aria-hidden="true" />

/** One whole split into parts. The table under it carries the numbers. */
function Split({ parts }: { parts: [id: string, name: string, n: number][] }) {
  const all = sum(parts.map((p) => p[2])), shown = parts.filter((p) => p[2])
  return <div className="split" role="img" aria-label={shown.map(([, name, n]) => `${name} ${share(n, all)}`).join(', ')}>
    {shown.map(([id, name, n]) => <i key={id} className={'is-' + id} style={{ flexGrow: n }} title={`${name}: ${n.toLocaleString()} (${share(n, all)})`} />)}
  </div>
}

/** A column for each day; pointing at one, or tapping it, says its number. */
function Columns({ title, unit, values, first, ends }: { title: string; unit: [one: string, many: string]; values: number[]; first: number; ends: [string, string] }) {
  const [at, setAt] = useState<number | null>(null)
  const most = Math.max(...values), say = (n: number): ReactNode => <><b>{n.toLocaleString()}</b> {unit[n === 1 ? 0 : 1]}</>
  return <>
    <div className="columns-head"><strong>{title}</strong><span>{at === null ? <>{say(sum(values))} in all</> : <>{sayDay(first + at)}: {say(values[at])}</>}</span></div>
    <div className="columns" onPointerLeave={() => setAt(null)}>
      {values.map((n, i) => <button key={i} className={at === i ? 'on' : ''} aria-label={`${sayDay(first + i)}: ${n} ${unit[n === 1 ? 0 : 1]}`} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => setAt(i)}><i style={{ height: n ? `max(4px, ${(n / most) * 100}%)` : 0 }} /></button>)}
    </div>
    <div className="columns-ends" aria-hidden="true"><small>{ends[0]}</small><small>{ends[1]}</small></div>
  </>
}
