import assert from 'node:assert/strict'
import { board, news, newId, nudges, week } from './hub.ts'
import { Plans } from './plan.ts'

const p = new Plans(), all = ['1', '2', '3']
p.add('1', [[10, 'post:aaaaaa', ['First']], [50, 'like:2-bbbbbb', ['👏']], [60, 'nudge:2:n11111', ['Go']], [61, 'say:2-bbbbbb:c22222', ['Second']]])
p.add('2', [[20, 'post:bbbbbb', ['', 'photo']], [30, 'say:1-aaaaaa:c11111', ['Nice']], [31, 'say:9-zzzzzz:c11111', ['lost']]])
p.add('3', [[40, 'say:2-bbbbbb:c33333', ['Earlier']], [45, 'nudge:1:n22222', ['Hey']], [46, 'like:1-aaaaaa', ['❤️']]])
const b = board(p, all)
assert.deepEqual(b.map((x) => [x.ref, x.text, x.photo]), [['2-bbbbbb', '', 'photo'], ['1-aaaaaa', 'First', '']])
assert.deepEqual(b[0].comments.map((c) => c.text), ['Earlier', 'Second'], 'oldest comment first')
assert.deepEqual([b[0].likes, b[1].likes], [[{ user: '1', emoji: '👏' }], [{ user: '3', emoji: '❤️' }]])
assert.deepEqual(nudges(p, all, '1', 0).map((n) => [n.user, n.text]), [['3', 'Hey']])
assert.deepEqual(nudges(p, all, '1', 45), [])
assert.deepEqual(news(p, all, '1', 0).map((e) => e[0]).sort(), [20, 30, 40, 45], 'not my own, not reactions, not comments on nothing')
assert.deepEqual(news(p, all, '2', 45).map((e) => e[0]).sort(), [60, 61])
p.add('2', [[70, 'post:bbbbbb', null]])
p.add('1', [[71, 'like:1-aaaaaa', ['🎉']], [72, 'like:1-aaaaaa', null]])
assert.deepEqual(board(p, all).map((x) => [x.ref, x.likes.length]), [['1-aaaaaa', 1]], 'removed')
assert.deepEqual(news(p, all, '1', 0).map((e) => e[0]).sort(), [30, 45])
p.add('1', [[80, 'day:100', [60, 60]], [80, 'day:99', [30, 60]], [80, 'day:98', [12]], [80, 'day:97', [0, 0]], [80, 'day:96', [0, 50]], [80, 'day:95', [70, 60]]])
assert.deepEqual(week(p, '1', 100), [0, 1, 0, 1, .5, .5, 1])
assert.match(newId(), /^[a-z0-9]{6,20}$/)
console.log('hub tests passed')
