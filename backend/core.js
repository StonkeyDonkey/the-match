// Rules that need no Google service, so they also run in Node (see tests/).
var USERS = ['1', '2', '3'];
var MAX_PIN_TRIES = 5;
var LOCK_MINUTES = 15;
var MAX_EVENTS = 500;  // per request
var MAX_CELL = 45000;  // a Sheets cell holds 50,000 characters
var PAGE_ROWS = 300;   // history is sent in parts
var MAX_PHOTO = 180000, PHOTO_CELL = 45000;

function apiErr(code) { var e = new Error(code); e.code = code; return e; }

function recordWrongPin(state, nowMs) {
  var s = state && !(state.lockedUntil && state.lockedUntil <= nowMs) ? state : { tries: 0, lockedUntil: 0 };
  var tries = (s.tries || 0) + 1;
  return tries >= MAX_PIN_TRIES
    ? { tries: 0, lockedUntil: nowMs + LOCK_MINUTES * 60 * 1000 }
    : { tries: tries, lockedUntil: 0 };
}

function isLocked(state, nowMs) { return !!(state && state.lockedUntil && state.lockedUntil > nowMs); }

function isValidPinFormat(pin) { return /^\d{4,6}$/.test(String(pin || '')); }

/** Compares without stopping at the first difference. */
function safeEqual(a, b) {
  a = String(a); b = String(b);
  var diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Study events from a phone: [time, card or topic, code, undone time or a setting's number]. Returns them as one cell of text. */
function packEvents(list) {
  if (!Array.isArray(list) || list.length > MAX_EVENTS) throw apiErr('bad_input');
  var isTime = function (t) { return typeof t === 'number' && isFinite(t) && t > 0 && Math.floor(t) === t; };
  list.forEach(function (e) {
    var ok = Array.isArray(e) && isTime(e[0]) && typeof e[1] === 'string' && e[1].length > 0 && e[1].length <= 1000 &&
      typeof e[2] === 'number' && e[2] >= 0 && e[2] <= 10 && Math.floor(e[2]) === e[2] &&
      (e[2] === 0 ? e.length === 4 && isTime(e[3])
        : e[2] === 10 ? e.length === 4 && e[1] === 'new-per-day' && typeof e[3] === 'number' && e[3] >= 0 && e[3] <= 500 && Math.floor(e[3]) === e[3]
        : e.length === 3);
    if (!ok) throw apiErr('bad_input');
  });
  var text = JSON.stringify(list);
  if (text.length > MAX_CELL) throw apiErr('too_big');
  return text;
}

var ID = '[a-z0-9]{6,20}', POST = '[123]-' + ID;
/** What each kind of shared entry may hold: whole numbers (how many), or words (the longest allowed of each). */
var KINDS = [
  { key: /^(rest$|(block|done|move):.)/, numbers: 7 },
  { key: /^day:\d{1,6}$/, numbers: 2 },                                          // answered, planned
  { key: new RegExp('^post:' + ID + '$'), words: [2000, 60] },      // text, photo
  { key: new RegExp('^say:' + POST + ':' + ID + '$'), words: [1000] },           // a comment on a post
  { key: new RegExp('^like:' + POST + '$'), words: [8] },
  { key: new RegExp('^nudge:[123]:' + ID + '$'), words: [200] }
];

/** Plans, posts, comments and nudges from a phone: [time, key, value or null]. Partners see these, so only known kinds pass. */
function packPlan(list) {
  if (!Array.isArray(list) || list.length > MAX_EVENTS) throw apiErr('bad_input');
  var whole = function (n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; };
  list.forEach(function (e) {
    var kind = Array.isArray(e) && e.length === 3 && whole(e[0]) && e[0] > 0 && typeof e[1] === 'string' && e[1].length <= 300 &&
      KINDS.filter(function (k) { return k.key.test(e[1]); })[0];
    var v = kind && e[2];
    var ok = kind && (v === null || (Array.isArray(v) && (kind.words
      ? v.length > 0 && v.length <= kind.words.length && v.every(function (s, i) { return typeof s === 'string' && s.length <= kind.words[i]; }) && v.join('').trim() !== ''
      : v.length <= kind.numbers && v.every(function (n) { return whole(n) && n >= 0 && n < 1e6; }))));
    if (!ok) throw apiErr('bad_input');
  });
  var text = JSON.stringify(list);
  if (text.length > MAX_CELL) throw apiErr('too_big');
  return text;
}

/** Who hears about an entry, and in which words; null for everything that stays quiet. */
function noticeFor(user, name, e) {
  if (!e[2]) return null;
  var kind = e[1].split(':')[0], others = USERS.filter(function (u) { return u !== user; }), text = String(e[2][0]).slice(0, 140);
  if (kind === 'post') return { to: others, title: name + ' posted on the board', body: text || 'A photo' };
  if (kind === 'say') return { to: others, title: name + ' commented', body: text };
  if (kind === 'nudge' && e[1][6] !== user) return { to: [e[1][6]], title: name + ' nudged you', body: text };
  return null;
}

/** A nudge is only for the person it was sent to. */
function hideNudges(text, reader) {
  if (text.indexOf('"nudge:') < 0) return text;
  return JSON.stringify(JSON.parse(text).filter(function (e) { return e[1].slice(0, 6) !== 'nudge:' || e[1][6] === reader; }));
}

if (typeof module !== 'undefined') module.exports = { packEvents: packEvents, recordWrongPin: recordWrongPin, isLocked: isLocked, MAX_CELL: MAX_CELL };
