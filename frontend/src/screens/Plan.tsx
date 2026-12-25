import { useMemo, useState, type ReactNode } from 'react'
import { Face } from '../components/Avatar'
import Icon from '../components/Icon'
import Mascot from '../components/Mascot'
import Sheet from '../components/Sheet'
import { useDragToDay } from '../drag'
import { matching, type Match } from '../match'
import { countdown, daysOf, fromIso, HALF, isReview, LAST, LEVELS, moveTogether, placeAt, QUESTIONS, questionsAtTheEnd, questionsKey, replan, reviewsDue, sayDay, shareOut, shareQuestions, status, studyDays, suggest, toIso, weekday, withExtras, workOf, type Block, type Item, type Level } from '../plan'
import { Code, dayOf } from '../schedule'
import { useStore } from '../store'

const count = (n: number, one: string) => `${n.toLocaleString()} ${n === 1 ? one : one + 's'}`
/** "about 200 questions": a round number, because it is an estimate. */
const someQuestions = (n: number) => `about ${count(Math.round(n / 5) * 5, 'question')}`
const topicsIn = (b: Block) => count(b.items.length, b.name === LAST ? 'practice exam' : 'topic')
const WEEK = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ d, short: sayDay(3 + d, { weekday: 'short' }), long: sayDay(3 + d, { weekday: 'long' }) })) // day 3 of 1970 was a Sunday
/** The weekday calendars start on here: Sunday in some countries, Monday or Saturday in others. */
const FIRST = (() => { try { const l = new Intl.Locale(navigator.language) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } }; return ((l.getWeekInfo?.() || l.weekInfo)?.firstDay ?? 7) % 7 } catch { return 0 } })()
const week = [...WEEK.slice(FIRST), ...WEEK.slice(0, FIRST)]

export default function Plan() {
  const { session, outline, plans, version, recordPlan, syncProblem } = useStore()
  const [view, setView] = useState<'mine' | 'all'>('mine')
  const [open, setOpen] = useState('')
  const [sheet, setSheet] = useState<'' | 'add' | 'rest' | 'exam' | 'questions'>('')
  const [adding, setAdding] = useState('') // a suggestion being looked at
  const today = dayOf(Date.now()), me = session?.user || ''
  const blocks = useMemo(() => (outline ? plans.blocks(me, outline.blocks, today) : []), [outline, plans, me, today, version])

  if (!session || !outline) return (
    <>
      <header className="head"><h1>Plan</h1></header>
      <section className="hero words"><Mascot mood="sleepy" size={130} /><h2>{session ? 'Getting the topics' : 'Sign in to plan'}</h2><p>{!session ? 'Plans are shared between the three of you, so they need the server.' : syncProblem ? 'Connect to the internet once, then the planner works offline too.' : 'This takes a few seconds the first time.'}</p></section>
    </>
  )
  const block = blocks.find((b) => b.name === open)
  if (block) return <BlockView key={block.name} b={block} today={today} onBack={() => { setOpen(''); scrollTo(0, 0) }} />

  const due = blocks.flatMap((b) => b.items).filter((i) => i.day === today || (i.day < today && !i.done)).sort((a, b) => a.day - b.day)
  const rest = plans.rest(me), exam = plans.get(me, 'exam')?.[0]
  const reviews = reviewsDue(plans, me, outline.blocks, today), lastWeeks = exam !== undefined && exam > today && !blocks.some((b) => b.name === LAST) && suggest(plans, me, outline.blocks, LAST, 2, today, today)
  const half = week.filter((w) => rest.includes(w.d + HALF)).map((w) => w.long)
  const dates = <>
    {(reviews.length > 0 || lastWeeks) && <>
      <h3>Suggestions</h3>
      <section className="list">
        {reviews.map((r) => (
          <button key={r.name} className="topic-row" onClick={() => setAdding(r.name)}>
            <span><strong>Review {r.name.replace(' (review)', '')}</strong><small>Last studied on {sayDay(r.finished)}. A short second look now helps it stick</small></span>
            <Icon name="next" size={18} />
          </button>
        ))}
        {lastWeeks && (
          <button className="topic-row" onClick={() => setAdding(LAST)}>
            <span><strong>{LAST}</strong><small>From {sayDay(lastWeeks.start)}: mixed review and 5 practice exams</small></span>
            <Icon name="next" size={18} />
          </button>
        )}
      </section>
    </>}
    <section className="list extras">
      <button className="topic-row" onClick={() => setSheet('exam')}>
        <span><strong>Exam day</strong><small>{exam === undefined ? 'Not set yet. Set it to get suggested deadlines' : [sayDay(exam, { day: 'numeric', month: 'long', year: 'numeric' }), countdown([exam], today)].filter(Boolean).join(', ')}</small></span>
        <Icon name="next" size={18} />
      </button>
      <button className="topic-row" onClick={() => setSheet('rest')}>
        <span><strong>Rest days</strong><small>{[...week.filter((w) => rest.includes(w.d)).map((w) => w.long), ...half.map((d) => `half of ${d}`)].join(', ') || 'None. You study every day'}</small></span>
        <Icon name="next" size={18} />
      </button>
      <button className="topic-row" onClick={() => setSheet('questions')}>
        <span><strong>Practice questions</strong><small>{plans.questions(me) ? `${plans.questions(me).toLocaleString()} in all, counted in the suggested deadlines` : 'Not counted in the suggested deadlines'}</small></span>
        <Icon name="next" size={18} />
      </button>
    </section>
  </>
  return (
    <>
      <header className="head"><h1>Plan</h1></header>
      <div className="switch" role="tablist">
        {([['mine', 'My plan'], ['all', 'Calendar']] as const).map(([id, name]) => <button key={id} role="tab" aria-selected={view === id} onClick={() => setView(id)}>{name}</button>)}
      </div>
      {view === 'all' ? <Calendar today={today} /> : !blocks.length ? <>
          <section className="hero words">
            <Mascot size={140} />
            <h2>Plan your first block</h2>
            <p>Pick a First Aid block and a deadline. Its topics are shared out over your study days.</p>
            <button className="button light wide" onClick={() => setSheet('add')}>Choose a block</button>
          </section>
          {dates}
        </> : <div className="cols"><div>
          <h3>Today</h3>
          <section className="list">
            {due.length ? due.map((i) => <TickRow key={i.id} i={i} note={i.day < today ? `${i.block}, from ${sayDay(i.day)}` : i.block} onTick={() => recordPlan([['done:' + i.id, i.done ? null : [1]]])} />) : <p className="empty">Nothing planned for today. Enjoy it!</p>}
          </section>
          </div><div>
          <h3>My blocks</h3>
          <section className="list">
            {blocks.map((b) => (
              <button key={b.name} className="topic-row" onClick={() => { setOpen(b.name); scrollTo(0, 0) }}>
                <span><strong>{b.name}</strong><small>{b.done} of {topicsIn(b)}, until {sayDay(b.end)}</small></span>
                <small className={b.behind || (today > b.end && b.done < b.items.length) ? 'pill late' : 'pill'}>{status(b, today)}</small>
                <Icon name="next" size={18} />
              </button>
            ))}
          </section>
          <button className="button soft wide gap" onClick={() => setSheet('add')}>Add a block</button>
          {dates}
        </div></div>}
      {(sheet === 'add' || adding) && <Dates add={adding} taken={blocks} onClose={() => { setSheet(''); setAdding('') }} onSaved={(name) => { setSheet(''); setAdding(''); setOpen(name); scrollTo(0, 0) }} />}
      {sheet === 'exam' && <Exam day={exam} today={today} onClose={() => setSheet('')} />}
      {sheet === 'questions' && <Questions onClose={() => setSheet('')} />}
      {sheet === 'rest' && <Rest blocks={blocks} today={today} onClose={() => setSheet('')} />}
    </>
  )
}

/** `picked` is given while topics are being selected: the tick then selects. `count` is how many move with this one. */
function TickRow({ i, note, onTick, drag, picked, count, children }: { i: Item; note?: string; onTick?: () => void; drag?: boolean; picked?: boolean; count?: number; children?: ReactNode }) {
  const on = picked ?? i.done
  return (
    <div className={picked ? 'topic-line picked' : 'topic-line'} data-id={drag ? i.id : undefined} data-count={count}>
      <button className="tick" role="checkbox" aria-checked={on} disabled={!onTick} onClick={onTick}>
        <span className={`box${on ? ' all' : ''}${picked === undefined ? '' : ' square'}`}>{on && <Icon name="check" size={16} />}</span>
        <span className={i.done ? 'topic-name read' : 'topic-name'}>{i.topic}{note && <small>{note}</small>}</span>
      </button>
      {children}
    </div>
  )
}

function BlockView({ b, today, onBack }: { b: Block; today: number; onBack: () => void }) {
  const { recordPlan, plans, session, decks, chosen, outline } = useStore()
  const [sheet, setSheet] = useState<'' | 'dates' | 'remove' | 'cards'>('')
  const [moving, setMoving] = useState<Item | 'picked' | null>(null)
  const [picked, setPicked] = useState<Set<string> | null>(null) // null: not selecting
  const [undo, setUndo] = useState<{ say: string; back: [string, number[] | null][] } | null>(null)
  const rest = plans.rest(session!.user), left = b.items.length - b.done, over = today > b.end && left > 0
  const pick = (id: string) => { setPicked((old) => { const p = new Set(old); if (!p.delete(id)) p.add(id); return p }); setUndo(null) }
  const change = (changes: [string, number[]][], say: string) => {
    if (changes.length) setUndo({ say, back: changes.map(([key]) => [key, plans.get(session!.user, key)]) })
    recordPlan(changes)
    if (picked) setPicked(new Set())
  }
  const moveAll = (ids: Set<string>, day: number, index?: number) => change(moveTogether(b, ids, day, today, rest, index), `${count(ids.size, 'topic')} moved`)
  const share = () => change(shareOut(b, picked || new Set(), today, rest), 'Shared out')
  const from = Math.max(today, b.start), pace = (n: number) => Math.round(n / Math.max(1, studyDays(from, b.end, rest)))
  const daily = !left || over ? 0 : b.name === LAST ? Math.round(questionsAtTheEnd(plans, session!.user, outline!.blocks, from, b.end)) : pace(workOf(plans, session!.user, outline!.blocks, b.name, b.level).questions)
  const move = (id: string, day: number, index?: number) => {
    if (picked) return moveAll(new Set(picked).add(id), day, index)
    recordPlan(placeAt(b, id, day, index))
    setUndo(null)
  }
  const dragging = useDragToDay(move)
  // Topics of the decks here that seem to belong to this block and aren't all ticked.
  const extra = useMemo(() => decks.flatMap((deck) => matching(deck.name, deck.topics, b.name).filter((m) => m.topic.cards.some((c) => !chosen.get(deck.id)!.has(c))).map((m) => ({ ...m, deck: deck.id }))), [decks, chosen, b.name])

  return (
    <>
      <button className="link back" onClick={onBack}><Icon name="back" size={20} />Plan</button>
      <header className="head"><div><h1>{b.name}</h1><p className="muted">{sayDay(b.start)} to {sayDay(b.end)}</p></div><small className={b.behind || over ? 'pill late' : 'pill'}>{status(b, today)}</small></header>
      <div className="cols rail"><div>
      <section className="panel">
        <strong>{b.done} of {topicsIn(b)} done</strong>
        <div className="bar ink"><i style={{ transform: `scaleX(${b.items.length ? b.done / b.items.length : 0})` }} /></div>
        {b.name === LAST && <p className="muted">On the other days, review mixed subjects and do questions in sets of 20, as in the exam.{daily > 0 && ` About ${daily} a day covers the ones your blocks leave.`}</p>}
        {b.name !== LAST && daily > 0 && <p className="muted">With about {count(daily, 'practice question')} a day alongside.</p>}
        {over ? <p className="muted">The deadline has passed with {count(left, 'topic')} left. Pick a new one and they’ll be shared out again.</p>
          : b.behind > 0 && <p className="muted">Catch up, or share the {count(left, 'topic')} you have left evenly until {sayDay(b.end)}.</p>}
        <div className="pair">
          {!picked && !over && (left > 1 || b.behind > 0) && <button className={b.behind ? 'button' : 'button soft'} onClick={share}>Share out again</button>}
          <button className={over ? 'button' : 'button soft'} onClick={() => setSheet('dates')}>Change dates</button>
        </div>
      </section>
      {extra.length > 0 && left > 0 && (
        <section className="panel notice">
          <Icon name="library" />
          <div>
            <p><strong>Your decks have {count(new Set(extra.flatMap((m) => [...m.topic.cards].map((c) => m.deck + c))).size, 'matching card')}.</strong> Study them along with this block?</p>
            <button className="button" onClick={() => setSheet('cards')}>Choose cards</button>
          </div>
        </section>
      )}
      </div><div className={picked ? 'days picking' : 'days'} ref={dragging}>
      {left > 0 && <div className="hint">
        <p className="muted">{picked ? 'Tap the topics you want, then hold one and drag them all. Or share them out: they’ll follow each other from the first one’s day, and the others make room.' : 'To move a topic, hold it and drag it to its new place, in the same day or another. Once they’re in the order you want, tap Share out again to spread them evenly.'}</p>
        {!picked && left > 1 && !over && <button className="link" onClick={() => setPicked(new Set())}>Select</button>}
      </div>}
      {daysOf(b, today, rest).map(([day, items]) => (
        <section key={day} data-day={day}>
          <h3>{day === today ? 'Today' : sayDay(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
          <div className={items.length ? 'list' : 'list free'}>
            {!items.length && <p className="empty">Nothing planned</p>}
            {items.map((i) => (
              <TickRow key={i.id} i={i} drag={!i.done} picked={picked && !i.done ? picked.has(i.id) : undefined} count={picked && !i.done ? picked.size + (picked.has(i.id) ? 0 : 1) : undefined}
                onTick={!picked ? () => recordPlan([['done:' + i.id, i.done ? null : [1]]]) : i.done ? undefined : () => pick(i.id)}>
                {!i.done && !picked && <button className="expand" aria-label={`Move ${i.topic}`} onClick={() => setMoving(i)}><Icon name="more" size={20} /></button>}
              </TickRow>
            ))}
          </div>
        </section>
      ))}
      </div></div>
      {!picked && <button className="link danger" onClick={() => setSheet('remove')}>Remove this block</button>}
      {(picked || undo) && (
        <div className="picks">
          <strong role="status">{undo ? undo.say : `${picked!.size} selected`}</strong>
          {undo ? <button className="button soft" onClick={() => { recordPlan(undo.back); setUndo(null) }}>Undo</button>
            : <>
              <button className="button soft" disabled={!picked!.size} onClick={share}>Share out</button>
              <button className="button" disabled={!picked!.size} onClick={() => setMoving('picked')}>Move</button>
            </>}
          <button className="link" onClick={() => { setPicked(null); setUndo(null) }}>Done</button>
        </div>
      )}

      {sheet === 'dates' && <Dates block={b} taken={[]} onClose={() => setSheet('')} onSaved={() => { setSheet(''); setUndo(null) }} />}
      {sheet === 'cards' && <Cards found={extra} onClose={() => setSheet('')} />}
      {sheet === 'remove' && (
        <Sheet title={`Remove ${b.name}?`} onClose={() => setSheet('')}>
          <p className="muted">It leaves your plan and the shared calendar. If you add it again, the topics you’ve done are still ticked. Your flashcards don’t change.</p>
          <button className="button wide red" onClick={() => { onBack(); recordPlan([['block:' + b.name, null]]) }}>Remove block</button>
        </Sheet>
      )}
      {moving === 'picked' ? <Move title={`Move ${count(picked!.size, 'topic')}`} note="They’ll follow each other from this day, and the other topics make room." from={Math.max(today, b.start)} min={today} onClose={() => setMoving(null)} onMove={(day) => { moveAll(picked!, day); setMoving(null) }} />
        : moving && <Move title="Move topic" note={moving.topic} from={moving.day} onClose={() => setMoving(null)} onMove={(day) => { move(moving.id, day); setMoving(null) }} />}
    </>
  )
}

function DateField({ label, day, min, onChange }: { label: string; day: number; min?: number; onChange: (day: number) => void }) {
  return <label className="field"><span>{label}</span><input type="date" required value={toIso(day)} min={min === undefined ? undefined : toIso(min)} onChange={(e) => { if (e.target.value) onChange(fromIso(e.target.value)) }} /></label>
}

function Move({ title, note, from, min, onClose, onMove }: { title: string; note: string; from: number; min?: number; onClose: () => void; onMove: (day: number) => void }) {
  const [day, setDay] = useState(from)
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="muted">{note}</p>
      <DateField label="New day" day={day} min={min} onChange={setDay} />
      <button className="button wide" onClick={() => onMove(day)}>Move</button>
    </Sheet>
  )
}

/** Picks a block and its dates, or changes the dates of one. */
function Dates({ block, add, taken, onClose, onSaved }: { block?: Block; add?: string; taken: Block[]; onClose: () => void; onSaved: (name: string) => void }) {
  const { outline, plans, session, recordPlan } = useStore()
  const me = session!.user, today = dayOf(Date.now()), rest = plans.rest(me), exam = plans.get(me, 'exam')?.[0]
  const [name, setName] = useState(block?.name || add || '')
  const [level, setLevel] = useState<Level>(block?.level || 2)
  const advise = (n: string, l: Level, from: number) => suggest(plans, me, outline!.blocks, n, l, from, today)
  const [start, setStart] = useState(() => block?.start ?? (name === LAST && advise(LAST, 2, today)?.start || today))
  const [ownEnd, setEnd] = useState(block ? Math.max(block.end, today) : null) // null follows the suggestion
  const from = block?.done ? Math.max(start, today) : start // days that have begun keep what was done on them
  const advice = name ? advise(name, level, from) : null
  const end = ownEnd ?? advice?.end ?? from + 27
  const topics = withExtras(outline!.blocks).find((b) => b.name === name)?.topics || [], fresh = !block && isReview(name)
  const left = topics.filter((t) => fresh || !plans.get(me, `done:${name}::${t}`))
  const work = name && name !== LAST ? workOf(plans, me, outline!.blocks, name, level, fresh) : null
  const days = studyDays(from, end, rest), last = exam === undefined ? Infinity : exam - 42

  function save() {
    const changes: [string, number[] | null][] = [['block:' + name, [start, end, level]]]
    if (block) changes.push(...replan(block.items, from, end, rest)) // in the order they have now
    // A block added again starts in the book's order, and a review unticked.
    else for (const kind of isReview(name) ? ['move', 'done'] : ['move']) for (const t of topics) if (plans.get(me, `${kind}:${name}::${t}`)) changes.push([`${kind}:${name}::${t}`, null])
    recordPlan(changes)
    onSaved(name)
  }
  if (!name) return (
    <Sheet title="Choose a block" onClose={onClose}>
      <div className="choices">
        {outline!.blocks.map((b) => {
          const has = taken.some((t) => t.name === b.name), s = has ? null : advise(b.name, 2, today)
          return <button key={b.name} className="option" disabled={has || !b.topics.length} onClick={() => setName(b.name)}><strong>{b.name}</strong><small>{has ? 'Already in your plan' : !b.topics.length ? 'Topic list coming' : `${count(b.topics.length, 'topic')}, ${count(Math.round(workOf(plans, me, outline!.blocks, b.name).pages), 'page')}${s ? `, about ${count(s.end - s.start + 1, 'day')}` : ''}`}</small></button>
        })}
      </div>
    </Sheet>
  )
  return (
    <Sheet title={name} onClose={onClose}>
      {name !== LAST && (
        <div className="switch" role="group" aria-label="How deeply">
          {LEVELS.map(([l, say]) => <button key={l} aria-pressed={level === l} onClick={() => setLevel(l)}>{say}</button>)}
        </div>
      )}
      <div className="fields">
        <DateField label="Start" day={start} onChange={(d) => { setStart(d); if (ownEnd !== null && d > ownEnd) setEnd(null) }} />
        <DateField label="Deadline" day={end} min={from} onChange={setEnd} />
      </div>
      <p className={end < from ? 'error' : 'muted'}>{end < from ? 'The deadline has to be after the start.'
        : name === LAST ? 'Five practice exams, shared out over these weeks. You can move or remove any of this later.'
        : `${count(left.length, 'topic')}, ${count(Math.round(work!.pages), 'page')}${work!.questions >= 5 ? ` and ${someQuestions(work!.questions)}` : ''} over ${count(days, 'study day')}${days ? `: ${(work!.pages / days).toFixed(1)} pages${work!.questions >= 5 ? ` and ${count(Math.max(1, Math.round(work!.questions / days)), 'question')}` : ''} a day` : ''}.${rest.length ? '' : ' You can set rest days in Plan.'}`}</p>
      {advice && (advice.end !== end || (name === LAST && advice.start !== start)
        ? <button className="option" onClick={() => { setStart(advice.start === from ? start : advice.start); setEnd(null) }}><strong>Suggested: {name === LAST ? `${sayDay(advice.start)} to ${sayDay(advice.end)}` : sayDay(advice.end)}</strong><small>{name === LAST ? 'The six weeks before your exam' : `To finish every block before your last 6 weeks, from ${sayDay(last)}`}</small></button>
        : <p className="muted small">{name === LAST ? 'These are the six weeks before your exam.' : `This is the suggested deadline, to finish every block before your last 6 weeks, from ${sayDay(last)}.`} Change it if you like.</p>)}
      {name !== LAST && end >= last && <p className="muted small">This runs into your last 6 weeks, from {sayDay(last)}.</p>}
      {exam === undefined && <p className="muted small">Set your exam day in Plan to get a suggested deadline.</p>}
      <button className="button wide" disabled={end < from} onClick={save}>{block ? 'Save' : 'Add to my plan'}</button>
    </Sheet>
  )
}

function Exam({ day, today, onClose }: { day?: number; today: number; onClose: () => void }) {
  const { recordPlan } = useStore()
  const [d, setD] = useState(day ?? today + 365)
  const save = (value: number[] | null) => { recordPlan([['exam', value]]); onClose() }
  return (
    <Sheet title="Exam day" onClose={onClose}>
      <p className="muted">A guess is fine, you can change it any time. Your partners see it too.</p>
      <DateField label="Date" day={d} min={today} onChange={setD} />
      <button className="button wide" disabled={d < today} onClick={() => save([d])}>Save</button>
      {day !== undefined && <button className="link danger" onClick={() => save(null)}>Remove the date</button>}
    </Sheet>
  )
}

const whole = (text: string) => /^\d{0,5}$/.test(text)

function Questions({ onClose }: { onClose: () => void }) {
  const { plans, session, outline, recordPlan } = useStore()
  const me = session!.user, blocks = outline!.blocks
  const [total, setTotal] = useState(String(plans.questions(me)))
  const [typed, setTyped] = useState<Record<string, string>>(() => Object.fromEntries(blocks.map((b) => [b.name, String(plans.get(me, questionsKey(b.name))?.[0] ?? '')])))
  const mine = (name: string) => (typed[name] ? Number(typed[name]) : undefined)
  const added = blocks.reduce((n, b) => n + (mine(b.name) ?? 0), 0), all = blocks.every((b) => typed[b.name])
  const sum = total === '0' ? 0 : all ? added : Math.max(Number(total), added) // blocks that add up to more, or all of them, set the total
  const shares = shareQuestions(blocks, sum, mine)
  const save = () => {
    recordPlan([[QUESTIONS, [sum]], ...blocks.filter((b) => mine(b.name) !== plans.get(me, questionsKey(b.name))?.[0]).map((b): [string, number[] | null] => [questionsKey(b.name), typed[b.name] ? [mine(b.name)!] : null])])
    onClose()
  }
  return (
    <Sheet title="Practice questions" onClose={onClose}>
      <p className="muted">Your question bank, without practice exams. Half go with a block’s first read, 15% with its review, and the rest are for your last 6 weeks. Light and Deep change that. Enter 0 to plan by reading only.</p>
      <label className="field"><span>Questions in all</span><input type="text" inputMode="numeric" value={total} onChange={(e) => { if (whole(e.target.value)) setTotal(e.target.value) }} /></label>
      {total !== '0' && <>
        <h3>In each block</h3>
        <p className="muted small">The grey numbers are UWorld’s and follow your total. Type your own where a block is different.</p>
        {blocks.map((b) => (
          <label className="number-row" key={b.name}><span>{b.name}</span>
            <input type="text" inputMode="numeric" placeholder={String(Math.round(shares.get(b.name)!))} value={typed[b.name]} onChange={(e) => { const v = e.target.value; if (whole(v)) setTyped((now) => ({ ...now, [b.name]: v })) }} />
          </label>
        ))}
        {total !== '' && sum !== Number(total) && <p className="muted small">Your blocks add up to {added.toLocaleString()}, so that becomes your total.</p>}
      </>}
      <p className="muted small">Dates you already have don’t change.</p>
      <button className="button wide" disabled={total === ''} onClick={save}>Save</button>
    </Sheet>
  )
}

function Rest({ blocks, today, onClose }: { blocks: Block[]; today: number; onClose: () => void }) {
  const { plans, session, recordPlan } = useStore()
  const [rest, setRest] = useState(plans.rest(session!.user))
  function save() {
    // What's left of every running block is shared out again around the new days.
    recordPlan([['rest', rest], ...blocks.filter((b) => b.end >= today && b.done < b.items.length).flatMap((b) => replan(b.items, Math.max(today, b.start), b.end, rest))])
    onClose()
  }
  return (
    <Sheet title="Rest days" onClose={onClose}>
      <p className="muted">Tap once for a rest day, twice for a half day. Rest days get no topics and no evening reminder, half days get half as much. What you have left is shared out again. Your flashcards still come.</p>
      <div className="weekdays">
        {week.map(({ d, short, long }) => {
          const off = rest.includes(d), half = rest.includes(d + HALF)
          return <button key={d} aria-pressed={off ? true : half ? 'mixed' : false} aria-label={`${long}: ${off ? 'rest day' : half ? 'half day' : 'study day'}`} onClick={() => setRest((r) => [...r.filter((x) => x % HALF !== d), ...(off ? [d + HALF] : half ? [] : [d])])}>{short}<small>{off ? 'Rest' : half ? 'Half' : ''}</small></button>
        })}
      </div>
      <button className="button wide" disabled={rest.filter((d) => d < HALF).length === 7} onClick={save}>Save</button>
    </Sheet>
  )
}

function Cards({ found, onClose }: { found: (Match & { deck: string })[]; onClose: () => void }) {
  const { record, savePictures, hasFile } = useStore()
  const [off, setOff] = useState<string[]>([])
  const picked = found.filter((m) => !off.includes(m.deck + m.topic.path))
  return (
    <Sheet title="Matching cards" onClose={onClose}>
      <p className="muted">Matched by name, so check them. New cards come a few each day.</p>
      <div className="list flat">
        {found.map((m) => {
          const id = m.deck + m.topic.path, on = !off.includes(id)
          return (
            <button key={id} className="tick" role="checkbox" aria-checked={on} onClick={() => setOff(on ? [...off, id] : off.filter((x) => x !== id))}>
              <span className={on ? 'box all' : 'box'}>{on && <Icon name="check" size={16} />}</span>
              <span className="topic-name">{m.topic.name}</span><small>{m.topic.cards.length.toLocaleString()}</small>
            </button>
          )
        })}
      </div>
      <button className="button wide" disabled={!picked.length} onClick={() => {
        picked.forEach((m) => record(m.topic.path, Code.tick))
        new Set(picked.map((m) => m.deck)).forEach((d) => { if (hasFile(d)) savePictures(d) })
        onClose()
      }}>Study these</button>
    </Sheet>
  )
}

function Calendar({ today }: { today: number }) {
  const { outline, plans, session, version, recordPlan } = useStore()
  const [day, setDay] = useState(today)
  const [hidden, setHidden] = useState<string[]>([])
  const [month, setMonth] = useState(toIso(today).slice(0, 7))
  const first = fromIso(month + '-01'), [y, m] = month.split('-').map(Number), length = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const go = (by: number) => setMonth(new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7))
  const people = useMemo(() => outline!.people.map((p) => {
    const blocks = plans.blocks(p.id, outline!.blocks, today), on = new Map<number, Item[]>()
    for (const i of blocks.flatMap((b) => b.items)) on.set(i.day, [...(on.get(i.day) || []), i])
    return { ...p, blocks, on }
  }), [outline, plans, today, version])
  const shown = people.filter((p) => !hidden.includes(p.id))
  const here = shown.map((p) => ({ ...p, items: p.on.get(day) || [], ends: p.blocks.filter((b) => b.end === day) })).filter((p) => p.items.length || p.ends.length)

  return (
    <div className="cols"><div>
      <div className="people">
        {people.map((p) => {
          const on = !hidden.includes(p.id)
          return <button key={p.id} className={'person p' + p.id} aria-pressed={on} onClick={() => setHidden(on ? [...hidden, p.id] : hidden.filter((x) => x !== p.id))}><Face user={p.id} size={34} /><span>{p.name}</span><i /></button>
        })}
      </div>
      <section className="panel month">
        <header>
          <button className="round" aria-label="Month before" onClick={() => go(-1)}><Icon name="back" size={20} /></button>
          <strong aria-live="polite">{sayDay(first, { month: 'long', year: 'numeric' })}</strong>
          <button className="round" aria-label="Next month" onClick={() => go(1)}><Icon name="next" size={20} /></button>
        </header>
        <div className="grid">
          {week.map((w) => <small key={w.d} aria-label={w.long}>{w.short}</small>)}
          {Array.from({ length }, (_, i) => first + i).map((d, i) => {
            const busy = shown.filter((p) => p.on.has(d)), ends = shown.filter((p) => p.blocks.some((b) => b.end === d))
            const say = [sayDay(d), ...busy.map((p) => `${p.name}: ${count(p.on.get(d)!.length, 'topic')}`), ...ends.map((p) => `${p.name}: deadline`)].join(', ')
            return (
              <button key={d} style={i ? undefined : { gridColumnStart: ((weekday(d) - FIRST + 7) % 7) + 1 }} className={d === today ? 'now' : ''} aria-pressed={d === day} aria-label={say} onClick={() => setDay(d)}>
                <span>{i + 1}</span>
                <span className="dots">{busy.map((p) => <i key={p.id} className={`p${p.id}${p.on.get(d)!.every((x) => x.done) ? ' full' : ''}`} />)}</span>
                {ends.length > 0 && <Icon name="plan" size={12} />}
              </button>
            )
          })}
        </div>
        <p className="legend"><span className="dots"><i className="p1" /></span>planned <span className="dots"><i className="p1 full" /></span>done <Icon name="plan" size={12} />deadline</p>
      </section>
      </div><div>
      <h3>{day === today ? 'Today' : sayDay(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
      {!here.length && <section className="list"><p className="empty">Nothing planned.</p></section>}
      {here.map((p) => (
        <section key={p.id} className="list day">
          <div className={'person-line p' + p.id}><Face user={p.id} size={34} /><strong>{p.name}</strong>{p.ends.map((b) => <small key={b.name} className="pill">{b.name} deadline</small>)}</div>
          {p.items.map((i) => <TickRow key={i.id} i={i} note={i.block} onTick={p.id === session!.user ? () => recordPlan([['done:' + i.id, i.done ? null : [1]]]) : undefined} />)}
        </section>
      ))}
    </div></div>
  )
}
