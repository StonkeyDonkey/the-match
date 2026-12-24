import type { Topic } from './deck/topics.ts'
import { Code, type Ev, type Progress } from './schedule.ts'

/** The cards of every ticked topic. A topic follows the latest tap on itself or on a topic above it. */
export function chosenCards(topics: Topic[], p: Progress, from?: Ev, into = new Set<number>()): Set<number> {
  for (const t of topics) {
    const own = p.tick(t.path), latest = own && (!from || own[0] >= from[0]) ? own : from
    if (latest?.[2] === Code.tick) {
      const inKids = new Set<number>()
      for (const k of t.kids) for (const c of k.cards) inKids.add(c)
      for (const c of t.cards) if (!inKids.has(c)) into.add(c)
    }
    chosenCards(t.kids, p, latest, into)
  }
  return into
}
