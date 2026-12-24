import { useEffect, useState } from 'react'
import { readCard, type Deck } from '../deck/library'

export type Listed = { key: string; deck: Deck; k: number; note?: string }
const MOST = 100 // shortcut: rows shown at once; add paging if anyone ever keeps more than this

const words = (html: string) => {
  const doc = new DOMParser().parseFromString(html.replace(/<(br|\/?(div|p|li|td))\b/gi, ' $&'), 'text/html') // or lines would run together
  doc.querySelectorAll('style, script, details').forEach((x) => x.remove())
  return doc.body.textContent!.replace(/\[sound:[^\]]*\]/g, '').replace(/\s+/g, ' ').trim() || 'Picture card'
}

/** Cards as a list of their questions. */
export default function CardList({ cards, action, onAction }: { cards: Listed[]; action?: string; onAction?: (c: Listed) => void }) {
  const [text, setText] = useState<Record<string, string>>({})
  const shown = cards.slice(0, MOST), ids = shown.map((c) => c.key).join()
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
          <span><span className="question">{text[c.key] || '…'}</span>{c.note && <small>{c.note}</small>}</span>
          {action && <button className="link" onClick={() => onAction!(c)} aria-label={`${action}: ${text[c.key] || 'card'}`}>{action}</button>}
        </div>
      ))}
      {cards.length > MOST && <p className="muted">And {(cards.length - MOST).toLocaleString()} more.</p>}
    </div>
  )
}
