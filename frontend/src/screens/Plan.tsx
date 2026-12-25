import { useMemo, useState, type ReactNode } from 'react'
import { Face } from '../components/Avatar'
import Icon from '../components/Icon'
import Mascot from '../components/Mascot'
import Sheet from '../components/Sheet'
import { useDragToDay } from '../drag'
import { matching, type Match } from '../match'
import { countdown, daysOf, fromIso, moveTogether, replan, sayDay, spread, status, toIso, weekday, type Block, type Item } from '../plan'
import { Code, dayOf } from '../schedule'
import { useStore } from '../store'

const count = (n: number, one: string) => `${n.toLocaleString()} ${n === 1 ? one : one + 's'}`
const WEEK = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ d, short: sayDay(3 + d, { weekday: 'short' }), long: sayDay(3 + d, { weekday: 'long' }) })) // day 3 of 1970 was a Sunday
/** The weekday calendars start on here: Sunday in some countries, Monday or Saturday in others. */
const FIRST = (() => { try { const l = new Intl.Locale(navigator.language) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } }; return ((l.getWeekInfo?.() || l.weekInfo)?.firstDay ?? 7) % 7 } catch { return 0 } })()
const week = [...WEEK.slice(FIRST), ...WEEK.slice(0, FIRST)]

export default function Plan() {
  const { session, outline, plans, version, recordPlan, syncProblem } = useStore()
  const [view, setView] = useState<'mine' | 'all'>('mine')
  const [open, setOpen] = useState('')
  const [sheet, setSheet] = useState<'' | 'add' | 'rest' | 'exam'>('')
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
  const dates = (
    <section className="list extras">
      <button className="topic-row" onClick={() => setSheet('exam')}>
        <span><strong>Exam day</strong><small>{exam === undefined ? 'Not set yet' : [sayDay(exam, { day: 'numeric', month: 'long', year: 'numeric' }), countdown([exam], today)].filter(Boolean).join(', ')}</small></span>
        <Icon name="next" size={18} />
      </button>
      <button className="topic-row" onClick={() => setSheet('rest')}>
        <span><strong>Rest days</strong><small>{rest.length ? week.filter((w) => rest.includes(w.d)).map((w) => w.long).join(', ') : 'None. You study every day'}</small></span>
        <Icon name="next" size={18} />
      </button>
    </section>
  )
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
                <span><strong>{b.name}</strong><small>{b.done} of {count(b.items.length, 'topic')}, until {sayDay(b.end)}</small></span>
                <small className={b.behind || (today > b.end && b.done < b.items.length) ? 'pill late' : 'pill'}>{status(b, today)}</small>
                <Icon name="next" size={18} />
              </button>
            ))}
          </section>
          <button className="button soft wide gap" onClick={() => setSheet('add')}>Add a block</button>
          {dates}
        </div></div>}
      {sheet === 'add' && <Dates taken={blocks} onClose={() => setSheet('')} onSaved={(name) => { setSheet(''); setOpen(name); scrollTo(0, 0) }} />}
      {sheet === 'exam' && <Exam day={exam} today={today} onClose={() => setSheet('')} />}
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
  const { recordPlan, plans, session, decks, chosen } = useStore()
  const [sheet, setSheet] = useState<'' | 'dates' | 'remove' | 'cards'>('')
  const [moving, setMoving] = useState<Item | 'picked' | null>(null)
  const [picked, setPicked] = useState<Set<string> | null>(null) // null: not selecting
  const [undo, setUndo] = useState<{ say: string; back: [string, number[] | null][] } | null>(null)
  const rest = plans.rest(session!.user), left = b.items.length - b.done, over = today > b.end && left > 0
  const pick = (id: string) => { setPicked((old) => { const p = new Set(old); if (!p.delete(id)) p.add(id); return p }); setUndo(null) }
  const moveAll = (ids: Set<string>, day: number) => {
    const changes = moveTogether(b, ids, day, today, rest)
    if (changes.length) setUndo({ say: `${count(ids.size, 'topic')} moved`, back: changes.map(([key]) => [key, plans.get(session!.user, key)]) })
    recordPlan(changes)
    setPicked(new Set())
  }
  const move = (id: string, day: number) => (picked ? moveAll(new Set(picked).add(id), day) : recordPlan([['move:' + id, [day, b.items.find((i) => i.id === id)!.at]]]))
  const dragging = useDragToDay(move)
  // Topics of the decks here that seem to belong to this block and aren't all ticked.
  const extra = useMemo(() => decks.flatMap((deck) => matching(deck.name, deck.topics, b.name).filter((m) => m.topic.cards.some((c) => !chosen.get(deck.id)!.has(c))).map((m) => ({ ...m, deck: deck.id }))), [decks, chosen, b.name])

  return (
    <>
      <button className="link back" onClick={onBack}><Icon name="back" size={20} />Plan</button>
      <header className="head"><div><h1>{b.name}</h1><p className="muted">{sayDay(b.start)} to {sayDay(b.end)}</p></div><small className={b.behind || over ? 'pill late' : 'pill'}>{status(b, today)}</small></header>
      <div className="cols rail"><div>
      <section className="panel">
        <strong>{b.done} of {count(b.items.length, 'topic')} done</strong>
        <div className="bar ink"><i style={{ transform: `scaleX(${b.items.length ? b.done / b.items.length : 0})` }} /></div>
        {over ? <p className="muted">The deadline has passed with {count(left, 'topic')} left. Pick a new one and they’ll be shared out again.</p>
          : b.behind > 0 && <p className="muted">Catch up, or share the {count(left, 'topic')} you have left evenly until {sayDay(b.end)}.</p>}
        <div className="pair">
          {b.behind > 0 && !over && <button className="button" onClick={() => recordPlan(replan(b.items, Math.max(today, b.start), b.end, rest))}>Share out again</button>}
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
        <p className="muted">{picked ? 'Tap the topics you want, then hold one and drag them all. They’ll follow each other from that day, and the others make room.' : 'To move a topic, hold it and drag it to another day.'}</p>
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
      {picked && (
        <div className="picks">
          <strong role="status">{undo ? undo.say : `${picked.size} selected`}</strong>
          {undo ? <button className="button soft" onClick={() => { recordPlan(undo.back); setUndo(null) }}>Undo</button>
            : <button className="button" disabled={!picked.size} onClick={() => setMoving('picked')}>Move</button>}
          <button className="link" onClick={() => { setPicked(null); setUndo(null) }}>Done</button>
        </div>
      )}

      {sheet === 'dates' && <Dates block={b} taken={[]} onClose={() => setSheet('')} onSaved={() => setSheet('')} />}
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
function Dates({ block, taken, onClose, onSaved }: { block?: Block; taken: Block[]; onClose: () => void; onSaved: (name: string) => void }) {
  const { outline, plans, session, recordPlan } = useStore()
  const today = dayOf(Date.now()), rest = plans.rest(session!.user)
  const [name, setName] = useState(block?.name || '')
  const [start, setStart] = useState(block?.start ?? today)
  const [end, setEnd] = useState(block ? Math.max(block.end, today) : today + 27)
  const topics = outline!.blocks.find((b) => b.name === name)?.topics || []
  const from = block?.done ? Math.max(start, today) : start // days that have begun keep what was done on them
  const left = block?.done ? block.items.length - block.done : topics.length
  const days = spread(left, from, end, rest), used = new Map<number, number>()
  for (const d of days) used.set(d, (used.get(d) || 0) + 1)
  const most = Math.max(0, ...used.values()), least = Math.min(...used.values())
  const studyDays = Array.from({ length: Math.max(0, end - from + 1) }, (_, i) => from + i).filter((d) => !rest.includes(weekday(d))).length

  function save() {
    const changes: [string, number[] | null][] = [['block:' + name, [start, end]]]
    if (block) changes.push(...replan(block.items, from, end, rest)) // in the order they have now
    // A block added again starts in the book's order.
    else for (const t of topics) if (plans.get(session!.user, `move:${name}::${t}`)) changes.push([`move:${name}::${t}`, null])
    recordPlan(changes)
    onSaved(name)
  }
  if (!name) return (
    <Sheet title="Choose a block" onClose={onClose}>
      <div className="choices">
        {outline!.blocks.map((b) => {
          const has = taken.some((t) => t.name === b.name)
          return <button key={b.name} className="option" disabled={has || !b.topics.length} onClick={() => setName(b.name)}><strong>{b.name}</strong><small>{has ? 'Already in your plan' : b.topics.length ? count(b.topics.length, 'topic') : 'Topic list coming'}</small></button>
        })}
      </div>
    </Sheet>
  )
  return (
    <Sheet title={name} onClose={onClose}>
      <div className="fields">
        <DateField label="Start" day={start} onChange={(d) => { setStart(d); if (d > end) setEnd(d + 27) }} />
        <DateField label="Deadline" day={end} min={from} onChange={setEnd} />
      </div>
      <p className={end < from ? 'error' : 'muted'}>{end < from ? 'The deadline has to be after the start.'
        : `${count(left, 'topic')} over ${count(studyDays, 'study day')}: ${studyDays > left ? 'at most 1 a day' : most === least ? `${most} a day` : `${least} or ${most} a day`}.${rest.length ? '' : ' You can set rest days in Plan.'}`}</p>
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
      <p className="muted">No topics are planned on these days. What you have left is shared out over the others. Your flashcards still come, but without an evening reminder.</p>
      <div className="weekdays">
        {week.map(({ d, short, long }) => <button key={d} aria-pressed={rest.includes(d)} aria-label={long} onClick={() => setRest((r) => (r.includes(d) ? r.filter((x) => x !== d) : [...r, d].sort()))}>{short}</button>)}
      </div>
      <button className="button wide" disabled={rest.length === 7} onClick={save}>Save</button>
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
