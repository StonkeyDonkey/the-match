import { useMemo, useRef, useState } from 'react'
import { chosenCards } from '../chosen'
import CardList from '../components/CardList'
import Mascot from '../components/Mascot'
import Icon from '../components/Icon'
import Sheet from '../components/Sheet'
import type { Step } from '../deck/apkg'
import { BROKEN } from '../deck/files'
import { stillNeeded, unused, type Deck } from '../deck/library'
import type { Topic } from '../deck/topics'
import { Code } from '../schedule'
import { explain, size, useStore } from '../store'

const STEPS: Record<Step, string> = { reading: 'Reading the deck', unpacking: 'Unpacking the cards', sorting: 'Sorting cards into topics' }

/** iPhone greys out .apkg files if a type is asked for, so any file can be chosen and is checked after. */
function FileButton({ className, label, onFile, disabled }: { className: string; label: string; onFile: (f: File) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  return <>
    <button className={className} disabled={disabled} onClick={() => input.current!.click()}>{label}</button>
    <input ref={input} type="file" hidden aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} />
  </>
}

export default function Library({ open, onOpen }: { open?: string; onOpen: (id?: string) => void }) {
  const { decks, addDeck, savePictures, chosen } = useStore()
  const [step, setStep] = useState<Step | null>(null)
  const [error, setError] = useState('')
  const deck = decks.find((d) => d.id === open)

  async function add(file: File) {
    setStep('reading'); setError('')
    try { const id = await addDeck(file, setStep); onOpen(id); savePictures(id) } catch (e) { setError(explain(e)) } finally { setStep(null) }
  }

  if (deck) return <DeckView deck={deck} onBack={() => onOpen()} onAdd={add} adding={step} error={error} />
  return (
    <>
      <header className="head"><h1>Library</h1></header>
      <div className="cols"><div>
      {decks.length > 0 && (
        <section className="list">
          {decks.map((d) => (
            <button key={d.id} className="deck-row" onClick={() => onOpen(d.id)}>
              <span><strong>{d.name}</strong><small>{d.keys.length.toLocaleString()} cards, {chosen.get(d.id)!.size ? `studying ${chosen.get(d.id)!.size.toLocaleString()}` : 'nothing ticked yet'}</small></span>
              <Icon name="next" size={18} />
            </button>
          ))}
        </section>
      )}
      </div><div>
      <section className="panel add">
        {!decks.length && <Mascot size={110} />}
        <h2>Add a deck</h2>
        <p className="muted">Choose an Anki file (.apkg) of any size. It stays on this device and works offline.</p>
        <FileButton className="button wide" label={step ? STEPS[step] + '…' : 'Choose file'} disabled={!!step} onFile={add} />
        {error && <p className="error" role="alert">{error}</p>}
        {step && <p className="muted" role="status">Big decks can take a minute. Keep the app open.</p>}
      </section>
      </div></div>
    </>
  )
}

function DeckView({ deck, onBack, onAdd, adding, error }: { deck: Deck; onBack: () => void; onAdd: (f: File) => void; adding: Step | null; error: string }) {
  const { progress, version, record, savePictures, hasFile, freeSpace, saving, deleteDeck, chosen, say } = useStore()
  const [removing, setRemoving] = useState(false)
  const on = chosen.get(deck.id)!
  const spare = useMemo(() => unused(deck, on), [deck, on])
  const need = useMemo(() => stillNeeded(deck, on), [deck, on])
  const rest = useMemo(() => stillNeeded(deck, deck.keys.keys()), [deck])
  const [listing, setListing] = useState(false)
  const paused = useMemo(() => deck.keys.flatMap((key, k) => (progress.state(key).paused ? [{ key, k, deck }] : [])), [deck, progress, version])
  const broken = useMemo(() => deck.missing.length + deck.saved.chunk.reduce((n, c) => n + (c === BROKEN ? 1 : 0), 0), [deck])
  const mine = saving?.id === deck.id ? saving : null, labels = deck.topics.filter((t) => t.extra)

  function tick(t: Topic, to: boolean) {
    record(t.path, to ? Code.tick : Code.untick)
    if (to) { if (hasFile(deck.id)) savePictures(deck.id); return }
    // A card stays as long as any ticked topic has it. Say so, or the tap would seem to do nothing.
    const staying = (list: Topic[]) => { const on = chosenCards(list, progress); return t.cards.filter((c) => on.has(c)).length }
    const n = staying(deck.topics)
    if (!n) return
    const [top] = [...deck.topics].sort((a, b) => staying([b]) - staying([a]))
    say(`${n.toLocaleString()} ${n === 1 ? 'card stays because it’s' : 'cards stay because they’re'} also in something else you ticked. Look under ${top.name}.`)
  }

  return (
    <>
      <button className="link back" onClick={onBack}><Icon name="back" size={20} />Library</button>
      <header className="head"><div><h1>{deck.name}</h1><p className="muted">{deck.keys.length.toLocaleString()} cards</p></div></header>

      <div className="cols deck"><div>
      {mine ? (
        <section className="panel" role="status">
          <strong>Saving pictures</strong>
          <div className="bar ink"><i style={{ transform: `scaleX(${mine.done / mine.total})` }} /></div>
          <small className="muted">{mine.done.toLocaleString()} of {mine.total.toLocaleString()}. Keep the app open. If it’s interrupted, it continues from here.</small>
        </section>
      ) : need.media.length > 0 && (
        <section className="panel notice">
          <Icon name="picture" />
          <div>
            <p><strong>{need.media.length.toLocaleString()} pictures to save ({size(need.size)}).</strong> Cards appear once all their pictures are on this device.{!hasFile(deck.id) && ' Choose the same deck file again to add them.'}</p>
            {hasFile(deck.id) ? <button className="button" onClick={() => savePictures(deck.id)}>Save pictures</button> : <FileButton className="button" label="Choose deck file" onFile={(f) => savePictures(deck.id, false, f)} />}
          </div>
        </section>
      )}

      </div><div>
      <h3>What are you studying?</h3>
      <section className="list topics">{deck.topics.filter((t) => !t.extra).map((t) => <TopicRow key={t.path} t={t} on={on} onTick={tick} />)}</section>
      {labels.length > 0 && <>
        <h3>Or choose by label</h3>
        <section className="list topics">{labels.map((t) => <TopicRow key={t.path} t={t} on={on} onTick={tick} />)}</section>
        <p className="muted small">Labels are the deck’s own. Their cards are in the topics above too, and count once.</p>
      </>}
      {!deck.labels && (
        <section className="panel">
          <strong>Choose by label too</strong>
          <p className="muted">Decks often label their cards, for example the clinical vignettes. Choose this deck’s file again to see its labels here. Your ticks and progress stay.</p>
          <FileButton className="button soft" label={adding ? STEPS[adding] + '…' : 'Choose deck file'} disabled={!!adding || !!mine} onFile={onAdd} />
          {error && <p className="error" role="alert">{error}</p>}
        </section>
      )}
      </div><div>
      {!mine && !need.media.length && rest.media.length > 0 && (
        <section className="panel">
          <strong>Keep every picture here</strong>
          <p className="muted">Then you can tick any topic later without the deck file. Uses {size(rest.size)} on this device.</p>
          {hasFile(deck.id) ? <button className="button soft" onClick={() => savePictures(deck.id, true)}>Save them all</button> : <FileButton className="button soft" label="Choose deck file" onFile={(f) => savePictures(deck.id, true, f)} />}
        </section>
      )}

      {!mine && on.size > 0 && spare.size > 0 && (
        <section className="panel">
          <strong>Free up {size(spare.size)}</strong>
          <p className="muted">Removes pictures of topics you haven’t ticked. If you tick them again, you’ll need the deck file.</p>
          <button className="button soft" onClick={() => freeSpace(deck.id, spare.chunks)}>Remove those pictures</button>
        </section>
      )}

      {paused.length > 0 && (
        <section className="panel spread">
          <strong>{paused.length} paused {paused.length === 1 ? 'card' : 'cards'}</strong>
          <button className="button soft" onClick={() => setListing(true)}>See {paused.length === 1 ? 'it' : 'them'}</button>
        </section>
      )}
      {listing && paused.length > 0 && (
        <Sheet title="Paused cards" onClose={() => setListing(false)}>
          <CardList cards={paused} action="Resume" onAction={(c) => record(c.key, Code.resume)} />
          <button className="button soft wide" onClick={() => paused.forEach((c) => record(c.key, Code.resume))}>Resume all</button>
        </Sheet>
      )}
      {(broken > 0 || deck.web > 0 || deck.skipped > 0) && (
        <section className="panel facts">
          <strong>About this deck file</strong>
          {broken > 0 && <p>{broken} {broken === 1 ? 'picture or sound is' : 'pictures or sounds are'} missing or damaged in the file itself. Those cards say so.</p>}
          {deck.web > 0 && <p>{deck.web} {deck.web === 1 ? 'note uses a picture' : 'notes use pictures'} from a website, which only {deck.web === 1 ? 'shows' : 'show'} when you’re online.</p>}
          {deck.skipped > 0 && <p>{deck.skipped.toLocaleString()} cards that cover parts of a picture aren’t supported yet and are left out.</p>}
        </section>
      )}
      <button className="link danger" onClick={() => setRemoving(true)}>Remove deck from this device</button>
      </div></div>
      {removing && (
        <Sheet title={`Remove ${deck.name}?`} onClose={() => setRemoving(false)}>
          <p className="muted">Its cards and pictures leave this device. Your progress is kept and returns if you add the deck again.</p>
          <button className="button wide red" onClick={() => { setRemoving(false); deleteDeck(deck.id); onBack() }}>Remove deck</button>
        </Sheet>
      )}
    </>
  )
}

function TopicRow({ t, on, onTick }: { t: Topic; on: Set<number>; onTick: (t: Topic, to: boolean) => void }) {
  const [open, setOpen] = useState(false)
  const n = useMemo(() => t.cards.reduce((s, c) => s + (on.has(c) ? 1 : 0), 0), [t, on])
  const state = n === 0 ? 'none' : n === t.cards.length ? 'all' : 'some'
  return (
    <div className="topic">
      <div className="topic-line">
        <button className="tick" role="checkbox" aria-checked={state === 'some' ? 'mixed' : state === 'all'} onClick={() => onTick(t, state !== 'all')}>
          <span className={'box ' + state}>{state !== 'none' && <Icon name={state === 'all' ? 'check' : 'dash'} size={16} />}</span>
          <span className="topic-name">{t.name}</span>
          <small>{state === 'some' ? `${n.toLocaleString()} of ` : ''}{t.cards.length.toLocaleString()}</small>
        </button>
        {t.kids.length > 0 ? <button className={open ? 'expand open' : 'expand'} aria-expanded={open} aria-label={`Topics in ${t.name}`} onClick={() => setOpen(!open)}><Icon name="next" size={18} /></button> : <span className="expand" />}
      </div>
      {open && <div className="kids">{t.kids.map((k) => <TopicRow key={k.path} t={k} on={on} onTick={onTick} />)}</div>}
    </div>
  )
}
