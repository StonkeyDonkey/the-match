// Rules that need no Google service, so they also run in Node (see tests/).
var USERS = ['1', '2', '3'];
var MAX_PIN_TRIES = 5;
var LOCK_MINUTES = 15;
var MAX_EVENTS = 500;  // per request
var MAX_CELL = 45000;  // a Sheets cell holds 50,000 characters
var PAGE_ROWS = 300;   // history is sent in parts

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

/** Plan settings from a phone: [time, key, whole numbers or null]. Partners see these, so only known kinds pass. */
function packPlan(list) {
  if (!Array.isArray(list) || list.length > MAX_EVENTS) throw apiErr('bad_input');
  var whole = function (n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; };
  list.forEach(function (e) {
    var ok = Array.isArray(e) && e.length === 3 && whole(e[0]) && e[0] > 0 &&
      typeof e[1] === 'string' && e[1].length <= 300 && /^(rest$|(block|done|move):.)/.test(e[1]) &&
      (e[2] === null || (Array.isArray(e[2]) && e[2].length <= 7 && e[2].every(function (n) { return whole(n) && n >= 0 && n < 1e6; })));
    if (!ok) throw apiErr('bad_input');
  });
  var text = JSON.stringify(list);
  if (text.length > MAX_CELL) throw apiErr('too_big');
  return text;
}

if (typeof module !== 'undefined') module.exports = { packEvents: packEvents, recordWrongPin: recordWrongPin, isLocked: isLocked, MAX_CELL: MAX_CELL };
