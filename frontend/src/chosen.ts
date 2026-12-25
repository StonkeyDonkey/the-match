import type { Topic } from './deck/topics.ts'
import { Code, type Ev, type Progress } from './schedule.ts'

/** The cards of every ticked topic, each with the smallest ticked topic it's in. A topic follows the latest tap on itself or on a topic above it. */
export function tickedParts(topics: Topic[], p: Progress, from?: Ev, into = new Map<number, string>()): Map<number, string> {
  for (const t of topics) {
    const own = p.tick(t.path), latest = own && (!from || own[0] >= from[0]) ? own : from
    if (latest?.[2] === Code.tick) {
      const inKids = new Set<number>()
      for (const k of t.kids) for (const c of k.cards) inKids.add(c)
      for (const c of t.cards) if (!inKids.has(c) && !into.has(c)) into.set(c, t.path)
    }
    tickedParts(t.kids, p, latest, into)
  }
  return into
}

export const chosenCards = (topics: Topic[], p: Progress) => new Set(tickedParts(topics, p).keys())
