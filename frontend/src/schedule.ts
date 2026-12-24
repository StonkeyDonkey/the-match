// Progress is a list of small events; when a card comes back is always worked out from that list.
// So a phone and a laptop that were both offline can simply join their lists.
import { createEmptyCard, fsrs, State, type Card, type Grade } from 'ts-fsrs'

export const Code = { undo: 0, forgot: 1, hard: 2, got: 3, easy: 4, pause: 5, resume: 6, skip: 7, tick: 8, untick: 9, newPerDay: 10 } as const
export const eventId = (e: Ev) => `${e[0]}|${e[1]}|${e[2]}`
/** [time in ms, card key (or topic path for ticks), code, for undo: the time of the undone event, for newPerDay: the number] */
export type Ev = [t: number, key: string, code: number, ref?: number]

export const NEW_PER_DAY = 20 // until someone picks their own number
export const NEW_KEY = 'new-per-day'
const MISSES = 3, RIGHT_AGAIN = 3
const LONGEST_WAIT = 60 // days, so everything keeps coming back before the exam
const STEP = '10m'
const AHEAD = 20 * 60e3 // with nothing else to do, a "10 min" card may come up this much early
const scheduler = fsrs({ enable_fuzz: false, learning_steps: [STEP], relearning_steps: [STEP], maximum_interval: LONGEST_WAIT })

/** The study day a moment belongs to; it changes at 4 am, so late-night study counts for the day before. */
export function dayOf(t: number): number {
  const d = new Date(t)
  d.setHours(d.getHours() - 4)
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5)
}

export type CardState = { card: Card | null; answers: Ev[]; paused: boolean; skipped: number }
const FRESH: CardState = { card: null, answers: [], paused: false, skipped: -1 }

export class Progress {
  private events = new Map<string, Ev[]>()
  private states = new Map<string, CardState>()
  private ticks = new Map<string, Ev>()
  private seen = new Set<string>()
  private perDay: Ev | null = null
  /** Grows with every tick or untick, so the list of chosen cards is only rebuilt when it must be. */
  tickCount = 0

  /** Adds events in any order; ones already known are ignored. Returns the new ones. */
  add(list: Ev[]): Ev[] {
    const fresh = list.filter((e) => {
      const id = eventId(e)
      return !this.seen.has(id) && this.seen.add(id)
    })
    for (const e of fresh) {
      const key = e[1]
      if (e[2] === Code.newPerDay) { if (!this.perDay || e[0] > this.perDay[0]) this.perDay = e; continue }
      if (e[2] >= Code.tick) {
        this.tickCount++
        const old = this.ticks.get(key)
        if (!old || e[0] > old[0] || (e[0] === old[0] && e[2] > old[2])) this.ticks.set(key, e)
        continue
      }
      this.states.delete(key)
      const all = this.events.get(key)
      if (all) all.push(e)
      else this.events.set(key, [e])
    }
    return fresh
  }

  state(key: string): CardState {
    const known = this.states.get(key)
    if (known) return known
    const all = this.events.get(key)
    if (!all) return FRESH
    all.sort((a, b) => a[0] - b[0] || a[2] - b[2])
    const undone = new Set(all.filter((e) => e[2] === Code.undo).map((e) => e[3]))
    const s: CardState = { card: null, answers: [], paused: false, skipped: -1 }
    for (const e of all) {
      const [t, , code] = e
      if (code === Code.undo || undone.has(t)) continue
      if (code === Code.pause || code === Code.resume) s.paused = code === Code.pause
      else if (code === Code.skip) s.skipped = dayOf(t)
      else { s.card = scheduler.next(s.card || createEmptyCard(new Date(t)), new Date(t), code as Grade).card; s.answers.push(e) }
    }
    this.states.set(key, s)
    return s
  }

  get newPerDay(): number { return this.perDay?.[3] ?? NEW_PER_DAY }

  /** The latest tick or untick of a topic. */
  tick(path: string): Ev | undefined { return this.ticks.get(path) }

  /** How many answers were given on the study day of `now`, on any device. */
  answeredOn(now: number): number {
    const day = dayOf(now)
    let n = 0
    for (const key of this.events.keys()) for (const a of this.state(key).answers) if (dayOf(a[0]) === day) n++
    return n
  }

  /** Cards first seen on the study day of `now`: they use up the day's new cards. */
  startedOn(now: number): number {
    const day = dayOf(now)
    let n = 0
    for (const key of this.events.keys()) { const a = this.state(key).answers[0]; if (a && dayOf(a[0]) === day) n++ }
    return n
  }
}

export type Queue<T> = {
  /** What to show now, or null. */
  next: T | null
  /** The one after it, so it can be made ready. */
  then: T | null
  /** How many are left today, counting ones that come back in a few minutes. */
  left: number
  review: number
  fresh: number
  /** When nothing can be shown now but something returns today. */
  waitUntil: number | null
}

/** `topic` shares the day's new cards out evenly, so a second topic doesn't wait for the first to be finished. */
export function buildQueue<T extends { key: string; topic?: string }>(p: Progress, cards: Iterable<T>, now: number): Queue<T> {
  const today = dayOf(now), learning: [number, T][] = [], review: [number, T][] = [], fresh: T[] = [], seen = new Set<string>()
  const room = Math.max(0, p.newPerDay - p.startedOn(now))
  const topics = new Map<string, { started: number; cards: T[] }>()
  for (const c of cards) {
    const s = p.state(c.key)
    let topic = topics.get(c.topic || '')
    if (!topic) topics.set(c.topic || '', topic = { started: 0, cards: [] })
    if (s.paused || s.skipped === today || (!s.card && topic.cards.length >= room)) continue
    if (seen.has(c.key)) continue // the same card in two decks counts once
    seen.add(c.key)
    if (!s.card) { topic.cards.push(c); continue }
    const began = s.answers[0][0]
    if (began > now - 864e5 && dayOf(began) === today) topic.started++
    const due = s.card.due.getTime()
    if (s.card.state === State.Review) { if (dayOf(due) <= today) review.push([due, c]) }
    else if (dayOf(due) <= today) learning.push([due, c])
  }
  const open = [...topics.values()].filter((t) => t.cards.length).map((t) => ({ ...t, at: 0 }))
  while (fresh.length < room) {
    let least = null
    for (const t of open) if (t.at < t.cards.length && (!least || t.started + t.at < least.started + least.at)) least = t
    if (!least) break
    fresh.push(least.cards[least.at++])
  }
  const soonest = (a: [number, T], b: [number, T]) => a[0] - b[0]
  learning.sort(soonest); review.sort(soonest)
  const first = learning[0]
  const line = [...learning.filter(([due]) => due <= now), ...review].map(([, c]) => c).concat(fresh)
  const next = line[0] || (first && first[0] <= now + AHEAD ? first[1] : null)
  return { next, then: line[1] || null, left: learning.length + review.length + fresh.length, review: learning.length + review.length, fresh: fresh.length, waitUntil: !next && first ? first[0] : null }
}

/** Forgotten 3 times or more, and not yet right 3 times in a row since. */
export const misses = (s: CardState) => s.answers.filter((a) => a[2] === Code.forgot).length
export function keepsMissing(s: CardState): boolean {
  return !s.paused && s.answers.length >= MISSES && misses(s) >= MISSES && s.answers.slice(-RIGHT_AGAIN).some((a) => a[2] === Code.forgot)
}

/** In how many days the last of the new cards will have been shown once; null when none are. */
export function daysToStart(unseen: number, perDay: number, startedToday: number): number | null {
  const later = unseen - Math.max(0, perDay - startedToday)
  return later <= 0 ? 0 : perDay ? Math.ceil(later / perDay) : null
}

/** What each button would do, in words: "10 min", "2 days". */
export function choices(s: CardState, now: number): { grade: Grade; wait: string }[] {
  const at = new Date(now)
  return ([1, 2, 3, 4] as Grade[]).map((grade) => {
    const next = scheduler.next(s.card || createEmptyCard(at), at, grade).card
    const ms = next.due.getTime() - now
    const days = dayOf(next.due.getTime()) - dayOf(now)
    return { grade, wait: next.state !== State.Review ? `${Math.round(ms / 6e4)} min` : days <= 1 ? '1 day' : `${days} days` }
  })
}
