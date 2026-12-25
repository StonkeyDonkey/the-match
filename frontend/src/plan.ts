// Study plans. Each is a set of small settings (a block's dates, a topic done, a topic moved); the newest
// value of each wins, so a phone and a laptop that were both offline can simply join theirs.
// Days are whole numbers, as in dayOf().
export type PlanEv = [t: number, key: string, value: PlanValue | null]
/** Numbers for plans and card totals, words for the board (see hub.ts). */
export type PlanValue = number[] | string[]
export type Outline = { people: { id: string; name: string }[]; blocks: { name: string; topics: string[] }[] }
/** `at` is its place in the block's order: the book's, until topics are moved together or shared out again. */
export type Item = { id: string; topic: string; block: string; day: number; at: number; done: boolean }
export type Block = { name: string; start: number; end: number; items: Item[]; done: number; behind: number; ahead: number }

export const toIso = (day: number) => new Date(day * 864e5).toISOString().slice(0, 10)
export const fromIso = (s: string) => Math.round(Date.parse(s) / 864e5)
/** 0 is Sunday. */
export const weekday = (day: number) => new Date(day * 864e5).getUTCDay()
export const sayDay = (day: number, how: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) => new Date(day * 864e5).toLocaleDateString(undefined, { ...how, timeZone: 'UTC' })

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
  rest(user: string): number[] { return this.get(user, 'rest') || [] }

  blocks(user: string, outline: Outline['blocks'], today: number): Block[] {
    const out: Block[] = []
    for (const { name, topics } of outline) {
      const dates = this.get(user, 'block:' + name)
      if (!dates) continue
      const [start, end] = dates, days = spread(topics.length, start, end, this.rest(user))
      const items = topics.map((topic, i) => {
        const id = name + '::' + topic, moved = this.get(user, 'move:' + id)
        return { id, topic, block: name, day: moved?.[0] ?? days[i], at: moved?.[1] ?? i, done: !!this.get(user, 'done:' + id) }
      }).sort((a, b) => a.day - b.day || a.at - b.at)
      out.push({ name, start, end, items, done: items.filter((i) => i.done).length, ...pace(items, today) })
    }
    return out.sort((a, b) => a.start - b.start || a.end - b.end)
  }
}

/** A day for each of n topics, in order and as evenly as possible, leaving out rest days. */
export function spread(n: number, start: number, end: number, rest: number[]): number[] {
  let days = Array.from({ length: Math.max(1, end - start + 1) }, (_, i) => start + i)
  const work = days.filter((d) => !rest.includes(weekday(d)))
  if (work.length) days = work
  return Array.from({ length: n }, (_, i) => days[Math.floor((i * days.length) / n)])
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
  const left = items.filter((i) => !i.done), days = spread(left.length, start, end, rest)
  return left.map((i, n) => ['move:' + i.id, [days[n], n]])
}

/** Puts the chosen topics in a row from `day` on, and the others make room. Every day keeps its number of topics. */
export function moveTogether(b: Block, chosen: Set<string>, day: number, today: number, rest: number[]): [key: string, value: number[]][] {
  const left = b.items.filter((i) => !i.done), group = left.filter((i) => chosen.has(i.id)), others = left.filter((i) => !chosen.has(i.id))
  if (!group.length) return []
  // With days missed, the places start from today again, or something would land in the past.
  const days = left[0].day < today ? spread(left.length, today, Math.max(today, b.end), rest) : left.map((i) => i.day)
  day = Math.max(day, today)
  if (!days.includes(day)) { // a free day takes over the place of the last chosen topic
    days[left.lastIndexOf(group[group.length - 1])] = day
    days.sort((x, y) => x - y)
  }
  others.splice(days.indexOf(day), 0, ...group)
  return others.map((i, n) => ['move:' + i.id, [days[n], n]])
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
