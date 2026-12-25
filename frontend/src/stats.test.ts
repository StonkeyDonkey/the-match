import assert from 'node:assert/strict'
import { Code, Progress, type Ev } from './schedule.ts'
import { coming, countFeels, feel, statistics, tough } from './stats.ts'

const start = new Date('2026-12-24T10:00').getTime(), MIN = 6e4, DAY = 864e5
/** One letter per study day, or several for one day: 'G FFG E' */
const card = (key: string, days: string, from = start): Ev[] => days.split(' ').flatMap((d, i) => [...d].map((x, j): Ev => [from + i * DAY + j * 11 * MIN, key, '.FHGE'.indexOf(x)])).filter((e) => e[2] > 0)
const of = (days: string) => { const p = new Progress(); p.add(card('c', days)); return feel(p.state('c')) }

assert.equal(of('E'), 'early', 'one Easy is not enough')
assert.equal(of('FFFG'), 'early', 'all on one day')
assert.equal(of('E E'), 'easy')
assert.equal(of('G E'), 'middle')
assert.equal(of('G G G'), 'easy', 'right three days in a row')
assert.equal(of('E E H'), 'middle', 'a Hard ends it')
assert.equal(of('E E F G E'), 'middle')
assert.equal(of('F G G G'), 'easy')
assert.equal(of('F H'), 'hard')
assert.equal(of('F G H'), 'hard')
assert.equal(of('FFG G'), 'middle', 'repeats within minutes are one bad day')
assert.equal(of('F H G G'), 'middle')
assert.equal(of('FFF E E'), 'hard', 'still on the "keep missing" list')

// Undone answers don't count.
let p = new Progress()
p.add([...card('c', 'E E'), [start + 2 * DAY, 'c', Code.undo, start + DAY]])
assert.equal(feel(p.state('c')), 'early')

// Nothing answered yet.
assert.deepEqual(statistics(new Progress(), start), { started: 0, known: 0, feels: { hard: 0, early: 0, middle: 0, easy: 0 }, asked: 0, right: 0, weeks: [[0, 0, 0, 0], [0, 0, 0, 0]], days: Array(14).fill(0) })

p = new Progress()
p.add([...card('a', 'E . . . . . . . E'), ...card('b', 'FFG H'), ...card('c', 'G'), [start, 'paused', Code.pause]])
const now = start + 8 * DAY, s = statistics(p, now + MIN)
assert.equal(s.started, 3)
assert.deepEqual(s.feels, { hard: 1, early: 1, middle: 0, easy: 1 })
assert.deepEqual([s.right, s.asked], [2, 2], 'a first look is not a test of memory, and Hard is remembered')
assert.deepEqual(s.weeks, [[0, 0, 0, 1], [1, 1, 1, 1]], 'Forgot, Hard, Got it, Easy: this week, then the one before')
assert.deepEqual(s.days, [0, 0, 0, 0, 0, 5, 1, 0, 0, 0, 0, 0, 0, 1])
assert.ok(s.known > 1 && s.known < 3)
// Forgotten later: asked, not right. Older than 30 days: not counted.
p.add(card('c', 'F', now))
assert.deepEqual([statistics(p, now + MIN).right, statistics(p, now + MIN).asked], [2, 3])
assert.equal(statistics(p, now + 60 * DAY).asked, 0)

const keys = (...k: string[]) => k.map((key) => ({ key }))
assert.deepEqual(countFeels(p, keys('a', 'b')), { hard: 1, early: 0, middle: 0, easy: 1 })

// The next two weeks: from tomorrow, once per card, following postponed days, without paused ones.
p = new Progress()
p.add([...card('a', 'G'), ...card('b', 'E'), ...card('c', 'G'), ...card('d', 'G'), [start + MIN, 'c', Code.pause], [start + MIN, `until:${Math.floor(start / DAY) + 4}:d`, Code.skip]])
assert.deepEqual(coming(p, keys('a', 'a', 'b', 'c', 'd', 'new'), start + MIN), [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0])

// Topics with the most hard cards.
p = new Progress()
p.add([...card('a', 'F F'), ...card('b', 'H F'), ...card('c', 'F F'), ...card('d', 'E E')])
assert.deepEqual(tough(new Map([['Renal', new Set(['c', 'd', 'x'])], ['Endocrine', new Set(['a', 'b'])], ['Cardio', new Set(['d'])]]), p), [{ name: 'Endocrine', hard: 2, started: 2 }, { name: 'Renal', hard: 1, started: 2 }])
console.log('statistics tests passed')
