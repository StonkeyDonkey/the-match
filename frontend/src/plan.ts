// Study plans. Each is a set of small settings (a block's dates, a topic done, a topic moved); the newest
// value of each wins, so a phone and a laptop that were both offline can simply join theirs.
// Days are whole numbers, as in dayOf().
import { dayOf } from './schedule.ts'
export type PlanEv = [t: number, key: string, value: PlanValue | null]
/** Numbers for plans and card totals, words for the board (see hub.ts). */
export type PlanValue = number[] | string[]
export type Outline = { people: { id: string; name: string }[]; blocks: { name: string; topics: string[] }[] }
/** `at` is its place in the block's order: the book's, until topics are moved together or shared out again. */
export type Item = { id: string; topic: string; block: string; day: number; at: number; pages: number; done: boolean }
export type Block = { name: string; start: number; end: number; /** Light, normal or deep; none for a block from before there was a choice. */ level?: Level; items: Item[]; done: number; behind: number; ahead: number }

export const toIso = (day: number) => new Date(day * 864e5).toISOString().slice(0, 10)
export const fromIso = (s: string) => Math.round(Date.parse(s) / 864e5)
/** 0 is Sunday. */
export const weekday = (day: number) => new Date(day * 864e5).getUTCDay()
export const sayDay = (day: number, how: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) => new Date(day * 864e5).toLocaleDateString(undefined, { ...how, timeZone: 'UTC' })

export type Level = 1 | 2 | 3
export const LEVELS: [Level, string, share: number][] = [[1, 'Light', 0.5], [2, 'Normal', 1], [3, 'Deep', 1.5]]
const shareOf = (level: Level = 2) => LEVELS[level - 1][2]

/** A weekday in the rest list plus this is half a study day. */
export const HALF = 10
const room = (day: number, rest: number[]) => (rest.includes(weekday(day)) ? 0 : rest.includes(weekday(day) + HALF) ? 0.5 : 1)
/** Study days from start to end; a half day counts as half. */
export function studyDays(start: number, end: number, rest: number[]): number {
  let n = 0
  for (let d = start; d <= end; d++) n += room(d, rest)
  return n
}

// Reviews and the last weeks are blocks like any other, so they can be moved, ticked and given other dates the same way.
const REVIEW = ' (review)', REVIEW_SHARE = 0.43 // of the reading time: 10 pages a day the first time, 23 the second
const REVIEW_AFTER = 28 // days after finishing: about a tenth of the time to an exam most of a year away
export const LAST = 'Last 6 weeks', LAST_DAYS = 42
export const isReview = (name: string) => name.endsWith(REVIEW)
export const withExtras = (blocks: Outline['blocks']): Outline['blocks'] => [
  ...blocks, ...blocks.map((b) => ({ name: b.name + REVIEW, topics: b.topics })),
  { name: LAST, topics: [1, 2, 3, 4, 5].map((n) => `Practice exam ${n}`) },
]

/** How many pages each topic takes, from the "(p. 330)" in its name: up to the next page, shared by topics on the same one. */
export function pagesOf(topics: string[]): number[] {
  const known = pagesKnown.get(topics)
  if (known) return known
  const at = topics.map((t) => Number(/\(p\. ?(\d+)/.exec(t)?.[1] || 0)), pages = [...new Set(at)].filter(Boolean).sort((a, b) => a - b)
  const out = at.map((p) => (p ? ((pages[pages.indexOf(p) + 1] || p + 1) - p) / at.filter((x) => x === p).length : 1))
  pagesKnown.set(topics, out)
  return out
}
const pagesKnown = new WeakMap<string[], number[]>()
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)

// Practice questions of the bank; practice exams are not in them. The sources for these numbers are in docs/design.md, section 4.
export const QUESTIONS = 'block:Questions' // the total; keys the server already takes, and no First Aid block has this name
export const questionsKey = (block: string) => `${QUESTIONS}::${block}`
const USUAL_QUESTIONS = 3579 // until someone gives their own number
const FIRST_READ = 0.5, REVIEW_READ = 0.15 // how much of a block's questions go with its first read, and with its review
const PAGE = 3 // a first read of a page takes as long as this many questions: about 14 minutes against 4.5, explanations included
/** The friends' UWorld Step 1 bank by system (December 2026), put under First Aid blocks. With the mixed ones it is the usual total. */
const UWORLD: Record<string, number> = {
  Biochemistry: 126, Immunology: 107, Microbiology: 300, Pathology: 23, Pharmacology: 75, 'Public Health Sciences': 227, Cardiovascular: 416, Endocrine: 161,
  Gastrointestinal: 306, 'Hematology and Oncology': 228, 'Musculoskeletal, Skin, and Connective Tissue': 259, 'Neurology and Special Senses': 470,
  Psychiatry: 178, Renal: 224, Reproductive: 190, Respiratory: 265,
}
const MIXED = 24 // "Miscellaneous (Multisystem)": no block's, so they are for the last weeks
/** Questions per block: the numbers someone typed, and what is left of the total shared over the other blocks as UWorld's are. */
export function shareQuestions(outline: Outline['blocks'], total: number, typed: (name: string) => number | undefined): Map<string, number> {
  const usual = (b: Outline['blocks'][number]) => UWORLD[b.name] ?? sum(pagesOf(b.topics)) * 5 // a block a new edition renamed
  const open = outline.filter((b) => typed(b.name) === undefined), left = Math.max(0, total - sum(outline.map((b) => typed(b.name) ?? 0))), all = sum(open.map(usual)) + MIXED
  return new Map(outline.map((b) => [b.name, total ? typed(b.name) ?? (left * usual(b)) / all : 0]))
}

/** What is left of a block or a review: its pages, the questions to do along with them, and the time both take, counted in pages. */
export function workOf(plans: Plans, user: string, outline: Outline['blocks'], name: string, level?: Level, fresh = false): { pages: number; questions: number; time: number } {
  const review = isReview(name), book = outline.find((b) => b.name === name || b.name + REVIEW === name)!, pages = pagesOf(book.topics)
  const left = sum(book.topics.map((t, i) => (!fresh && plans.get(user, `done:${name}::${t}`) ? 0 : pages[i])))
  const questions = plans.questionsBy(user, outline).get(book.name)! * (left / (sum(pages) || 1)) * (review ? REVIEW_READ : FIRST_READ) * shareOf(level)
  return { pages: left, questions, time: left * shareOf(level) * (review ? REVIEW_SHARE : 1) + questions / PAGE }
}

/** Questions a day in the last weeks to finish the ones the blocks and their reviews leave. Practice exam days have none. */
export function questionsAtTheEnd(plans: Plans, user: string, outline: Outline['blocks'], start: number, end: number): number {
  const level = (name: string) => shareOf(plans.get(user, 'block:' + name)?.[2] as Level | undefined)
  const by = [...plans.questionsBy(user, outline)], mixed = Math.max(0, plans.questions(user) - sum(by.map(([, n]) => n)))
  const left = mixed + sum(by.map(([name, n]) => n * Math.max(0, 1 - FIRST_READ * level(name) - REVIEW_READ * level(name + REVIEW))))
  return left / Math.max(1, studyDays(start, end - 1, plans.rest(user)) - 5)
}

export class Plans {
  private of = new Map<string, Map<string, PlanEv>>()

  /** Returns the ones that changed something. */
  add(user: string, list: PlanEv[]): PlanEv[] {
    let mine = this.of.get(user)
    if (!mine) this.of.set(user, mine = new Map())
    return list.filter((e) => {
      const old = mine.get(e[1])
      if (old && (old[0] > e[0] || (old[0] === e[0] && JSON.stringify(old[2]) >= JSON.stringify(e[2])))) return false
      mine.set(e[1], e)
      return true
    })
  }

  get(user: string, key: string): number[] | null { return (this.of.get(user)?.get(key)?.[2] as number[]) || null }
  /** Everything of a person that starts with `prefix` and wasn't removed. */
  all(user: string, prefix: string): PlanEv[] { return [...(this.of.get(user)?.values() || [])].filter((e) => e[2] && e[1].startsWith(prefix)) }
  questions(user: string): number { return this.get(user, QUESTIONS)?.[0] ?? USUAL_QUESTIONS }
  questionsBy(user: string, outline: Outline['blocks']): Map<string, number> { return shareQuestions(outline, this.questions(user), (name) => this.get(user, questionsKey(name))?.[0]) }
  rest(user: string): number[] { return this.get(user, 'rest') || [] }

  blocks(user: string, outline: Outline['blocks'], today: number): Block[] {
    const out: Block[] = []
    for (const { name, topics } of withExtras(outline)) {
      const dates = this.get(user, 'block:' + name)
      if (!dates) continue
      const [start, end] = dates, level = dates[2] as Level | undefined, pages = pagesOf(topics)
      const days = spread(level ? pages : topics.map(() => 1), start, end, this.rest(user)) // older plans keep the days they had
      const items = topics.map((topic, i) => {
        const id = name + '::' + topic, moved = this.get(user, 'move:' + id)
        return { id, topic, block: name, day: moved?.[0] ?? days[i], at: moved?.[1] ?? i, pages: pages[i], done: !!this.get(user, 'done:' + id) }
      }).sort((a, b) => a.day - b.day || a.at - b.at)
      out.push({ name, start, end, level, items, done: items.filter((i) => i.done).length, ...pace(items, today) })
    }
    return out.sort((a, b) => a.start - b.start || a.end - b.end)
  }
}

/** A day for each topic, in order, with as even a share of the pages as possible. Rest days get none, half days half. */
export function spread(pages: number[], start: number, end: number, rest: number[]): number[] {
  let days = Array.from({ length: Math.max(1, end - start + 1) }, (_, i) => start + i)
  const work = days.filter((d) => room(d, rest))
  if (work.length) days = work
  const rooms = days.map((d) => (work.length ? room(d, rest) : 1)), each = sum(rooms) / sum(pages)
  let day = 0, full = rooms[0], before = 0
  return pages.map((p) => {
    while (day < days.length - 1 && before * each > full - 1e-9) full += rooms[++day]
    before += p
    return days[day]
  })
}

/**
 * Suggested dates for a block: its fair share of the study days up to the last 6 weeks before the exam, by the time its
 * pages and questions take. Room is kept for a review of every block.
 * Null without an exam day, or when there is nothing left to share out.
 */
export function suggest(plans: Plans, user: string, outline: Outline['blocks'], name: string, level: Level, start: number, today: number): { start: number; end: number } | null {
  const exam = plans.get(user, 'exam')?.[0], rest = plans.rest(user)
  if (exam === undefined || exam <= today) return null
  if (name === LAST) return { start: Math.max(today, exam - LAST_DAYS), end: exam }
  const planned = new Map(plans.blocks(user, outline, today).map((b) => [b.name, b]))
  let own = 0, all = 0
  for (const b of withExtras(outline)) {
    const p = planned.get(b.name), mine = b.name === name
    if (b.name === LAST || (!mine && p && p.end >= today && p.end < start)) continue // done with by then
    const left = workOf(plans, user, outline, b.name, mine ? level : p?.level, mine && isReview(name) && !p).time // a new review starts unticked
    all += left
    if (mine) own = left
  }
  const last = exam - LAST_DAYS - 1, need = (own / all) * studyDays(start, last, rest)
  if (!(need > 0)) return null
  let end = start
  for (let n = room(start, rest); n < need - 1e-9; n += room(end, rest)) end++
  return { start, end }
}

/** Blocks finished about a month ago (or last reviewed then), with the day that was. */
export function reviewsDue(plans: Plans, user: string, outline: Outline['blocks'], today: number): { name: string; finished: number }[] {
  const exam = plans.get(user, 'exam')?.[0]
  if (exam !== undefined && today >= exam - LAST_DAYS) return [] // mixed review by then
  return outline.flatMap((b) => {
    const name = b.name + REVIEW
    if (!b.topics.length || plans.get(user, 'block:' + name) || !b.topics.every((t) => plans.get(user, `done:${b.name}::${t}`))) return []
    const finished = dayOf(Math.max(...[b.name, name].flatMap((n) => plans.all(user, `done:${n}::`)).map((e) => e[0])))
    return today - finished >= REVIEW_AFTER ? [{ name, finished }] : []
  })
}

/** A block's days with their topics. Coming study days with nothing on them are included, so a topic can be dropped there. */
export function daysOf(b: Block, today: number, rest: number[]): [day: number, items: Item[]][] {
  const days = new Map<number, Item[]>()
  if (b.done < b.items.length) for (let d = Math.max(b.start, today); d <= b.end; d++) if (!rest.includes(weekday(d))) days.set(d, [])
  for (const i of b.items) days.set(i.day, [...(days.get(i.day) || []), i])
  return [...days].sort((x, y) => x[0] - y[0])
}

/** Behind: planned days before today with something left. Ahead: coming days already finished. */
function pace(items: Item[], today: number): { behind: number; ahead: number } {
  const left = new Set(items.filter((i) => !i.done).map((i) => i.day))
  const behind = [...left].filter((d) => d < today).length
  if (behind || left.has(today)) return { behind, ahead: 0 }
  const next = Math.min(...left)
  return { behind, ahead: new Set(items.filter((i) => i.day > today && i.day < next).map((i) => i.day)).size }
}

/** Gives every unfinished topic a new day, from today (or a later start) to the deadline. */
export function replan(items: Item[], start: number, end: number, rest: number[]): [key: string, value: number[]][] {
  const left = items.filter((i) => !i.done), days = spread(left.map((i) => i.pages), start, end, rest)
  return left.map((i, n) => ['move:' + i.id, [days[n], n]])
}

/** Puts the chosen topics in a row from `day` on, after `index` of the others there, and the others make room. Every day keeps its number of topics. */
export function moveTogether(b: Block, chosen: Set<string>, day: number, today: number, rest: number[], index = 0): [key: string, value: number[]][] {
  const left = b.items.filter((i) => !i.done), group = left.filter((i) => chosen.has(i.id)), others = left.filter((i) => !chosen.has(i.id))
  if (!group.length) return []
  // With days missed, the places start from today again, or something would land in the past.
  const days = left[0].day < today ? spread(left.map((i) => i.pages), today, Math.max(today, b.end), rest) : left.map((i) => i.day)
  day = Math.max(day, today)
  if (!days.includes(day)) { // a free day takes over the place of the last chosen topic
    days[left.lastIndexOf(group[group.length - 1])] = day
    days.sort((x, y) => x - y)
  }
  const before = b.items.filter((i) => i.day === day && !chosen.has(i.id)).slice(0, index).filter((i) => !i.done).length
  others.splice(Math.min(days.indexOf(day) + before, days.lastIndexOf(day)), 0, ...group) // the first one always lands on the day
  return others.map((i, n) => ['move:' + i.id, [days[n], n]])
}

/** One topic to a place in a day, after `index` of the others there, or after them all. */
export function placeAt(b: Block, id: string, day: number, index = Infinity): [key: string, value: number[]][] {
  const list = b.items.filter((i) => i.day === day && i.id !== id)
  list.splice(index, 0, b.items.find((i) => i.id === id)!)
  return list.flatMap((i, n) => (i.day === day && i.at === n ? [] : [['move:' + i.id, [day, n]]]))
}

/**
 * Shares out what is left up to the deadline, in the order it has now. Chosen topics follow each other from the day
 * of the first one; what comes after makes room, and earlier days stay as they are.
 */
export function shareOut(b: Block, chosen: Set<string>, today: number, rest: number[]): [key: string, value: number[]][] {
  const left = b.items.filter((i) => !i.done), first = left.find((i) => chosen.has(i.id))
  // Days missed, or no study day after the first chosen one: then everything is shared out.
  const all = !first || left[0].day < today || studyDays(first.day, b.end, rest) <= 1
  const from = all ? Math.max(today, b.start) : first.day, list = left.filter((i) => all || i.day >= from)
  const order = list.filter((i) => !chosen.has(i.id))
  if (first) order.splice(list.indexOf(first), 0, ...list.filter((i) => chosen.has(i.id)))
  return replan(order, from, b.end, rest)
}

export function status(b: Block, today: number): string {
  if (b.done === b.items.length) return 'Finished'
  if (today > b.end) return 'Deadline passed'
  if (b.behind) return `${b.behind} ${b.behind === 1 ? 'day' : 'days'} behind`
  if (b.ahead) return `${b.ahead} ${b.ahead === 1 ? 'day' : 'days'} ahead`
  return today < b.start ? `Starts ${sayDay(b.start)}` : 'On track'
}

/** Days left until the exam, in words. Nothing without a date, or once it has passed. */
export function countdown(exam: number[] | null, today: number): string {
  const n = exam ? exam[0] - today : -1
  return n < 0 ? '' : n === 0 ? 'Exam today. Good luck!' : `${n} ${n === 1 ? 'day' : 'days'} to the exam`
}

/**
 * New cards a day so that every topic in `block` has been seen after `days`. New cards are shared evenly
 * between ticked topics, so by then the others have used up to as many as the block's biggest topic.
 */
export function suggestPerDay(unseen: Map<string, number>, block: Set<string>, days: number): number | null {
  const most = Math.max(0, ...[...block].map((t) => unseen.get(t) || 0))
  if (!most) return null
  let total = 0
  for (const n of unseen.values()) total += Math.min(n, most)
  return Math.ceil(total / Math.max(1, days))
}
