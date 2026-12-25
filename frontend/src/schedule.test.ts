import assert from 'node:assert/strict'
import { chosenCards, tickedParts } from './chosen.ts'
import { awayFor, buildQueue, choices, Code, waitKey, dayOf, daysToStart, editToday, keepsMissing, MIX_KEY, NEW_KEY, NEW_PER_DAY, Progress, type Ev } from './schedule.ts'

const at = (s: string) => new Date(s).getTime() // local time, like the phone's own clock
const MIN = 6e4, DAY = 864e5
const cards = Array.from({ length: 50 }, (_, i) => ({ key: 'c' + i }))
const start = at('2026-12-24T10:00')

// The day changes at 4 am.
assert.equal(dayOf(at('2026-12-25T03:59')), dayOf(at('2026-12-24T12:00')))
assert.equal(dayOf(at('2026-12-25T04:01')), dayOf(at('2026-12-24T12:00')) + 1)

// A new card's buttons, as in the design.
assert.deepEqual(choices(new Progress(), 'x', start).map((c) => c.wait), ['10 min', '15 min', '2 days', '8 days'])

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

// Your own number of new cards a day: the latest choice counts, and 0 means none.
let n = new Progress()
n.add([[start + 2, NEW_KEY, Code.newPerDay, 35], [start, NEW_KEY, Code.newPerDay, 5], [start + 3, 'c0', Code.got]])
assert.deepEqual([n.newPerDay, buildQueue(n, cards, start + 4).fresh, n.answeredOn(start)], [35, 34, 1])
n.add([[start + 5, NEW_KEY, Code.newPerDay, 0]])
assert.deepEqual([buildQueue(n, cards, start + 6).fresh, buildQueue(n, cards, at('2026-12-26T09:00')).next?.key], [0, 'c0'], 'cards already seen still come')
assert.deepEqual([daysToStart(40, 20, 0), daysToStart(41, 20, 0), daysToStart(20, 20, 0), daysToStart(20, 20, 5), daysToStart(5, 0, 0), daysToStart(0, 0, 0), daysToStart(40, 20, 30)], [1, 2, 0, 1, null, 0, 2])

// New cards are shared between topics, all day long, and a short topic gives its share away.
const mixed = [...Array.from({ length: 30 }, (_, i) => ({ key: 'a' + i, part: 'A' })), ...Array.from({ length: 30 }, (_, i) => ({ key: 'b' + i, part: 'B' })), { key: 'z0', part: 'Z' }]
n = new Progress()
const order: string[] = []
for (let t = start; ; t++) {
  const q = buildQueue(n, mixed, t)
  if (!q.next || q.fresh === 0) break
  if (order.length) assert.equal(order.at(-1), q.next.key, 'the card made ready is the one that comes')
  order.pop(); order.push(q.next.key)
  n.add([[t, q.next.key, Code.easy]])
  if (q.then) order[0] = q.then.key
}
const begun = (l: string) => mixed.filter((c) => c.part === l && n.state(c.key).card).length
assert.deepEqual([begun('A'), begun('B'), begun('Z')], [10, 9, 1])

// With more topics than new cards a day, the ones that have waited longest go next, and each topic stays in order.
const many = Array.from({ length: 50 }, (_, i) => ({ key: `t${i % 25}-${Math.floor(i / 25)}`, part: 't' + i % 25 })).sort((a, b) => Number(a.part.slice(1)) - Number(b.part.slice(1)))
const newOnes = (x: Progress, from: { key: string; part?: string }[], t: number) => { const out: string[] = []; for (let q; (q = buildQueue(x, from, t)).fresh; t++) { if (!x.state(q.next!.key).card) out.push(q.next!.key); x.add([[t, q.next!.key, Code.easy]]) } return out }
n = new Progress()
assert.deepEqual(newOnes(n, many, start), Array.from({ length: 20 }, (_, i) => `t${i}-0`))
assert.deepEqual(newOnes(n, many, start + DAY), [20, 21, 22, 23, 24].map((i) => `t${i}-0`).concat(Array.from({ length: 15 }, (_, i) => `t${i}-1`)))
// Mixing is on until someone turns it off: then one topic is finished before the next. The latest choice counts.
const three = ['a', 'b'].flatMap((l) => [0, 1, 2].map((i) => ({ key: l + i, part: l })))
const comes = (...e: Ev[]) => { const x = new Progress(); x.add(e); return newOnes(x, three, start).join(' ') }
const mixing = (t: number, on: boolean): Ev => [t, MIX_KEY, on ? Code.tick : Code.untick]
assert.equal(comes(), 'a0 b0 a1 b1 a2 b2')
assert.equal(comes(mixing(1, false)), 'a0 a1 a2 b0 b1 b2')
assert.equal(comes(mixing(1, false), [2, 'a0', Code.easy], [3, 'b0', Code.easy]), 'a1 a2 b1 b2')
assert.equal(comes(mixing(2, true), mixing(1, false)), 'a0 b0 a1 b1 a2 b2')
const howMany = (...e: Ev[]) => { const x = new Progress(); x.add(e); return buildQueue(x, three, start).fresh }
assert.deepEqual([howMany(), howMany(mixing(1, false)), howMany(mixing(1, false), [2, NEW_KEY, Code.newPerDay, 4])], [6, 6, 4], 'each card counts once')

// Seen-before cards are mixed: not in the order they were answered, another order another day, the same one on every device.
const seenBefore = [...cards.slice(0, 40), { key: 'late1' }, { key: 'late2' }]
const before: Ev[] = [...cards.slice(0, 40).map((c, i): Ev => [start + i * MIN, c.key, Code.got]), [start - DAY, 'late1', Code.got], [start - DAY + 1, 'late2', Code.got], [start, NEW_KEY, Code.newPerDay, 0]]
const play = (from: { key: string }[], t: number) => {
  const x = new Progress(), out: string[] = []
  x.add(before)
  for (let ready: string | undefined, q; (q = buildQueue(x, from, t)).next; t++) {
    if (out.length) assert.equal(q.next.key, ready, 'the card made ready is the one that comes')
    out.push(q.next.key); ready = q.then?.key
    x.add([[t, q.next.key, Code.easy]])
  }
  return out
}
const day2 = play(seenBefore, start + 2 * DAY), day3 = play(seenBefore, start + 3 * DAY), answeredIn = cards.slice(0, 40).map((c) => c.key)
assert.deepEqual([...day2.slice(0, 2)].sort(), ['late1', 'late2'], 'the longest-waiting day comes first')
assert.deepEqual([...day2.slice(2)].sort(), [...answeredIn].sort(), 'every card comes once')
assert.notDeepEqual(day2.slice(2), answeredIn)
assert.notDeepEqual(day2.slice(2), day3.slice(2))
assert.deepEqual(play([...seenBefore].reverse(), start + 2 * DAY), day2)
const besides = day2.filter((k, i) => i && Math.abs(Number(k.slice(1)) - Number(day2[i - 1].slice(1))) === 1).length
assert.ok(besides < 10, `neighbours are pulled apart (${besides} of 39 still together)`)
n = new Progress()
n.add(before)
assert.deepEqual(buildQueue(n, seenBefore, start + 2 * DAY).due.map((c) => c.key), ['late1', 'late2', ...answeredIn], 'Edit still lists the longest waiting first')

// Your own waits: the buttons say them, later waits grow from them, and nothing goes past the longest.
const words = (x: Progress, key: string, t: number) => choices(x, key, t).map((c) => c.wait)
const wait = (t: number, k: 'forgot' | 'hard' | 'got' | 'easy' | 'longest', v: number): Ev => [t, waitKey(k), Code.wait, v]
n = new Progress()
n.add([[start, 'old', Code.easy], wait(start + 1, 'easy', 7), wait(start + 2, 'forgot', 5), wait(start + 3, 'hard', 20)])
assert.deepEqual(words(n, 'x', start + 4), ['5 min', '20 min', '2 days', '7 days'])
assert.equal(dayOf(n.state('old').card!.due.getTime()) - dayOf(start), 8, 'a card answered before the change keeps its day')
assert.deepEqual(words(n, 'x', start - 1), ['10 min', '15 min', '2 days', '8 days'])
n.add([[start + 5, 'new', Code.easy]])
assert.equal(dayOf(n.state('new').card!.due.getTime()) - dayOf(start), 7)
n.add([wait(start + 6, 'got', 12)])
assert.deepEqual(words(n, 'x', start + 7).slice(2), ['12 days', '13 days'], 'easy always waits longer than got it')
n.add([wait(start + 8, 'longest', 7)])
assert.deepEqual(words(n, 'x', start + 9).slice(2), ['7 days', '7 days'])
assert.ok(words(n, 'old', start + 8 * DAY).slice(1).every((w) => parseInt(w) <= 7))
n.add((['forgot', 'hard', 'got', 'easy', 'longest'] as const).map((k) => wait(start + 10, k, 0)))
assert.deepEqual([words(n, 'x', start + 11), n.timingAt(start + 11).own], [['10 min', '15 min', '2 days', '8 days'], false], 'back to recommended')
// The other device gets the same days, whatever order things arrive in.
const some: Ev[] = [wait(start, 'easy', 5), [start + 1, 'k', Code.easy], wait(start + 2, 'easy', 9), [start + 6 * DAY, 'k', Code.got]]
const dueOf = (...lists: Ev[][]) => { const x = new Progress(); for (const l of lists) { x.add(l); x.state('k') } return x.state('k').card!.due.getTime() }
assert.equal(dueOf(some), dueOf([some[3]], [some[1]], [some[2]], [some[0]]))

// Cards you keep missing: 3 misses, until 3 right answers in a row. Undone misses don't count.
const missed = (...codes: number[]) => { const x = new Progress(); x.add(codes.map((c, i) => [start + i * DAY, 'm', c] as Ev)); return keepsMissing(x.state('m')) }
assert.deepEqual([missed(1, 1), missed(1, 1, 1), missed(1, 3, 1, 3, 1, 3, 3), missed(1, 1, 1, 3, 2, 3), missed(1, 1, 1, 3, 3, 3, 1), missed(3, 3, 3, 3)], [false, true, true, false, true, false])
n = new Progress()
n.add([[1e12, 'm', 1], [1e12 + 1, 'm', 1], [1e12 + 2, 'm', 1], [1e12 + 3, 'm', Code.undo, 1e12 + 2]])
assert.equal(keepsMissing(n.state('m')), false)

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

// Editing today: postpone some of it, change your mind, and tomorrow is a normal day again.
n = new Progress()
n.add(cards.slice(0, 10).map((c, i) => [start - 3 * DAY + i, c.key, Code.got] as Ev))
let clock = start
const pick = (fresh: number, away: Record<string, number>, now = clock) => { n.add(editToday(n, cards, now, fresh, new Map(Object.entries(away))).map(([k, c]) => [++clock, k, c] as Ev)); return left(clock) }
const edit = (fresh: number, review: number) => pick(fresh, Object.fromEntries(buildQueue(n, cards, clock, true).due.slice(review).map((c) => [c.key, 1])))
const left = (now: number, full = false) => { const q = buildQueue(n, cards, now, full); return [q.fresh, q.review] }
assert.deepEqual(left(start), [20, 10])
assert.deepEqual(edit(20, 4), [20, 4], 'only the seen-before ones')
assert.deepEqual(buildQueue(n, cards, clock).due.map((c) => c.key), ['c0', 'c1', 'c2', 'c3'])
assert.deepEqual(left(clock, true), [20, 10], 'the day before it was edited')
assert.deepEqual(edit(5, 7), [5, 7], 'some brought back')
n.add([[++clock, 'c10', Code.easy]])
assert.deepEqual(left(clock), [4, 7], 'a new card answered uses up the smaller number')
assert.equal(editToday(n, cards, clock, 4, new Map([['c7', 1], ['c8', 1], ['c9', 1]])).length, 0, 'nothing changed, nothing recorded')
assert.deepEqual(edit(0, 0), [0, 0])
assert.deepEqual(left(start + DAY), [20, 10], 'all back tomorrow')
assert.deepEqual(edit(19, 10), [19, 10], 'or everything back today')
edit(3, 10)
n.add([[++clock, NEW_KEY, Code.newPerDay, 30]])
assert.deepEqual(left(clock), [29, 10], 'a daily number chosen later wins')
// Chosen cards, for as long as you like; put off again, or brought back early.
const due = (now: number) => buildQueue(n, cards, now).due.map((c) => c.key)
pick(29, { c0: 1, c4: 3, c5: 7 })
assert.deepEqual(due(clock), ['c1', 'c2', 'c3', 'c6', 'c7', 'c8', 'c9'])
const day = (d: number) => ['c0', 'c4', 'c5'].filter((k) => due(start + d * DAY).includes(k))
assert.deepEqual([day(1), day(2), day(3), day(6), day(7)], [['c0'], ['c0'], ['c0', 'c4'], ['c0', 'c4'], ['c0', 'c4', 'c5']])
assert.deepEqual([awayFor(n, 'c5', clock), awayFor(n, 'c5', start + 2 * DAY), awayFor(n, 'c5', start + 9 * DAY)], [7, 5, 0])
pick(29, { c4: 14, c5: 1 })
assert.deepEqual([day(0), day(1), day(13), day(14)], [['c0'], ['c0', 'c5'], ['c0', 'c5'], ['c0', 'c4', 'c5']])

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
// Each card also knows the smallest ticked topic it's in.
const parts = (...e: Ev[]) => { const x = new Progress(); x.add(e); return [...tickedParts(tree, x)].sort((a, b) => a[0] - b[0]) }
assert.deepEqual(parts([1, 'E', Code.tick]), [[0, 'E::x'], [1, 'E::x'], [2, 'E::y'], [3, 'E']])
assert.deepEqual(parts([1, 'E', Code.tick], [2, 'E::x', Code.untick]), [[1, 'E::y'], [2, 'E::y'], [3, 'E']], 'never one that is not ticked')

// Phone and laptop, both offline: any order, and sent twice, gives the same schedule.
const log: Ev[] = []
for (let k = 0; k < 300; k++) for (let j = 0; j < 12; j++) log.push([start + j * 3 * DAY + k * 1000, 'c' + k, [1, 2, 3, 3, 3, 4][(k * 7 + j * 3) % 6]])
log.push([start + 50 * DAY, 'c7', Code.undo, log.find((e) => e[1] === 'c7')![0]])
const phone = log.filter((_, i) => i % 2), laptop = log.filter((_, i) => !(i % 2))
const result = (...parts: Ev[][]) => { const x = new Progress(); parts.forEach((l) => x.add(l)); return JSON.stringify(Array.from({ length: 300 }, (_, k) => x.state('c' + k).card)) }
assert.equal(result(phone, laptop), result(log))
assert.equal(result([...laptop].reverse(), phone, laptop), result(log))
assert.equal(new Progress().add([...log, ...log]).length, log.length)

// The timing against FSRS-6 written out by hand from its official version (py-fsrs), over random answers at all hours.
// Days are counted as Anki counts them: they change at 4 am here, not when they do in London.
const W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542]
const hardness = (d: number) => Math.min(10, Math.max(1, d)), firstHardness = (g: number) => W[4] - Math.exp((g - 1) * W[5]) + 1
function official(s: number, d: number, g: number, days: number): [number, number] {
  if (!s) return [W[g - 1], hardness(firstHardness(g))]
  const recall = (1 + ((0.9 ** (-1 / W[20]) - 1) * days) / s) ** -W[20], sameDay = Math.exp(W[17] * (g - 3 + W[18])) * s ** -W[19]
  const next = !days ? s * (g > 1 ? Math.max(1, sameDay) : sameDay)
    : g === 1 ? Math.min(W[11] * d ** -W[12] * ((s + 1) ** W[13] - 1) * Math.exp((1 - recall) * W[14]), s / Math.exp(W[17] * W[18]))
    : s * (1 + Math.exp(W[8]) * (11 - d) * s ** -W[9] * (Math.exp((1 - recall) * W[10]) - 1) * (g === 2 ? W[15] : 1) * (g === 4 ? W[16] : 1))
  return [next, hardness(W[7] * firstHardness(4) + (1 - W[7]) * (d - (W[6] * (g - 3) * (10 - d)) / 9))]
}
let dice = 7
const roll = (n: number) => (dice = (dice * 48271) % 2147483647) % n
for (let k = 0; k < 400; k++) {
  const x = new Progress()
  let t = start + roll(DAY), before = 0, s = 0, d = 0
  for (let i = 0; i < 12; i++) {
    const g = 1 + roll(4)
    x.add([[t, 'f', g]]);
    [s, d] = official(s, d, g, dayOf(t) - (before || dayOf(t)))
    const card = x.state('f').card!
    assert.ok(Math.abs(card.stability / s - 1) < 1e-4 && Math.abs(card.difficulty - d) < 1e-4, `answer ${i} of card ${k}: ${card.stability} is not ${s}`)
    before = dayOf(t)
    t += roll(3) ? 1 + roll(20 * DAY) : 10 * MIN
  }
}
const twice = (a: string, b: string) => { const x = new Progress(); x.add([[at(a), 'n', Code.forgot], [at(b), 'n', Code.got]]); return x.state('n').card!.stability }
for (const h of ['01:55 02:05', '03:45 03:55', '23:55 00:05', '18:55 19:05']) { const [a, b] = h.split(' '); assert.equal(twice(`2026-12-26T${a}`, `2026-12-${b < a ? 27 : 26}T${b}`), twice('2026-12-26T12:00', '2026-12-26T12:10'), `one sitting at ${h}`) }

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
