// Progress is a list of small events; when a card comes back is always worked out from that list.
// So a phone and a laptop that were both offline can simply join their lists.
import { createEmptyCard, default_w, fsrs, State, type Card, type Grade } from 'ts-fsrs'

export const Code = { undo: 0, forgot: 1, hard: 2, got: 3, easy: 4, pause: 5, resume: 6, skip: 7, tick: 8, untick: 9, newPerDay: 10, wait: 11 } as const
export const eventId = (e: Ev) => `${e[0]}|${e[1]}|${e[2]}`
/** [time in ms, card key (or topic path for ticks), code, for undo: the time of the undone event, for newPerDay and wait: the number] */
export type Ev = [t: number, key: string, code: number, ref?: number]

export const NEW_PER_DAY = 20 // until someone picks their own number
export const NEW_KEY = 'new-per-day'
export const MIX_KEY = 'mix-topics' // saved as a tick or untick, like a topic: older versions and the server already understand those
const NEW_TODAY = 'new-today:' // + the number, saved with the skip code: another number of new cards, for that day only
const UNTIL = 'until:' // + the last study day to skip + ':' + the card, saved with the skip code: postponed for longer than today
const MISSES = 3, RIGHT_AGAIN = 3
const AHEAD = 20 * 60e3 // with nothing else to do, a "10 min" card may come up this much early

/** Minutes for forgot and hard; days for the first got it and easy, and for the longest wait there is. */
export type Waits = { forgot: number; hard: number; got: number; easy: number; longest: number }
export const RECOMMENDED: Waits = { forgot: 10, hard: 15, got: 2, easy: 8, longest: 60 } // 60 keeps everything coming back before the exam
export const waitKey = (k: keyof Waits) => 'wait:' + k // saved as an event with the number, or 0 for the recommended one
type Timing = { waits: Waits; own: boolean; next: (card: Card | null, t: number, grade: Grade) => Card }

function timing(own: Partial<Waits>): Timing {
  const waits = { ...RECOMMENDED, ...own }
  waits.easy = Math.max(waits.easy, waits.got + 1)
  // FSRS starts from the first wait of Got it and Easy, and grows the later ones from there.
  const w = [...default_w]
  if (own.got) w[2] = own.got
  if (own.easy) w[3] = own.easy
  w[3] = Math.max(w[3], w[2] + 1)
  const scheduler = fsrs({ w, enable_fuzz: false, learning_steps: ['10m'], relearning_steps: ['10m'], maximum_interval: waits.longest })
  return {
    waits, own: Object.keys(own).length > 0,
    next(card, t, grade) {
      const day = studyDate(t), next = scheduler.next(card || createEmptyCard(day), day, grade).card
      next.scheduled_days = Math.min(next.scheduled_days, waits.longest)
      next.due = new Date(t + (next.state === State.Review ? next.scheduled_days * 1440 : grade === 1 ? waits.forgot : waits.hard) * 6e4)
      return next
    },
  }
}
const USUAL = timing({})

/** The study day a moment belongs to; it changes at 4 am, so late-night study counts for the day before. */
export function dayOf(t: number): number {
  const d = new Date(t)
  d.setHours(d.getHours() - 4)
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5)
}

/** The study day as a date for FSRS, which counts days in London time: a card must not seem a day older because midnight passed there. */
export const studyDate = (t: number) => new Date(dayOf(t) * 864e5)

export type CardState = { card: Card | null; answers: Ev[]; paused: boolean; /** The last study day it stays away. */ skipped: number }
const FRESH: CardState = { card: null, answers: [], paused: false, skipped: -1 }

export class Progress {
  private events = new Map<string, Ev[]>()
  private states = new Map<string, CardState>()
  private ticks = new Map<string, Ev>()
  private seen = new Set<string>()
  private perDay: Ev | null = null
  private perToday: Ev | null = null
  private waitEvents: Ev[] = []
  private timings = new Map<string, Timing>()
  /** Grows with every tick or untick, so the list of chosen cards is only rebuilt when it must be. */
  tickCount = 0

  /** Adds events in any order; ones already known are ignored. Returns the new ones. */
  add(list: Ev[]): Ev[] {
    const fresh = list.filter((e) => {
      const id = eventId(e)
      return !this.seen.has(id) && this.seen.add(id)
    })
    for (let e of fresh) {
      if (e[1].startsWith(UNTIL)) { const [, day, ...card] = e[1].split(':'); e = [e[0], card.join(':'), e[2], Number(day)] }
      const key = e[1]
      if (e[2] === Code.newPerDay) { if (!this.perDay || e[0] > this.perDay[0]) this.perDay = e; continue }
      if (key.startsWith(NEW_TODAY)) { if (!this.perToday || e[0] > this.perToday[0]) this.perToday = e; continue }
      if (e[2] === Code.wait) { this.waitEvents.push(e); this.waitEvents.sort((a, b) => a[0] - b[0]); this.states.clear(); continue }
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
      if (code === Code.pause) s.paused = true
      else if (code === Code.resume) { s.paused = false; s.skipped = -1 }
      else if (code === Code.skip) s.skipped = e[3] ?? dayOf(t)
      else { s.card = this.timingAt(t).next(s.card, t, code as Grade); s.answers.push(e) }
    }
    this.states.set(key, s)
    return s
  }

  /** The waits as they were set at that moment, so a change never moves cards that already have their day. */
  timingAt(t: number): Timing {
    if (!this.waitEvents.length) return USUAL
    const own: Record<string, number> = {}
    for (const e of this.waitEvents) if (e[0] <= t) { const k = e[1].slice(5); if (e[3]) own[k] = e[3]; else delete own[k] }
    const id = JSON.stringify(own)
    let known = this.timings.get(id)
    if (!known) this.timings.set(id, known = timing(own))
    return known
  }

  get newPerDay(): number { return this.perDay?.[3] ?? NEW_PER_DAY }

  /** New cards for the study day of `now`: that day's own number, unless the daily one was changed after it. */
  newOn(now: number): number {
    const e = this.perToday
    return e && dayOf(e[0]) === dayOf(now) && e[0] > (this.perDay?.[0] || 0) ? Number(e[1].slice(NEW_TODAY.length)) : this.newPerDay
  }

  /** Whether new cards take turns between topics. On until someone turns it off. */
  get mixing(): boolean { return this.tick(MIX_KEY)?.[2] !== Code.untick }

  /** The latest tick or untick of a topic. */
  tick(path: string): Ev | undefined { return this.ticks.get(path) }

  /** Every card answered at least once. */
  answered(): CardState[] { return [...this.events.keys()].map((key) => this.state(key)).filter((s) => s.answers.length) }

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
  /** The ones seen before, those that have waited longest first. */
  due: T[]
  /** When nothing can be shown now but something returns today. */
  waitUntil: number | null
}

/** A card's place in the day's shuffle: the same on every device, another one each day. */
function place(key: string, day: number): number {
  let h = day
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
  h = Math.imul(h ^ h >>> 15, 2246822507) // without these two, cards of one note would stay side by side
  h = Math.imul(h ^ h >>> 13, 3266489909)
  return (h ^ h >>> 16) >>> 0
}

/** Cards seen before come mixed, the day that has waited longest first: always in the same order, one card would give away the next. New cards take turns between the topics (`part`), in order inside each one, or finish one topic before the next when mixing is off. `full` is the day as it was before anything was postponed. */
export function buildQueue<T extends { key: string; part?: string }>(p: Progress, cards: Iterable<T>, now: number, full = false): Queue<T> {
  const today = dayOf(now), learning: [number, T][] = [], review: [number, T][] = [], mixed: [number, T][] = [], fresh: T[] = [], seen = new Set<string>()
  const room = Math.max(0, (full ? p.newPerDay : p.newOn(now)) - p.startedOn(now))
  const parts = new Map<string, { last: number; cards: T[] }>() // `last`: when it last gave a new card
  for (const c of cards) {
    const s = p.state(c.key)
    let part = parts.get(c.part || '')
    if (!part) parts.set(c.part || '', part = { last: 0, cards: [] })
    if (s.card) part.last = Math.max(part.last, s.answers[0][0])
    if (s.paused || (s.skipped >= today && !(full && s.card)) || (!s.card && part.cards.length >= room)) continue
    if (seen.has(c.key)) continue // the same card in two decks counts once
    seen.add(c.key)
    if (!s.card) { part.cards.push(c); continue }
    const due = s.card.due.getTime()
    const day = dayOf(due)
    if (day > today) continue
    if (s.card.state === State.Review) { review.push([due, c]); mixed.push([day * 2 ** 32 + place(c.key, today), c]) }
    else learning.push([due, c])
  }
  const open = [...parts.values()].filter((t) => t.cards.length)
  // The one that has waited longest goes first, so with more topics than new cards a day each still gets its turn.
  const turns = p.mixing ? open.sort((a, b) => a.last - b.last) : [{ cards: open.flatMap((t) => t.cards) }]
  for (let i = 0; fresh.length < room && turns.some((t) => i < t.cards.length); i++) for (const t of turns) if (i < t.cards.length && fresh.length < room) fresh.push(t.cards[i])
  const soonest = (a: [number, T], b: [number, T]) => a[0] - b[0]
  learning.sort(soonest); review.sort(soonest); mixed.sort(soonest)
  const first = learning[0]
  const line = [...learning.filter(([due]) => due <= now), ...mixed].map(([, c]) => c).concat(fresh)
  const next = line[0] || (first && first[0] <= now + AHEAD ? first[1] : null)
  return { next, then: line[1] || null, left: learning.length + review.length + fresh.length, review: learning.length + review.length, fresh: fresh.length, due: [...learning, ...review].map(([, c]) => c), waitUntil: !next && first ? first[0] : null }
}

/** In how many days a card that is due comes back: 0 is today, 1 tomorrow. */
export const awayFor = (p: Progress, key: string, now: number) => Math.max(0, p.state(key).skipped - dayOf(now) + 1)

/** What to record so that this many new cards are left today, and each seen-before card comes back in `away` days (not in there: today). */
export function editToday(p: Progress, cards: { key: string; part?: string }[], now: number, fresh: number, away: Map<string, number>): [key: string, code: number][] {
  const all = buildQueue(p, cards, now, true), changes: [string, number][] = []
  if (fresh !== buildQueue(p, cards, now).fresh) changes.push([NEW_TODAY + (fresh >= all.fresh ? p.newPerDay : p.startedOn(now) + fresh), Code.skip])
  for (const { key } of all.due) {
    const days = away.get(key) || 0
    if (days !== awayFor(p, key, now)) changes.push(!days ? [key, Code.resume] : [days === 1 ? key : `${UNTIL}${dayOf(now) + days - 1}:${key}`, Code.skip])
  }
  return changes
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
export function choices(p: Progress, key: string, now: number): { grade: Grade; wait: string }[] {
  const { card } = p.state(key), timing = p.timingAt(now)
  return ([1, 2, 3, 4] as Grade[]).map((grade) => {
    const next = timing.next(card, now, grade)
    const ms = next.due.getTime() - now
    const days = dayOf(next.due.getTime()) - dayOf(now)
    return { grade, wait: next.state !== State.Review ? `${Math.round(ms / 6e4)} min` : days <= 1 ? '1 day' : `${days} days` }
  })
}
