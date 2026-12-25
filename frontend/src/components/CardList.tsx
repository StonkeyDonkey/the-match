import { useEffect, useState, type ReactNode } from 'react'
import { readCard, type Deck } from '../deck/library'
import Icon from './Icon'

export type Listed = { key: string; deck: Deck; k: number; note?: string }
const MOST = 100 // rows shown at once

const words = (html: string) => {
  const doc = new DOMParser().parseFromString(html.replace(/<(br|\/?(div|p|li|td))\b/gi, ' $&'), 'text/html') // or lines would run together
  doc.querySelectorAll('style, script, details').forEach((x) => x.remove())
  return doc.body.textContent!.replace(/\[sound:[^\]]*\]/g, '').replace(/\s+/g, ' ').trim() || 'Picture card'
}

/** Cards as a list of their questions, with a button each, or a tick each (`side` stands beside it). */
export default function CardList({ cards, action, onAction, ticked, side }: { cards: Listed[]; action?: string; onAction?: (c: Listed) => void; ticked?: (c: Listed) => boolean; side?: (c: Listed, question: string) => ReactNode }) {
  const [text, setText] = useState<Record<string, string>>({})
  const [most, setMost] = useState(MOST)
  const shown = cards.slice(0, most), ids = shown.map((c) => c.key).join()
  useEffect(() => {
    let gone = false
    Promise.all(shown.map(async (c) => [c.key, await readCard(c.deck, c.k).then((r) => words(r.front), () => 'This card couldn’t be opened')]))
      .then((list) => { if (!gone) setText(Object.fromEntries(list)) })
    return () => { gone = true }
  }, [ids])
  return (
    <div className="card-list">
      {shown.map((c) => (
        <div key={c.key}>
          {ticked ? (
            <button className="tick" role="checkbox" aria-checked={ticked(c)} onClick={() => onAction!(c)}>
              <span className={ticked(c) ? 'box all' : 'box'}>{ticked(c) && <Icon name="check" size={16} />}</span>
              <span><span className="question">{text[c.key] || '…'}</span>{c.note && <small>{c.note}</small>}</span>
            </button>
          ) : <span><span className="question">{text[c.key] || '…'}</span>{c.note && <small>{c.note}</small>}</span>}
          {side?.(c, text[c.key] || 'card')}
          {action && <button className="link" onClick={() => onAction!(c)} aria-label={`${action}: ${text[c.key] || 'card'}`}>{action}</button>}
        </div>
      ))}
      {cards.length > most && <button className="link" onClick={() => setMost(most + MOST)}>Show more ({(cards.length - most).toLocaleString()})</button>}
    </div>
  )
}
