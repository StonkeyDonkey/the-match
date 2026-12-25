import assert from 'node:assert/strict'
import { matching } from './match.ts'
import { countdown, daysOf, fromIso, moveTogether, Plans, replan, spread, status, suggestPerDay, toIso, weekday, type PlanEv } from './plan.ts'
import { dayOf } from './schedule.ts'

const day = fromIso('2027-01-04') // a Monday
assert.equal(weekday(day), 1)
assert.equal(toIso(day), '2027-01-04')
assert.equal(dayOf(new Date('2027-01-04T10:00').getTime()), day, 'the same day numbers as the cards')

// Even spreading, in order, never on a rest day.
assert.deepEqual(spread(4, day, day + 1, []).map((d) => d - day), [0, 0, 1, 1])
assert.deepEqual(spread(3, day, day + 8, []).map((d) => d - day), [0, 3, 6])
const month = spread(40, day, day + 29, [5, 6])
assert.ok(month.every((d) => ![5, 6].includes(weekday(d))))
const perDay = [...month.reduce((m, d) => m.set(d, (m.get(d) || 0) + 1), new Map<number, number>()).values()]
assert.ok(Math.max(...perDay) - Math.min(...perDay) <= 1)
assert.deepEqual(spread(2, day + 4, day + 4, [5]), [day + 4, day + 4], 'only rest days: they are used anyway')
assert.deepEqual(spread(0, day, day + 3, []), [])

const outline = [{ name: 'Endocrine', topics: ['a', 'b', 'c', 'd', 'e', 'f'] }, { name: 'Renal', topics: ['x'] }]
const make = (...e: PlanEv[]) => { const p = new Plans(); p.add('1', e); return p }
const block: PlanEv = [1, 'block:Endocrine', [day, day + 5]] // one topic a day
const done = (...t: string[]): PlanEv[] => t.map((x, i) => [10 + i, 'done:Endocrine::' + x, [1]])
const say = (today: number, ...e: PlanEv[]) => status(make(block, ...e).blocks('1', outline, today)[0], today)
assert.equal(say(day - 1), 'Starts January 4')
assert.equal(say(day), 'On track')
assert.equal(say(day + 2), '2 days behind')
assert.equal(say(day + 2, ...done('a')), '1 day behind')
assert.equal(say(day + 2, ...done('a', 'b')), 'On track', 'today still to do')
assert.equal(say(day + 2, ...done('a', 'b', 'c', 'd', 'e')), '2 days ahead')
assert.equal(say(day + 6, ...done('a')), 'Deadline passed')
assert.equal(say(day + 6, ...done('a', 'b', 'c', 'd', 'e', 'f')), 'Finished')

// Behind, then spread again: done ones stay, the rest starts today.
let p = make(block, ...done('a'))
let b = p.blocks('1', outline, day + 3)[0]
p.add('1', replan(b.items, day + 3, day + 5, []).map(([k, v]) => [50, k, v]))
b = p.blocks('1', outline, day + 3)[0]
assert.deepEqual(b.items.map((i) => [i.topic, i.day - day]), [['a', 0], ['b', 3], ['c', 3], ['d', 4], ['e', 4], ['f', 5]])
assert.equal(status(b, day + 3), 'On track')

// The days of a block: free ones to drop on, but no rest days and none that have passed.
const shape = (today: number, rest: number[], ...e: PlanEv[]) => daysOf(make(block, ...e).blocks('1', outline, today)[0], today, rest).map(([d, items]) => [d - day, items.map((i) => i.topic).join('')])
const moved: PlanEv[] = [[20, 'move:Endocrine::b', [day]], [21, 'move:Endocrine::d', [day + 8]]]
assert.deepEqual(shape(day, [], ...moved), [[0, 'ab'], [1, ''], [2, 'c'], [3, ''], [4, 'e'], [5, 'f'], [8, 'd']])
assert.deepEqual(shape(day + 2, [weekday(day + 3)], ...moved), [[0, 'ab'], [2, 'c'], [4, 'e'], [5, 'f'], [8, 'd']])
assert.deepEqual(shape(day, [], ...moved, ...done('a', 'b', 'c', 'd', 'e', 'f')).length, 5, 'finished: nothing left to drop')

// Several topics moved together: in a row from the chosen day, the others make room, no day gets fuller.
const together = (names: string, to: number, today = day, rest: number[] = [], ...e: PlanEv[]) => {
  const p = make(block, ...e), of = () => p.blocks('1', outline, today)[0]
  p.add('1', moveTogether(of(), new Set([...names].map((n) => 'Endocrine::' + n)), day + to, today, rest).map(([k, v]) => [60, k, v]))
  return of().items.map((i) => i.topic + (i.day - day)).join(' ')
}
assert.equal(together('df', 0), 'd0 f1 a2 b3 c4 e5', 'up')
assert.equal(together('ab', 3), 'c0 d1 e2 a3 b4 f5', 'down')
assert.equal(together('ab', 5), 'c0 d1 e2 f3 a4 b5', 'to the end: the last one lands on it')
assert.equal(together('a', 3, day, [], [20, 'move:Endocrine::d', [day + 2]]), 'b1 c2 d2 a3 e4 f5', 'to a free day: it lands there')
assert.equal(together('ef', 2, day + 2, [], ...done('a')), 'a0 e2 f2 b3 c4 d5', 'behind: what is left starts today, done ones stay')
assert.equal(together('ef', 0, day + 2, [], ...done('a')), 'a0 e2 f2 b3 c4 d5', 'never into the past')
assert.equal(together('', 3), 'a0 b1 c2 d3 e4 f5')
{ // The order holds when days are squeezed together and stretched again.
  const p = make(block), now = () => p.blocks('1', outline, day)[0]
  p.add('1', moveTogether(now(), new Set(['Endocrine::d', 'Endocrine::f']), day, day, []).map(([k, v]) => [60, k, v]))
  for (const [t, end] of [[61, day], [62, day + 5]]) p.add('1', replan(now().items, day, end, []).map(([k, v]) => [t, k, v]))
  assert.equal(now().items.map((i) => i.topic).join(''), 'dfabce')
}

// Phone and laptop, any order and twice: the newest value wins. People stay apart. Removing works.
const one: PlanEv[] = [block, [5, 'rest', [5]], [7, 'done:Endocrine::a', [1]]], two: PlanEv[] = [[6, 'rest', [6]], [8, 'done:Endocrine::a', null]]
const see = (...parts: PlanEv[][]) => { const x = new Plans(); parts.forEach((l) => x.add('1', l)); return JSON.stringify([x.rest('1'), x.blocks('1', outline, day)]) }
assert.equal(see(one, two), see(two, one, two))
assert.deepEqual(make(...one, ...two).rest('1'), [6])
assert.deepEqual(make(...one).blocks('2', outline, day), [])
assert.deepEqual(make(block, [9, 'block:Endocrine', null]).blocks('1', outline, day), [])

// Cards that belong to a block.
const t = (name: string, ...kids: any[]) => ({ path: name, name, cards: new Uint32Array(), kids })
const names = (deck: string, topics: any[], block: string) => matching(deck, topics, block).map((m) => m.topic.name)
const anking = [t('Cardiovascular', t('Pathology')), t('Endocrine'), t('Pathology'), t('Neurology and Special Senses')]
assert.deepEqual([names('AnKing', anking, 'Endocrine'), names('AnKing', anking, 'Pathology'), names('AnKing', anking, 'Renal')], [['Endocrine'], ['Pathology'], []])
assert.deepEqual(names('Pharmacology', [t('Autonomic Drugs'), t('Miscellaneous')], 'Pharmacology'), ['Autonomic Drugs', 'Miscellaneous'], 'the whole deck is the block')
assert.deepEqual(names('Mine', [t('First half', t('Cardio 1'), t('GI'))], 'Cardiovascular'), ['Cardio 1'])

// The suggested number, checked by playing the days out with even sharing.
const unseen = new Map([['A', 100], ['B', 30], ['C', 400]])
const n = suggestPerDay(unseen, new Set(['A', 'B']), 20)!
const plays = (perDay: number) => { const left = new Map(unseen); for (let i = 0; i < 20 * perDay; i++) { const open = [...left].filter(([, v]) => v > 0).sort((x, y) => (unseen.get(x[0])! - x[1]) - (unseen.get(y[0])! - y[1])); if (open[0]) left.set(open[0][0], open[0][1] - 1) } return left.get('A')! + left.get('B')! }
assert.deepEqual([n, plays(n), plays(n - 1) > 0], [12, 0, true])
assert.equal(suggestPerDay(unseen, new Set(['Z']), 20), null)
assert.deepEqual([countdown(null, 5), countdown([4], 5), countdown([5], 5), countdown([6], 5), countdown([370], 5)], ['', '', 'Exam today. Good luck!', '1 day to the exam', '365 days to the exam'])
console.log('plan tests passed')
