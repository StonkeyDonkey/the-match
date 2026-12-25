import assert from 'node:assert/strict'
import { matching } from './match.ts'
import { countdown, daysOf, fromIso, HALF, LAST, moveTogether, pagesOf, placeAt, Plans, QUESTIONS, questionsAtTheEnd, questionsKey, replan, reviewsDue, shareOut, spread, status, studyDays, suggest, suggestPerDay, toIso, weekday, workOf, type Block, type PlanEv } from './plan.ts'
import { dayOf } from './schedule.ts'

const day = fromIso('2027-01-04') // a Monday
assert.equal(weekday(day), 1)
assert.equal(toIso(day), '2027-01-04')
assert.equal(dayOf(new Date('2027-01-04T10:00').getTime()), day, 'the same day numbers as the cards')

const ones = (n: number) => Array(n).fill(1)
// Even spreading, in order, never on a rest day.
assert.deepEqual(spread(ones(4), day, day + 1, []).map((d) => d - day), [0, 0, 1, 1])
assert.deepEqual(spread(ones(3), day, day + 8, []).map((d) => d - day), [0, 3, 6])
const month = spread(ones(40), day, day + 29, [5, 6])
assert.ok(month.every((d) => ![5, 6].includes(weekday(d))))
const perDay = [...month.reduce((m, d) => m.set(d, (m.get(d) || 0) + 1), new Map<number, number>()).values()]
assert.ok(Math.max(...perDay) - Math.min(...perDay) <= 1)
assert.deepEqual(spread(ones(2), day + 4, day + 4, [5]), [day + 4, day + 4], 'only rest days: they are used anyway')
assert.deepEqual(spread(ones(0), day, day + 3, []), [])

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

{ // Topics piled up in the order you want, then shared out in that order.
  const steps = (today: number, ...todo: ((b: Block) => [string, number[]][])[]) => {
    const p = make(block), now = () => p.blocks('1', outline, today)[0]
    todo.forEach((f, n) => p.add('1', f(now()).map(([k, v]) => [60 + n, k, v])))
    return now().items.map((i) => i.topic + (i.day - day)).join(' ')
  }
  const put = (t: string, to: number, index?: number) => (b: Block) => placeAt(b, 'Endocrine::' + t, day + to, index)
  const share = (names = '', today = day, rest: number[] = []) => (b: Block) => shareOut(b, new Set([...names].map((n) => 'Endocrine::' + n)), today, rest)
  assert.equal(steps(day, put('e', 0), put('c', 0)), 'a0 e0 c0 b1 d3 f5', 'dropped last, so last on that day, not in the book’s order')
  assert.equal(steps(day, put('e', 0, 0), put('c', 0, 1)), 'e0 c0 a0 b1 d3 f5', 'to a place in another day')
  assert.equal(steps(day, put('e', 0), put('c', 0), put('c', 0, 0), put('a', 0, 2)), 'c0 e0 a0 b1 d3 f5', 'up and down inside a day')
  assert.equal(steps(day, put('e', 0), put('c', 0), put('c', 0, 0), put('a', 0, 2), share()), 'c0 e1 a2 b3 d4 f5', 'and shared out in that order')
  assert.deepEqual(put('a', 0, 0)(make(block).blocks('1', outline, day)[0]), [], 'back where it was: nothing to save')
  const group = (names: string, to: number, index: number) => (b: Block) => moveTogether(b, new Set([...names].map((n) => 'Endocrine::' + n)), day + to, day, [], index)
  assert.equal(steps(day, put('b', 0), put('c', 0), put('d', 0), group('ac', 0, 2)), 'b0 d0 a0 c0 e4 f5', 'several inside a day')
  assert.equal(steps(day, put('b', 0), put('c', 0), group('ef', 0, 1)), 'a0 e0 f0 b3 c4 d5', 'several to a place in another day')
  assert.equal(steps(day, group('ab', 3, 1)), 'c0 d1 e2 a3 b4 f5', 'after the only one there: still that day')
  assert.equal(steps(day, put('e', 0), put('c', 0), share()), 'a0 e1 c2 b3 d4 f5', 'all of them')
  assert.equal(steps(day, share('')), 'a0 b1 c2 d3 e4 f5', 'already even: nothing changes')
  assert.equal(steps(day, put('d', 1), put('e', 1), share('de')), 'a0 b1 d2 e3 c4 f5', 'chosen: the others make room')
  assert.equal(steps(day, put('f', 3), share('df')), 'a0 b1 c2 d3 f4 e5', 'chosen: earlier days stay')
  assert.equal(steps(day, share('bf')), 'a0 b1 f2 c3 d4 e5', 'chosen on different days: together from the first')
  assert.equal(steps(day, put('d', 5), put('e', 5), share('de')), 'a0 b1 c2 f3 d4 e5', 'on the last day: no room after it, so all of them')
  assert.equal(steps(day + 3, share('ef', day + 3)), 'a3 b3 c4 d4 e5 f5', 'behind: from today')
  assert.equal(steps(day, share('bc', day, [weekday(day + 2)])), 'a0 b1 c1 d3 e4 f5', 'no rest days')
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
// Pages: up to the next one, shared by topics on the same page. Days get even pages, half days half as many.
assert.deepEqual(pagesOf(['x (p. 10)', 'y (p. 12)', 'z (p. 12)', 'last (p. 13)', 'no page']), [2, 0.5, 0.5, 1, 1])
assert.deepEqual(spread([3, 1, 1, 1], day, day + 1, []).map((d) => d - day), [0, 1, 1, 1])
assert.deepEqual(spread(ones(6), day, day + 3, [weekday(day + 1) + HALF, weekday(day + 2)]).map((d) => d - day), [0, 0, 0, 1, 3, 3])
assert.equal(studyDays(day, day + 6, [5, 6 + HALF]), 5.5)

// Suggested deadlines. 100 study days before the last 6 weeks, and two blocks of 30 and 10 pages, each with a review of 43%.
{
  const book = [{ name: 'Big', topics: ['a (p. 1)', 'b (p. 30)'] }, { name: 'Small', topics: ['c (p. 41)', 'd (p. 50)'] }]
  const plan = (...e: PlanEv[]) => { const p = new Plans(); p.add('1', [[1, 'exam', [day + 142]], [1, QUESTIONS, [0]], ...e]); return p }
  const days = (p: Plans, name: string, level: 1 | 2 | 3 = 2, from = day) => { const s = suggest(p, '1', book, name, level, from, day); return s && s.end - s.start + 1 }
  assert.deepEqual([days(plan(), 'Big'), days(plan(), 'Small')], [53, 18], 'by pages')
  assert.deepEqual([days(plan(), 'Small', 1), days(plan(), 'Small', 3)], [10, 25], 'light and deep')
  assert.equal(days(plan([2, 'block:Big', [day, day + 74, 2]]), 'Small', 2, day + 75), 10, 'what is planned before it no longer counts')
  assert.equal(days(plan([2, 'rest', [weekday(day)]]), 'Big'), 53, 'rest days: fewer study days, as many weeks')
  assert.equal(days(plan([2, 'exam', null]), 'Big'), null)
  assert.equal(days(plan([2, 'exam', [day + 20]]), 'Big'), null, 'already in the last weeks')
  assert.deepEqual(suggest(plan(), '1', book, LAST, 2, day, day), { start: day + 100, end: day + 142 })
  const last = plan([2, 'block:' + LAST, [day + 100, day + 142, 2]]).blocks('1', book, day)[0].items.map((i) => day + 142 - i.day)
  assert.deepEqual(last, [42, 34, 25, 17, 8], 'practice exams 8 or 9 days apart, the last 8 days before the exam')

  // A review is suggested a month after the last topic, then is a block of its own.
  const at = (d: number) => new Date(toIso(d) + 'T12:00').getTime(), read: PlanEv[] = [[at(day - 40), 'done:Small::c (p. 41)', [1]], [at(day - 28), 'done:Small::d (p. 50)', [1]]]
  const due = (...e: PlanEv[]) => reviewsDue(plan(...e), '1', book, day).map((r) => [r.name, r.finished - day])
  assert.deepEqual([due(read[0]), due(...read), due(...read, [3, 'block:Small (review)', [day, day + 3, 2]])], [[], [['Small (review)', -28]], []])
  assert.equal(due(...read, [at(day - 5), 'done:Small (review)::d (p. 50)', [1]]).length, 0, 'reviewed since')
  assert.equal(days(plan(...read), 'Small (review)'), 10, '43% of its pages, beside the 30 left and their review')
  assert.deepEqual(plan(...read, [3, 'block:Small (review)', [day, day + 3, 2]]).blocks('1', book, day).map((b) => [b.name, b.done]), [['Small (review)', 0]])
}

// Questions: shared as UWorld's are unless typed, half with the first read, 15% with the review, the rest at the end.
{
  const book = [{ name: 'Endocrine', topics: ['a (p. 1)', 'b (p. 10)'] }, { name: 'Microbiology', topics: ['c (p. 11)', 'd (p. 40)'] }]
  const p = new Plans(), near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`)
  p.add('1', [[1, 'exam', [day + 142]], [1, QUESTIONS, [1000]]])
  const by = () => p.questionsBy('1', book), all = by().get('Endocrine')!
  near(all, (1000 * 161) / 485)
  const mixed = (1000 * 24) / 485
  near(all + by().get('Microbiology')! + mixed, 1000)
  const work = (name: string, level?: 1 | 2 | 3) => workOf(p, '1', book, name, level)
  near(work('Endocrine').questions, all / 2)
  near(work('Endocrine', 3).questions, all * 0.75)
  near(work('Endocrine (review)').questions, all * 0.15)
  near(work('Endocrine').time, 10 + all / 6)
  const length = () => { const s = suggest(p, '1', book, 'Endocrine', 2, day, day)!; return s.end - s.start }, before = length()
  near(questionsAtTheEnd(p, '1', book, day + 100, day + 142), (mixed + 0.35 * (1000 - mixed)) / 37)
  p.add('1', [[2, 'done:Endocrine::a (p. 1)', [1]]])
  near(work('Endocrine').questions, all / 20) // one page of ten left
  p.add('1', [[3, 'done:Endocrine::a (p. 1)', null], [3, QUESTIONS, [0]]])
  assert.ok(length() < before, 'its questions gave it more days')
  assert.deepEqual([work('Endocrine').questions, questionsAtTheEnd(p, '1', book, day + 100, day + 142)], [0, 0], 'switched off')
  assert.equal(new Plans().questions('1'), 3579)

  // A typed number stands, the other blocks share what is left, and more of them means more days.
  const typed = (n: number) => { const q = new Plans(); q.add('1', [[1, 'exam', [day + 142]], [1, QUESTIONS, [1000]], [1, questionsKey('Endocrine'), [n]]]); return q }
  assert.equal(typed(700).questionsBy('1', book).get('Endocrine'), 700)
  near(typed(700).questionsBy('1', book).get('Microbiology')!, (300 * 300) / 324)
  assert.deepEqual([...typed(1200).questionsBy('1', book)], [['Endocrine', 1200], ['Microbiology', 0]])
  assert.ok(suggest(typed(700), '1', book, 'Endocrine', 2, day, day)!.end > suggest(typed(50), '1', book, 'Endocrine', 2, day, day)!.end)
  assert.equal(typed(700).blocks('1', book, day).length, 0, 'a number of questions is not a block')
}
console.log('plan tests passed')
