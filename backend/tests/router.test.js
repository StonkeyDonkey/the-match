const assert = require('node:assert/strict');
const { createContext } = require('./fakeAppsScript');

const gs = createContext();
assert.equal(gs.post({ action: 'names' }).error, 'not_configured');
gs.setup(); gs.setup(); // twice is safe
assert.equal(gs._sheets.People._rows.length, 4);

// Invite links: each person picks their own PIN, once.
const link = (u) => gs._sheets.People._rows[u][2], code = (u) => link(u).split('-').pop();
const join = (user, c, pin) => gs.post({ action: 'join', user, code: c, pin, device: 'x' });
const c1 = code(1), c3 = code(3);
assert.match(link(1), /^https:.*#join=1-[0-9a-f]{32}$/);
assert.equal(join('1', code(2), '1111').error, 'used_invite', "someone else's link");
assert.equal(join('1', '', '1111').error, 'used_invite');
assert.equal(join('1', undefined, '1111').error, 'used_invite');
assert.equal(join('1', c1, '12').error, 'bad_input');
assert.ok(join('1', c1, '1111').ok);
assert.equal(join('1', c1, '9999').error, 'used_invite', 'a link works once');
assert.equal(join('1', '', '9999').error, 'used_invite', 'an empty code never matches a used link');
assert.ok(join('2', code(2), '2222').ok);
assert.ok(!JSON.stringify(gs._props).includes('1111'), 'the PIN itself is never stored');

assert.deepEqual(gs.post({ action: 'names' }).data[0], { id: '1', name: 'Friend 1' });
const login = (user, pin) => gs.post({ action: 'login', user, pin, device: '=iPhone' });
assert.equal(login('3', '3333').error, 'no_pin');
assert.ok(!JSON.stringify(gs.post({ action: 'names' })).includes(c3), 'invites never leave the sheet');
assert.equal(login('9', '1111').error, 'wrong_pin');
const a = login('1', '1111').data.token, b = login('2', '2222').data.token;
assert.ok(a && b && a !== b);
assert.ok(!JSON.stringify(gs._sheets.Sessions._rows).includes(a), 'the token itself is never stored');

const sync = (token, after, events) => gs.post({ action: 'sync', token, after, events, device: 'x' });
assert.equal(sync('nope', 0).error, 'unauthorized');
assert.equal(sync(undefined, 0).error, 'unauthorized');
assert.equal(gs.post({ action: 'sync', token: a, user: '2' }).data.events.length, 0);

const ev = [[1766570000000, 'aaa:0', 3], [1766570000001, 'aaa:0', 0, 1766570000000]];
let r = sync(a, 0, ev).data;
assert.deepEqual([JSON.parse(r.events[0]), r.last, r.more], [ev, 2, false]);
assert.equal(sync(a, r.last).data.events.length, 0);
assert.equal(sync(b, 0).data.events.length, 0, "one person never gets another's answers");
assert.equal(sync(a, 9999).data.events.length, 1, 'a phone ahead of a new sheet gets everything again');

for (const bad of [[[1, 'x', 10]], [['1', 'x', 1]], [[1, '', 1]], [[1, 'x', 0]], [[1, 'x', 1, 5]], [[1, 'x', 10, 5]], [[1, 'new-per-day', 10, -1]], [[1, 'new-per-day', 10, 2.5]], [[1, 'new-per-day', 10, 501]], [[1, 'x', 11]], [[1.5, 'x', 1]], 'text', [null], Array(501).fill([1, 'x', 1])])
  assert.equal(sync(a, 0, bad).error, 'bad_input', JSON.stringify(bad).slice(0, 40));
assert.equal(sync(a, 0, Array(100).fill([1, 'x'.repeat(900), 8])).error, 'too_big');

assert.ok(sync(b, 0, [[1, 'new-per-day', 10, 0], [2, 'new-per-day', 10, 40]]).ok, 'new cards a day');
// Plans: seen by all three, written only under one's own name.
const plan = (token, planAfter, list, more) => gs.post({ action: 'sync', token, after: 1e9, planAfter, plan: list, device: 'x', ...more });
const pe = [[5, 'block:Endocrine', [20457, 20470]], [6, 'done:Endocrine::a', [1]], [7, 'rest', []], [8, 'move:Endocrine::a', null]];
r = plan(a, 0, pe, { user: '2' }).data.plan;
assert.deepEqual([r.rows[0][0], JSON.parse(r.rows[0][1]), r.last], ['1', pe, 2]);
assert.deepEqual(plan(b, 0, [[9, 'rest', [5]]]).data.plan.rows.map((x) => x[0]), ['1', '2'], 'a partner sees both');
assert.equal(plan(b, 3).data.plan.rows.length, 0);
assert.equal(sync(a, 0).data.plan, undefined, 'an older app still syncs');
for (const bad of [[[1, 'x', [1]]], [[1, 'rest:', [1]]], [[1, 'done:', [1]]], [[1, 'rest', 5]], [[1, 'rest', [1.5]]], [[1, 'rest', ['a']]], [[1, 'rest', [-1]]], [[1, 'rest', [1, 2, 3, 4, 5, 6, 7, 8]]], [[1, 'rest', { a: 1 }]], [[1, 'done:' + 'x'.repeat(300), null]], [[0, 'rest', null]], 'text', [null]])
  assert.equal(plan(a, 0, bad).error, 'bad_input', JSON.stringify(bad).slice(0, 40));
const before = gs._sheets['Study 1']._rows.length;
assert.equal(plan(a, 0, [[1, 'x', null]], { events: [[1, 'x', 3]] }).error, 'bad_input');
assert.equal(gs._sheets['Study 1']._rows.length, before, 'nothing is half saved, so nothing is saved twice');

// First Aid topics come from the sheet, and my changes there are kept.
assert.equal(gs.post({ action: 'outline', token: a }).error, 'not_configured');
gs.FIRST_AID = { Endocrine: ['Insulin', 'Glucagon', 'Insulin'], Renal: [] };
gs.setup();
gs._sheets['First Aid'].getRange(3, 1).setValue('Glucagon and friends');
gs.FIRST_AID.Renal = ['Nephron'];
gs.setup();
assert.equal(gs.post({ action: 'outline' }).error, 'unauthorized');
const o = gs.post({ action: 'outline', token: a }).data;
assert.deepEqual(o.blocks, [{ name: 'Endocrine', topics: ['Insulin', 'Glucagon and friends'] }, { name: 'Renal', topics: ['Nephron'] }]);
assert.deepEqual(o.people.map((p) => p.id), ['1', '2', '3']);

for (let i = 0; i < 700; i++) sync(a, 1e9, [[i + 1, 'k', 3]]);
let after = 0, got = 0, trips = 0;
do { r = sync(a, after).data; after = r.last; got += r.events.length; trips++; } while (r.more);
assert.deepEqual([got, trips], [701, 3], 'a long history arrives in parts, complete');

for (let i = 0; i < 4; i++) assert.equal(login('1', '9999').error, 'wrong_pin');
assert.equal(login('1', '9999').error, 'locked');
assert.equal(login('1', '1111').error, 'locked', 'the right PIN waits too');
assert.ok(login('2', '2222').ok, 'others are not locked out');

gs.post({ action: 'logout', token: b });
assert.equal(sync(b, 0).error, 'unauthorized');
assert.equal(gs.post({ action: 'nope', token: a }).error, 'unknown_action');
assert.equal(gs.post('not json').error, 'server_error');
console.log('server tests passed');
