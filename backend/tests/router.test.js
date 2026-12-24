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

for (const bad of [[[1, 'x', 10]], [['1', 'x', 1]], [[1, '', 1]], [[1, 'x', 0]], [[1, 'x', 1, 5]], [[1, 'x', 10, 5]], [[1, 'new-per-day', 10, -1]], [[1, 'new-per-day', 10, 2.5]], [[1, 'new-per-day', 10, 501]], [[1, 'x', 11]], [[1, 'x', 11, 5]], [[1, 'wait:easy', 11, -1]], [[1, 'wait:easy', 11, 366]], [[1, 'wait:easy', 11, 1.5]], [[1, 'wait:none', 11, 5]], [[1, 'x', 12]], [[1.5, 'x', 1]], 'text', [null], Array(501).fill([1, 'x', 1])])
  assert.equal(sync(a, 0, bad).error, 'bad_input', JSON.stringify(bad).slice(0, 40));
assert.equal(sync(a, 0, Array(100).fill([1, 'x'.repeat(900), 8])).error, 'too_big');

assert.ok(sync(b, 0, [[1, 'new-per-day', 10, 0], [2, 'new-per-day', 10, 40]]).ok, 'new cards a day');
assert.ok(sync(b, 0, [[3, 'wait:easy', 11, 7], [4, 'wait:longest', 11, 0]]).ok, 'your own waits');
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

// The board: posts, comments, reactions and card totals travel the same way. Nudges reach only their person.
const hub = [[20, 'post:abc123', ['Hello', '']], [21, 'say:1-abc123:c0mment', ['Hi']], [22, 'like:1-abc123', ['❤️']], [23, 'day:20457', [42, 60]], [24, 'nudge:2:nudge1', ['Cards?']], [25, 'post:abc123', null]];
r = plan(a, 0, hub).data.plan;
assert.deepEqual(JSON.parse(r.rows.at(-1)[1]), hub, 'my own nudges stay with me');
assert.deepEqual(JSON.parse(plan(b, 0).data.plan.rows.at(-1)[1]), hub);
assert.ok(join('3', c3, '3333').ok);
const c = login('3', '3333').data.token;
assert.deepEqual(JSON.parse(plan(c, 0).data.plan.rows.at(-1)[1]).map((e) => e[0]), [20, 21, 22, 23, 25]);
for (const bad of [['post:abc123', ['', '']], ['post:abc123', ['  ']], ['post:abc123', []], ['post:abc123', ['x'.repeat(2001)]], ['post:abc123', ['a', 'b', 'c']], ['post:abc123', [5]], ['post:AB', ['a']], ['post:abc123x"y', ['a']],
  ['say:9-abc123:c0mment', ['a']], ['say:1-abc123:c0mment', ['']], ['like:1-abc123', ['way too long']], ['nudge:4:nudge1', ['a']], ['nudge:2:nudge1', ['x'.repeat(201)]], ['day:1', ['a']], ['day:x', [1]], ['day:1', [1, 2, 3]]])
  assert.equal(plan(a, 0, [[30, ...bad]]).error, 'bad_input', JSON.stringify(bad).slice(0, 60));

// Photos.
const post = (token, action, more) => gs.post({ action, token, ...more });
const jpeg = '/9j/' + 'Ab+/'.repeat(30000);
const id = post(a, 'addPhoto', { data: jpeg }).data.id;
assert.equal(post(b, 'photo', { id }).data.data, jpeg);
assert.equal(post(undefined, 'photo', { id }).error, 'unauthorized');
for (const bad of ['2-x', '2', '1-id', '99-x', 'x', undefined, '2-']) assert.equal(post(b, 'photo', { id: bad }).error, 'no_photo', String(bad));
for (const bad of ['', 'iVBORw0KGgo', '/9j/<script>', '/9j/' + 'A'.repeat(180000), undefined]) assert.equal(post(a, 'addPhoto', { data: bad }).error, 'bad_input');
assert.equal(post(b, 'dropPhoto', { id }).error, 'bad_input', "someone else's photo");
assert.ok(post(a, 'dropPhoto', { id }).ok);
assert.equal(post(b, 'photo', { id }).error, 'no_photo');

// Notifications: only real push services, only the right people, each thing once, and a failure never loses a post.
const W = require('node:vm').runInContext('WebPush', gs), bytes = (n) => require('node:crypto').randomBytes(n);
const sub = (n, host = 'web.push.apple.com') => ({ endpoint: `https://${host}/${n}`, keys: { p256dh: W.makeKeys(bytes(48)).pub, auth: bytes(16).toString('base64url') } });
assert.equal(post(b, 'notifyOn', { sub: sub('b', 'evil.example') }).error, 'bad_input');
assert.equal(post(b, 'notifyOn', { sub: { endpoint: 'https://web.push.apple.com/b', keys: { p256dh: 'x', auth: 'y' } } }).error, 'bad_input');
const subB = sub('b');
assert.ok(post(b, 'notifyOn', { sub: subB }).ok && post(b, 'notifyOn', { sub: subB }).ok && post(c, 'notifyOn', { sub: sub('c', 'fcm.googleapis.com') }).ok);
r = post(a, 'notify').data;
assert.deepEqual([r.ready, r.on], [false, ['2', '3']]);
assert.equal(post(b, 'notify').data.key, r.key, 'the sender keys never change');
const told = () => gs._pushes.splice(0).map((p) => p.url.split('/').pop());
plan(a, 0, [[40, 'nudge:2:nudge2', ['Go!']]]);
assert.deepEqual(told(), ['b']);
plan(a, 0, [[40, 'nudge:2:nudge2', ['Go!']]]);
assert.deepEqual(told(), [], 'the same nudge sent again stays quiet');
plan(a, 0, [[39, 'day:20458', [1, 2]], [39, 'rest', []], [41, 'post:def456', ['News']], [42, 'like:1-def456', ['👏']], [44, 'post:abc123', null], [45, 'nudge:1:nudge3', ['me']]]);
assert.deepEqual(told(), ['b', 'c']);
plan(b, 0, [[46, 'say:1-def456:c0mment', ['Nice']]]);
assert.deepEqual(told(), ['c'], 'never to the person who wrote it');
gs._codes = [410];
plan(a, 0, [[47, 'nudge:2:nudge4', ['x']]]);
assert.deepEqual(post(a, 'notify').data.on, ['3'], 'a device that turned them off is forgotten');
gs._codes = ['denied', 'denied'];
told();
assert.ok(plan(a, 0, [[48, 'nudge:3:nudge5', ['x']]]).ok, 'before the permission is given, everything else works');
assert.match(gs._sheets.PushLog._rows[1][3], /permission/);
assert.equal(post(c, 'notifyTest').data.sent, true);
for (let i = 0; i < 9; i++) post(a, 'notifyOn', { sub: sub('a' + i) });
assert.equal(JSON.parse(gs._props.PUSH_SUBS).filter((s) => s.user === '1').length, 4);
assert.ok(gs._props.PUSH_SUBS.length < 9000);
post(a, 'notifyOff', { endpoint: 'https://web.push.apple.com/a8' });
assert.ok(!gs._props.PUSH_SUBS.includes('/a8'));

// The evening check.
const T = gs.dayOf(Date.now()), people = [{ id: '1', name: 'A' }, { id: '2', name: 'B' }, { id: '3', name: 'C' }];
const at = (d) => { const x = new Date(d * 864e5); return new Date(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate(), 12).getTime(); };
assert.equal(gs.dayOf(at(T)), T);
const night = (entries, today = T) => [...gs.eveningNotices([['1', JSON.stringify(entries.map((e) => [e[2] === undefined ? at(T) : e[2], e[0], e[1]]))]], people, today)].map((n) => [n.to.join(''), n.body.split('.')[0]]);
const REMIND = ['1', 'You haven’t opened The Match today'], TELL = ['23', 'A nudge from you might help'], day = (ago) => 'day:' + (T - ago);
assert.deepEqual(night([]), [], 'someone who never started');
assert.deepEqual(night([[day(0), [20, 20]]]), [], 'all done');
assert.deepEqual(night([[day(0), [19, 20]], ['due:' + T, [2]]]), [['1', '1 card and 2 topics left']]);
assert.deepEqual(night([[day(0), [20, 20]], ['due:' + T, [1]]]), [['1', '1 topic left']]);
assert.deepEqual(night([[day(0), [0, 20], 5], [day(0), [20, 20], 9], [day(0), [3, 20], 7]]), [], 'the newest entry counts');
assert.deepEqual(night([[day(1), [20, 20]]]), [REMIND]);
assert.deepEqual(night([[day(3), [9, 20]]]), [REMIND, TELL], 'two missed days');
assert.deepEqual(night([[day(2), [9, 20]]]), [REMIND], 'one missed day');
assert.deepEqual(night([[day(4), [9, 20]]]), [REMIND], 'the partners hear it once');
assert.deepEqual(night([[day(3), [9, 20]], [day(0), [1, 20]]]), [['1', '19 cards left']], 'studying today makes up for it');
assert.deepEqual(night([[day(3), [9, 20]], [day(1), [0, 0]]]), [REMIND], 'a day with nothing to do is not missed');
assert.deepEqual(night([[day(3), [9, 20]], ['done:Renal::x', [1], at(T - 1)]]), [REMIND], 'reading a topic counts');
assert.deepEqual(night([[day(1), [0, 20]], [day(0), [0, 20]]]), [['1', '20 cards left']], 'days before the first one are not missed');
assert.deepEqual(night([[day(8), [9, 20]]]), [], 'quiet after a week away');
const wd = (d) => new Date(d * 864e5).getUTCDay();
assert.deepEqual(night([[day(3), [9, 20]], ['rest', [wd(T)]]]), [], 'a rest day');
assert.deepEqual(night([[day(3), [9, 20]], ['rest', [wd(T - 1)]]]), [REMIND], 'rest days are not missed');
assert.deepEqual(night([[day(4), [9, 20]], ['rest', [wd(T - 1)]]]), [REMIND, TELL], 'two missed days around a rest day');
for (const [k, v] of [['due:20457', [3]], ['exam', [21000]], ['exam', null]]) assert.ok(plan(a, 0, [[60, k, v]]).ok);
for (const [k, v] of [['due:x', [3]], ['due:1', [1, 2]], ['exam', ['x']], ['exams', [1]]]) assert.equal(plan(a, 0, [[60, k, v]]).error, 'bad_input');
gs.turnOn(); gs.turnOn();
assert.deepEqual(gs._triggers.map((t) => [t.getHandlerFunction(), t.hour]), [['evening', 20]], 'one evening check, however often it is turned on');
told(); gs._codes = [];
plan(a, 0, [[Date.now(), 'day:' + T, [1, 20]]]);
gs.evening();
assert.ok(told().every((x) => x.startsWith('a')), 'only the person whose cards are left');
gs._props.EVENING = '0';
plan(c, 0, [[Date.now(), 'day:' + (T - 3), [5, 5]]]);
gs.evening();
const sent = told();
assert.ok(sent.filter((x) => x === 'c').length === 1 && sent.filter((x) => x[0] === 'a').length > 1, 'a missed person is reminded and the others are told');
gs.evening();
assert.deepEqual(told(), [], 'once a day');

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
