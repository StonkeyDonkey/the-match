import assert from 'node:assert/strict'
import { chosenCards } from './chosen.ts'
import { buildQueue, choices, Code, dayOf, NEW_PER_DAY, Progress, type Ev } from './schedule.ts'

const at = (s: string) => new Date(s).getTime() // local time, like the phone's own clock
const MIN = 6e4, DAY = 864e5
const cards = Array.from({ length: 50 }, (_, i) => ({ key: 'c' + i }))
const start = at('2026-12-24T10:00')

// The day changes at 4 am.
assert.equal(dayOf(at('2026-12-25T03:59')), dayOf(at('2026-12-24T12:00')))
assert.equal(dayOf(at('2026-12-25T04:01')), dayOf(at('2026-12-24T12:00')) + 1)

// A new card's buttons, as in the design.
assert.deepEqual(choices(new Progress().state('x'), start).map((c) => c.wait), ['10 min', '15 min', '2 days', '8 days'])

// 20 new cards a day; answered ones use up the day's share.
let p = new Progress()
assert.equal(buildQueue(p, cards, start).fresh, NEW_PER_DAY)
p.add([[start, 'c0', Code.got], [start + 1, 'c1', Code.forgot]])
let q = buildQueue(p, cards, start + 2)
assert.deepEqual([q.fresh, q.review, q.left, q.next?.key], [18, 1, 19, 'c2'])
// The forgotten card comes back after 10 minutes, before anything new.
assert.equal(buildQueue(p, cards, start + 11 * MIN).next?.key, 'c1')
// c0 was "Got it": back in 2 days, first thing.
assert.equal(buildQueue(p, [cards[0]], start + DAY).next, null)
assert.equal(buildQueue(p, [cards[0]], at('2026-12-26T04:30')).next?.key, 'c0')
// With nothing else left, a 10-minute card may come a little early, but not right away after a longer wait.
assert.equal(buildQueue(p, [cards[1]], start + MIN).next?.key, 'c1')

// Undo, pause, skip until tomorrow.
p.add([[start + 5, 'c1', Code.undo, start + 1]])
assert.equal(p.state('c1').card, null)
assert.equal(p.answeredOn(start), 1)
p.add([[start + 6, 'c2', Code.pause], [start + 7, 'c3', Code.skip]])
const keys = (now: number) => { const seen: string[] = []; const pp = cards.slice(2, 5); for (const c of pp) if (buildQueue(p, [c], now).next) seen.push(c.key); return seen }
assert.deepEqual(keys(start + 8), ['c4'])
assert.deepEqual(keys(start + DAY), ['c3', 'c4'])
p.add([[start + 9, 'c2', Code.resume]])
assert.deepEqual(keys(start + DAY), ['c2', 'c3', 'c4'])
p.add([[start + 10, 'c2', Code.pause], [start + 11, 'c2', Code.undo, start + 10]])
assert.equal(p.state('c2').paused, false, 'a pause can be undone')

// Ticks: the latest one wins, whatever order they arrive in.
p.add([[200, 'A::B', Code.untick], [100, 'A::B', Code.tick]])
assert.equal(p.tick('A::B')?.[2], Code.untick)
p.add([[300, 'A::B', Code.tick]])
assert.equal(p.tick('A::B')?.[2], Code.tick)

// Ticking a system takes its topics along; the latest tap wins, up or down the tree.
const u = (...n: number[]) => Uint32Array.from(n)
const tree = [{ path: 'E', name: 'E', cards: u(0, 1, 2, 3), kids: [{ path: 'E::x', name: 'x', cards: u(0, 1), kids: [] }, { path: 'E::y', name: 'y', cards: u(1, 2), kids: [] }] }]
const picked = (...e: Ev[]) => { const x = new Progress(); x.add(e); return [...chosenCards(tree, x)].sort() }
assert.deepEqual(picked(), [])
assert.deepEqual(picked([1, 'E', Code.tick]), [0, 1, 2, 3])
assert.deepEqual(picked([1, 'E', Code.tick], [2, 'E::x', Code.untick]), [1, 2, 3], 'card 1 is still in y')
assert.deepEqual(picked([1, 'E::x', Code.untick], [2, 'E', Code.tick]), [0, 1, 2, 3])
assert.deepEqual(picked([1, 'E::x', Code.tick], [2, 'E', Code.untick], [3, 'E::y', Code.tick]), [1, 2])

// Phone and laptop, both offline: any order, and sent twice, gives the same schedule.
const log: Ev[] = []
for (let k = 0; k < 300; k++) for (let j = 0; j < 12; j++) log.push([start + j * 3 * DAY + k * 1000, 'c' + k, [1, 2, 3, 3, 3, 4][(k * 7 + j * 3) % 6]])
log.push([start + 50 * DAY, 'c7', Code.undo, log.find((e) => e[1] === 'c7')![0]])
const phone = log.filter((_, i) => i % 2), laptop = log.filter((_, i) => !(i % 2))
const result = (...parts: Ev[][]) => { const x = new Progress(); parts.forEach((l) => x.add(l)); return JSON.stringify(Array.from({ length: 300 }, (_, k) => x.state('c' + k).card)) }
assert.equal(result(phone, laptop), result(log))
assert.equal(result([...laptop].reverse(), phone, laptop), result(log))
assert.equal(new Progress().add([...log, ...log]).length, log.length)

// Nothing ever waits longer than 60 days.
p = new Progress()
let now = start
for (let i = 0; i < 12; i++) { p.add([[now, 'z', Code.easy]]); const due = p.state('z').card!.due.getTime(); assert.ok(due - now <= 60 * DAY + 1); now = due }

// A year of heavy use stays quick.
const year: Ev[] = Array.from({ length: 100_000 }, (_, i) => [start + i * 3e5, 'y' + (i * 7919) % 15000, 1 + (i % 4)])
const t0 = performance.now(), big = new Progress(); big.add(year)
buildQueue(big, Array.from({ length: 35_000 }, (_, i) => ({ key: 'y' + i })), start + 366 * DAY)
const first = performance.now() - t0, t1 = performance.now()
big.add([[start + 366 * DAY, 'y1', 3]]); buildQueue(big, Array.from({ length: 35_000 }, (_, i) => ({ key: 'y' + i })), start + 366 * DAY + 1)
console.log(`100,000 answers: first look ${Math.round(first)} ms, after each answer ${Math.round(performance.now() - t1)} ms`)
console.log('schedule tests passed')
